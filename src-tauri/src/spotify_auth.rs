use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

const REDIRECT_URI: &str = "http://127.0.0.1:8888/callback";
const CALLBACK_BIND: &str = "127.0.0.1:8888";
const SPOTIFY_AUTHORIZE_URL: &str = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL: &str = "https://accounts.spotify.com/api/token";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SpotifyAuthFile {
    pub client_id: String,
    pub access_token: Option<String>,
    pub refresh_token: Option<String>,
    pub expires_at: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SpotifySession {
    pub logged_in: bool,
    pub client_id: String,
    pub access_token: Option<String>,
    pub expires_at: Option<u64>,
    pub redirect_uri: String,
}

#[derive(Debug, Deserialize)]
struct SpotifyTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: u64,
}

#[derive(Debug, Deserialize)]
struct SpotifyTokenErrorResponse {
    error: Option<String>,
    error_description: Option<String>,
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn auth_root(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("spotify");
    fs::create_dir_all(&dir).map_err(|e| format!("Spotify dizini oluşturulamadı: {e}"))?;
    Ok(dir)
}

fn load_auth_file(root: &Path) -> SpotifyAuthFile {
    let path = root.join("auth.json");
    match fs::read_to_string(path) {
        Ok(raw) => serde_json::from_str::<SpotifyAuthFile>(&raw).unwrap_or_default(),
        Err(_) => SpotifyAuthFile::default(),
    }
}

fn save_auth_file(root: &Path, data: &SpotifyAuthFile) -> Result<(), String> {
    let path = root.join("auth.json");
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Oturum verisi serileştirilemedi: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Oturum verisi yazılamadı: {e}"))?;
    Ok(())
}

fn to_session(auth: &SpotifyAuthFile) -> SpotifySession {
    SpotifySession {
        logged_in: auth.access_token.as_ref().is_some_and(|t| !t.is_empty()),
        client_id: auth.client_id.clone(),
        access_token: auth.access_token.clone(),
        expires_at: auth.expires_at,
        redirect_uri: REDIRECT_URI.to_string(),
    }
}

fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                out.push('%');
                out.push_str(&format!("{byte:02X}"));
            }
        }
    }
    out
}

fn url_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
        } else if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
            out.push(bytes[i]);
            i += 1;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).to_string()
}

fn parse_query_params(query: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let mut parts = pair.splitn(2, '=');
        let key = url_decode(parts.next().unwrap_or(""));
        let val = url_decode(parts.next().unwrap_or(""));
        if !key.is_empty() {
            map.insert(key, val);
        }
    }
    map
}

fn html_page(title: &str, message: &str) -> String {
    format!(
        r#"<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>{title}</title><style>body{{margin:0;background:#0E0E10;color:#F4F2EC;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh}}.card{{max-width:420px;padding:28px;border:1px solid #26262C;background:#151519;border-radius:16px;text-align:center}}h1{{font-size:20px;margin:0 0 10px}}p{{font-size:14px;color:#8E8C86;margin:0;line-height:1.5}}</style></head><body><div class="card"><h1>{title}</h1><p>{message}</p></div></body></html>"#
    )
}

async fn write_http_response(
    stream: &mut tokio::net::TcpStream,
    status: &str,
    body: &str,
) {
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes()).await;
    let _ = stream.flush().await;
}

async fn refresh_with_file(root: &Path, auth: &mut SpotifyAuthFile) -> Result<(), String> {
    let refresh_tok = auth
        .refresh_token
        .clone()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| "Yenileme anahtarı (refresh_token) bulunamadı.".to_string())?;

    if auth.client_id.trim().is_empty() {
        return Err("Spotify Client ID tanımlı değil.".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP istemcisi hatası: {e}"))?;

    let params = [
        ("grant_type", "refresh_token"),
        ("refresh_token", refresh_tok.as_str()),
        ("client_id", auth.client_id.trim()),
    ];

    let resp = client
        .post(SPOTIFY_TOKEN_URL)
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("Token yenileme isteği başarısız: {e}"))?;

    if !resp.status().is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("Spotify token yenilenemedi: {err_text}"));
    }

    let raw_tok = resp
        .text()
        .await
        .map_err(|e| format!("Token yanıtı okunamadı: {e}"))?;
    let tok: SpotifyTokenResponse = serde_json::from_str(&raw_tok)
        .map_err(|e| format!("Token yanıtı çözümlenemedi: {e}"))?;

    auth.access_token = Some(tok.access_token);
    if let Some(new_refresh) = tok.refresh_token {
        if !new_refresh.is_empty() {
            auth.refresh_token = Some(new_refresh);
        }
    }
    auth.expires_at = Some(now_unix_secs() + tok.expires_in);
    save_auth_file(root, auth)?;
    Ok(())
}

#[tauri::command]
pub async fn spotify_get_session(app: AppHandle) -> Result<SpotifySession, String> {
    let root = auth_root(&app)?;
    let mut auth = load_auth_file(&root);

    if auth.access_token.is_some() {
        let exp = auth.expires_at.unwrap_or(0);
        if exp <= now_unix_secs() + 60 && auth.refresh_token.is_some() {
            if let Err(_) = refresh_with_file(&root, &mut auth).await {
                // Keep stored client_id even if refresh fails
                auth.access_token = None;
                let _ = save_auth_file(&root, &auth);
            }
        }
    }

    Ok(to_session(&auth))
}

#[tauri::command]
pub fn spotify_save_client_id(
    app: AppHandle,
    client_id: String,
) -> Result<SpotifySession, String> {
    let root = auth_root(&app)?;
    let mut auth = load_auth_file(&root);
    auth.client_id = client_id.trim().to_string();
    save_auth_file(&root, &auth)?;
    Ok(to_session(&auth))
}

#[tauri::command]
pub async fn spotify_oauth_login(
    app: AppHandle,
    client_id: String,
    code_verifier: String,
    code_challenge: String,
    state: String,
    scope: String,
) -> Result<SpotifySession, String> {
    let trimmed_id = client_id.trim().to_string();
    if trimmed_id.is_empty() {
        return Err("Spotify Client ID boş olamaz.".to_string());
    }

    let root = auth_root(&app)?;
    let mut auth = load_auth_file(&root);
    auth.client_id = trimmed_id.clone();
    save_auth_file(&root, &auth)?;

    let listener = TcpListener::bind(CALLBACK_BIND)
        .await
        .map_err(|e| format!("127.0.0.1:8888 callback portu açılamadı: {e}"))?;

    let auth_url = format!(
        "{}?client_id={}&response_type=code&redirect_uri={}&code_challenge_method=S256&code_challenge={}&state={}&scope={}",
        SPOTIFY_AUTHORIZE_URL,
        url_encode(&trimmed_id),
        url_encode(REDIRECT_URI),
        url_encode(&code_challenge),
        url_encode(&state),
        url_encode(&scope),
    );

    app.opener()
        .open_url(&auth_url, None::<&str>)
        .map_err(|e| format!("Tarayıcı açılamadı: {e}"))?;

    let code = tokio::time::timeout(Duration::from_secs(180), async {
        loop {
            let (mut stream, _) = listener
                .accept()
                .await
                .map_err(|e| format!("Callback bağlantısı kabul edilemedi: {e}"))?;

            let mut buf = [0u8; 4096];
            let n = stream
                .read(&mut buf)
                .await
                .map_err(|e| format!("Callback isteği okunamadı: {e}"))?;
            let req = String::from_utf8_lossy(&buf[..n]);
            let first_line = req.lines().next().unwrap_or("");
            let path = first_line.split_whitespace().nth(1).unwrap_or("");

            if !path.starts_with("/callback") {
                write_http_response(
                    &mut stream,
                    "404 Not Found",
                    &html_page("Semruk Player", "Beklenmeyen yol."),
                )
                .await;
                continue;
            }

            let query = path.splitn(2, '?').nth(1).unwrap_or("");
            let params = parse_query_params(query);

            if let Some(err) = params.get("error") {
                let body = html_page(
                    "Giriş İptal Edildi",
                    &format!("Spotify yetkilendirme hatası: {err}. Bu sekmeyi kapatabilirsin."),
                );
                write_http_response(&mut stream, "400 Bad Request", &body).await;
                return Err(format!("Spotify yetkilendirmesi reddedildi: {err}"));
            }

            let returned_state = params.get("state").cloned().unwrap_or_default();
            if returned_state != state {
                let body = html_page(
                    "Güvenlik Doğrulaması Başarısız",
                    "OAuth state uyuşmadı. Lütfen uygulamadan tekrar dene.",
                );
                write_http_response(&mut stream, "400 Bad Request", &body).await;
                return Err("OAuth state doğrulaması uyuşmadı.".to_string());
            }

            let auth_code = params.get("code").cloned().unwrap_or_default();
            if auth_code.is_empty() {
                let body = html_page(
                    "Yetkilendirme Kodu Eksik",
                    "Spotify geri dönüşünde kod alınamadı.",
                );
                write_http_response(&mut stream, "400 Bad Request", &body).await;
                return Err("Yetkilendirme kodu boş döndü.".to_string());
            }

            let body = html_page(
                "Semruk Player — Bağlantı Tamam",
                "Spotify girişin başarıyla doğrulandı. Bu tarayıcı sekmesini kapatıp Semruk Player'a dönebilirsin.",
            );
            write_http_response(&mut stream, "200 OK", &body).await;
            return Ok(auth_code);
        }
    })
    .await
    .map_err(|_| "Spotify giriş zaman aşımına uğradı (180 sn).".to_string())??;

    // Exchange code for access + refresh token
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP istemcisi hatası: {e}"))?;

    let form = [
        ("grant_type", "authorization_code"),
        ("code", code.as_str()),
        ("redirect_uri", REDIRECT_URI),
        ("client_id", trimmed_id.as_str()),
        ("code_verifier", code_verifier.as_str()),
    ];

    let resp = client
        .post(SPOTIFY_TOKEN_URL)
        .form(&form)
        .send()
        .await
        .map_err(|e| format!("Token alışverişi başarısız: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_raw = resp.text().await.unwrap_or_default();
        let detail = serde_json::from_str::<SpotifyTokenErrorResponse>(&err_raw)
            .ok()
            .and_then(|e| e.error_description.or(e.error))
            .unwrap_or(err_raw);
        return Err(format!("Spotify token alınamadı ({status}): {detail}"));
    }

    let raw_tok = resp
        .text()
        .await
        .map_err(|e| format!("Token yanıtı okunamadı: {e}"))?;
    let tok: SpotifyTokenResponse = serde_json::from_str(&raw_tok)
        .map_err(|e| format!("Token JSON hatası: {e}"))?;

    auth.access_token = Some(tok.access_token);
    if let Some(rt) = tok.refresh_token {
        if !rt.is_empty() {
            auth.refresh_token = Some(rt);
        }
    }
    auth.expires_at = Some(now_unix_secs() + tok.expires_in);
    save_auth_file(&root, &auth)?;

    Ok(to_session(&auth))
}

#[tauri::command]
pub async fn spotify_refresh_token(app: AppHandle) -> Result<SpotifySession, String> {
    let root = auth_root(&app)?;
    let mut auth = load_auth_file(&root);
    refresh_with_file(&root, &mut auth).await?;
    Ok(to_session(&auth))
}

#[tauri::command]
pub fn spotify_logout(app: AppHandle) -> Result<SpotifySession, String> {
    let root = auth_root(&app)?;
    let mut auth = load_auth_file(&root);
    auth.access_token = None;
    auth.refresh_token = None;
    auth.expires_at = None;
    save_auth_file(&root, &auth)?;
    Ok(to_session(&auth))
}
