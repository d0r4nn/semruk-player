use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, State};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

const SOLOIST_WIN_URL: &str =
    "https://soloist-builds.spotifycdn.com/soloist_release_windows_x86_64.zip";

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoloistConfig {
    pub api_key: String,
    pub device_name: String,
    pub auto_update: bool,
}

impl Default for SoloistConfig {
    fn default() -> Self {
        Self {
            api_key: String::new(),
            device_name: "Semruk Player".to_string(),
            auto_update: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct PublicSoloistConfig {
    pub has_api_key: bool,
    pub api_key_preview: String,
    pub device_name: String,
    pub auto_update: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct SoloistStatus {
    pub installed: bool,
    pub running: bool,
    pub expired: bool,
    pub version: Option<String>,
    pub etag: Option<String>,
    pub ws_url: Option<String>,
    pub device_name: String,
    pub has_api_key: bool,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SoloistUpdateResult {
    pub updated: bool,
    pub version: Option<String>,
    pub etag: Option<String>,
    pub message: String,
}

struct SoloistRuntime {
    child: Option<Child>,
    ws_url: Option<String>,
    last_exit_code: Option<i32>,
    last_error: Option<String>,
    pid: Option<u32>,
}

impl Default for SoloistRuntime {
    fn default() -> Self {
        Self {
            child: None,
            ws_url: None,
            last_exit_code: None,
            last_error: None,
            pid: None,
        }
    }
}

pub struct SoloistManager {
    runtime: Mutex<SoloistRuntime>,
}

impl SoloistManager {
    pub fn new() -> Self {
        Self {
            runtime: Mutex::new(SoloistRuntime::default()),
        }
    }

    pub fn shutdown(&self) {
        if let Ok(mut rt) = self.runtime.lock() {
            stop_inner(&mut rt);
        }
    }
}

fn stop_inner(rt: &mut SoloistRuntime) {
    if let Some(mut child) = rt.child.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    rt.ws_url = None;
    rt.pid = None;
}

fn kill_orphaned_soloist_processes() {
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("taskkill");
        cmd.args(["/F", "/IM", "soloist.exe"]);
        cmd.creation_flags(CREATE_NO_WINDOW);
        let _ = cmd.stdout(Stdio::null()).stderr(Stdio::null()).status();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("pkill")
            .arg("-x")
            .arg("soloist")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

fn soloist_root(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("soloist");
    fs::create_dir_all(&dir).map_err(|e| format!("Soloist dizini oluşturulamadı: {e}"))?;
    Ok(dir)
}

fn exe_path(root: &Path) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        root.join("soloist.exe")
    }
    #[cfg(not(target_os = "windows"))]
    {
        root.join("soloist")
    }
}

fn create_hidden_command(exe: &Path) -> Command {
    let mut cmd = Command::new(exe);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn mask_api_key(key: &str) -> String {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 8 {
        return "••••••••".to_string();
    }
    let prefix: String = chars[..4].iter().collect();
    let suffix: String = chars[chars.len() - 4..].iter().collect();
    format!("{prefix}••••••{suffix}")
}

fn to_public_config(cfg: &SoloistConfig) -> PublicSoloistConfig {
    let has_key = !cfg.api_key.trim().is_empty();
    PublicSoloistConfig {
        has_api_key: has_key,
        api_key_preview: mask_api_key(&cfg.api_key),
        device_name: if cfg.device_name.trim().is_empty() {
            "Semruk Player".to_string()
        } else {
            cfg.device_name.clone()
        },
        auto_update: cfg.auto_update,
    }
}

fn load_config(root: &Path) -> SoloistConfig {
    let path = root.join("config.json");
    match fs::read_to_string(path) {
        Ok(raw) => serde_json::from_str::<SoloistConfig>(&raw).unwrap_or_default(),
        Err(_) => SoloistConfig::default(),
    }
}

fn save_config_file(root: &Path, cfg: &SoloistConfig) -> Result<(), String> {
    let path = root.join("config.json");
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Yapılandırma serileştirilemedi: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Yapılandırma yazılamadı: {e}"))?;
    Ok(())
}

fn read_etag(root: &Path) -> Option<String> {
    fs::read_to_string(root.join("etag.txt"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn probe_version(exe: &Path) -> Option<String> {
    if !exe.exists() {
        return None;
    }
    let out = create_hidden_command(exe)
        .arg("--version")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.is_empty() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        if err.is_empty() { None } else { Some(err) }
    } else {
        Some(text)
    }
}

fn build_status(app: &AppHandle, state: &SoloistManager) -> Result<SoloistStatus, String> {
    let root = soloist_root(app)?;
    let exe = exe_path(&root);
    let cfg = load_config(&root);
    let installed = exe.exists();
    let version = if installed { probe_version(&exe) } else { None };
    let etag = read_etag(&root);

    let mut rt = state
        .runtime
        .lock()
        .map_err(|_| "Soloist durum kilidi alınamadı".to_string())?;

    let mut running = false;
    if let Some(child) = rt.child.as_mut() {
        match child.try_wait() {
            Ok(None) => {
                running = true;
            }
            Ok(Some(status)) => {
                let code = status.code();
                rt.last_exit_code = code;
                if code == Some(10) {
                    rt.last_error = Some(
                        "Soloist sürümünün 90 günlük süresi doldu (kod 10). Güncelleme gerekiyor."
                            .to_string(),
                    );
                } else if !status.success() {
                    rt.last_error = Some(format!(
                        "Soloist beklenmedik şekilde kapandı (çıkış kodu: {}).",
                        code.map(|c| c.to_string())
                            .unwrap_or_else(|| "bilinmiyor".to_string())
                    ));
                }
                rt.child = None;
                rt.ws_url = None;
                rt.pid = None;
            }
            Err(e) => {
                rt.last_error = Some(format!("Süreç durumu okunamadı: {e}"));
                rt.child = None;
                rt.ws_url = None;
                rt.pid = None;
            }
        }
    }

    let expired = rt.last_exit_code == Some(10);

    Ok(SoloistStatus {
        installed,
        running,
        expired,
        version,
        etag,
        ws_url: rt.ws_url.clone(),
        device_name: to_public_config(&cfg).device_name,
        has_api_key: !cfg.api_key.trim().is_empty(),
        last_error: rt.last_error.clone(),
    })
}

async fn perform_update(
    app: &AppHandle,
    state: &SoloistManager,
    force: bool,
) -> Result<SoloistUpdateResult, String> {
    let root = soloist_root(app)?;
    let exe = exe_path(&root);
    let local_etag = read_etag(&root);

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP istemcisi oluşturulamadı: {e}"))?;

    let head_resp = client
        .head(SOLOIST_WIN_URL)
        .send()
        .await
        .map_err(|e| format!("Güncelleme sunucusuna ulaşılamadı: {e}"))?;

    if !head_resp.status().is_success() {
        return Err(format!(
            "Spotify CDN HEAD isteği başarısız: HTTP {}",
            head_resp.status()
        ));
    }

    let remote_etag = head_resp
        .headers()
        .get("etag")
        .or_else(|| head_resp.headers().get("last-modified"))
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string());

    if exe.exists() && !force {
        if let (Some(remote), Some(local)) = (&remote_etag, &local_etag) {
            if remote == local {
                return Ok(SoloistUpdateResult {
                    updated: false,
                    version: probe_version(&exe),
                    etag: Some(local.clone()),
                    message: "Soloist zaten güncel.".to_string(),
                });
            }
        }
    }

    // Download ZIP archive
    let get_resp = client
        .get(SOLOIST_WIN_URL)
        .send()
        .await
        .map_err(|e| format!("Soloist paketi indirilemedi: {e}"))?;

    if !get_resp.status().is_success() {
        return Err(format!(
            "Soloist indirme hatası: HTTP {}",
            get_resp.status()
        ));
    }

    let final_etag = get_resp
        .headers()
        .get("etag")
        .or_else(|| get_resp.headers().get("last-modified"))
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .or(remote_etag);

    let bytes = get_resp
        .bytes()
        .await
        .map_err(|e| format!("İndirme verisi okunamadı: {e}"))?;

    let tmp_zip = root.join("soloist.zip.tmp");
    fs::write(&tmp_zip, &bytes).map_err(|e| format!("Geçici zip yazılamadı: {e}"))?;

    // Extract soloist.exe into soloist.exe.new and verify with --version
    let new_exe = root.join("soloist.exe.new");
    let extract_res: Result<(), String> = (|| {
        let file = fs::File::open(&tmp_zip)
            .map_err(|e| format!("Zip arşivi açılamadı: {e}"))?;
        let mut archive = zip::ZipArchive::new(file)
            .map_err(|e| format!("Geçersiz zip arşivi: {e}"))?;

        let mut found = false;
        for i in 0..archive.len() {
            let mut entry = archive
                .by_index(i)
                .map_err(|e| format!("Arşiv öğesi okunamadı: {e}"))?;
            let name_lower = entry.name().to_ascii_lowercase();
            if name_lower.ends_with("soloist.exe") || name_lower == "soloist" {
                let mut buf = Vec::new();
                entry
                    .read_to_end(&mut buf)
                    .map_err(|e| format!("Binary okunamadı: {e}"))?;
                fs::write(&new_exe, buf)
                    .map_err(|e| format!("Yeni binary yazılamadı: {e}"))?;
                found = true;
                break;
            }
        }

        if !found {
            return Err("Arşiv içinde soloist.exe bulunamadı.".to_string());
        }
        Ok(())
    })();

    let _ = fs::remove_file(&tmp_zip);
    if let Err(err) = extract_res {
        let _ = fs::remove_file(&new_exe);
        return Err(err);
    }

    let verified_version = probe_version(&new_exe);
    if verified_version.is_none() {
        let _ = fs::remove_file(&new_exe);
        return Err("İndirilen soloist.exe sürüm doğrulamasından geçemedi.".to_string());
    }

    // Stop any running process before swapping executable on Windows
    if let Ok(mut rt) = state.runtime.lock() {
        stop_inner(&mut rt);
        rt.last_exit_code = None;
        rt.last_error = None;
    }
    kill_orphaned_soloist_processes();
    tokio::time::sleep(Duration::from_millis(150)).await;

    if exe.exists() {
        fs::remove_file(&exe).map_err(|e| format!("Eski soloist.exe kaldırılamadı: {e}"))?;
    }
    fs::rename(&new_exe, &exe)
        .map_err(|e| format!("Yeni soloist.exe yerleştirilemedi: {e}"))?;

    if let Some(etag) = &final_etag {
        let _ = fs::write(root.join("etag.txt"), etag);
    }

    Ok(SoloistUpdateResult {
        updated: true,
        version: verified_version,
        etag: final_etag,
        message: "Soloist başarıyla indirildi ve doğrulandı.".to_string(),
    })
}

fn read_tail_log(log_path: &Path) -> String {
    let Ok(raw) = fs::read_to_string(log_path) else {
        return String::new();
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() > 260 {
        chars[chars.len() - 260..].iter().collect()
    } else {
        trimmed.to_string()
    }
}

async fn spawn_and_discover_ws(
    app: &AppHandle,
    state: &SoloistManager,
    root: &Path,
    exe: &Path,
    cfg: &SoloistConfig,
) -> Result<SoloistStatus, String> {
    let data_dir = root.join("data");
    let cache_dir = root.join("cache");
    fs::create_dir_all(&data_dir).map_err(|e| format!("Data dizini hatası: {e}"))?;
    fs::create_dir_all(&cache_dir).map_err(|e| format!("Cache dizini hatası: {e}"))?;

    let addr_file = data_dir.join("ws.addr");
    let port_file = data_dir.join("ws.port");
    let lock_file = data_dir.join(".lock");
    let pid_file = data_dir.join("soloist.pid");
    let log_file = data_dir.join("soloist.log");

    let _ = fs::remove_file(&addr_file);
    let _ = fs::remove_file(&port_file);
    let _ = fs::remove_file(&lock_file);
    let _ = fs::remove_file(&pid_file);

    let device_name = if cfg.device_name.trim().is_empty() {
        "Semruk Player"
    } else {
        cfg.device_name.trim()
    };

    let stdout_cfg = fs::File::create(&log_file)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null());
    let stderr_cfg = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_file)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null());

    let mut child = create_hidden_command(exe)
        .arg("--device-name")
        .arg(device_name)
        .arg("--api-key")
        .arg(cfg.api_key.trim())
        .arg("--data-dir")
        .arg(&data_dir)
        .arg("--cache-dir")
        .arg(&cache_dir)
        .arg("--initial-volume")
        .arg("75")
        .arg("--ws")
        .arg("127.0.0.1:0")
        .stdin(Stdio::null())
        .stdout(stdout_cfg)
        .stderr(stderr_cfg)
        .spawn()
        .map_err(|e| format!("soloist.exe başlatılamadı: {e}"))?;

    let pid = child.id();

    // Poll up to 18 seconds for ws.port (and optional ws.addr) while watching for early exit
    let mut discovered_ws: Option<String> = None;
    for _ in 0..120 {
        if let Ok(Some(status)) = child.try_wait() {
            let code = status.code();
            let log_tail = read_tail_log(&log_file);
            if let Ok(mut rt) = state.runtime.lock() {
                rt.child = None;
                rt.ws_url = None;
                rt.pid = None;
                rt.last_exit_code = code;
                if code == Some(10) {
                    rt.last_error = Some("EXPIRED_10".to_string());
                } else {
                    rt.last_error = Some(format!(
                        "Soloist başlatılırken kapandı (kod: {}). {}",
                        code.map(|c| c.to_string())
                            .unwrap_or_else(|| "bilinmiyor".to_string()),
                        if log_tail.is_empty() {
                            "API Key veya ağ bağlantını kontrol et.".to_string()
                        } else {
                            log_tail.clone()
                        }
                    ));
                }
            }
            if code == Some(10) {
                return Err("EXPIRED_10".to_string());
            }
            return Err(format!(
                "Soloist başlatılırken kapandı (kod: {}). {}",
                code.map(|c| c.to_string())
                    .unwrap_or_else(|| "bilinmiyor".to_string()),
                if log_tail.is_empty() {
                    "API anahtarını kontrol et.".to_string()
                } else {
                    log_tail
                }
            ));
        }

        if let Ok(port_raw) = fs::read_to_string(&port_file) {
            let port = port_raw.trim();
            if !port.is_empty() && port != "0" && port.chars().all(|c| c.is_ascii_digit()) {
                let addr = fs::read_to_string(&addr_file)
                    .ok()
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "127.0.0.1".to_string());
                discovered_ws = Some(format!("ws://{addr}:{port}"));
                break;
            }
        }

        tokio::time::sleep(Duration::from_millis(150)).await;
    }

    if let Some(ws_url) = discovered_ws {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "Runtime kilidi alınamadı".to_string())?;
        stop_inner(&mut rt);
        rt.child = Some(child);
        rt.ws_url = Some(ws_url);
        rt.pid = Some(pid);
        rt.last_exit_code = None;
        rt.last_error = None;
    } else {
        let _ = child.kill();
        let _ = child.wait();
        let log_tail = read_tail_log(&log_file);
        if let Ok(mut rt) = state.runtime.lock() {
            rt.last_error = Some(if log_tail.is_empty() {
                "Soloist yerel WebSocket portunu zamanında açamadı.".to_string()
            } else {
                format!("WebSocket zaman aşımı: {log_tail}")
            });
        }
        return Err(if log_tail.is_empty() {
            "Soloist yerel WebSocket portunu açamadı (zaman aşımı).".to_string()
        } else {
            format!("Soloist zaman aşımı: {log_tail}")
        });
    }

    build_status(app, state)
}

#[tauri::command]
pub fn soloist_get_config(app: AppHandle) -> Result<PublicSoloistConfig, String> {
    let root = soloist_root(&app)?;
    let cfg = load_config(&root);
    Ok(to_public_config(&cfg))
}

#[tauri::command]
pub fn soloist_save_config(
    app: AppHandle,
    api_key: Option<String>,
    device_name: String,
    auto_update: bool,
) -> Result<PublicSoloistConfig, String> {
    let root = soloist_root(&app)?;
    let mut cfg = load_config(&root);

    if let Some(key) = api_key {
        let trimmed = key.trim();
        if !trimmed.is_empty() {
            cfg.api_key = trimmed.to_string();
        }
    }

    let dev = device_name.trim();
    cfg.device_name = if dev.is_empty() {
        "Semruk Player".to_string()
    } else {
        dev.to_string()
    };
    cfg.auto_update = auto_update;

    save_config_file(&root, &cfg)?;
    Ok(to_public_config(&cfg))
}

#[tauri::command]
pub fn soloist_get_status(
    app: AppHandle,
    state: State<'_, SoloistManager>,
) -> Result<SoloistStatus, String> {
    build_status(&app, state.inner())
}

#[tauri::command]
pub async fn soloist_check_and_update(
    app: AppHandle,
    state: State<'_, SoloistManager>,
    force: bool,
) -> Result<SoloistUpdateResult, String> {
    perform_update(&app, state.inner(), force).await
}

#[tauri::command]
pub async fn soloist_start(
    app: AppHandle,
    state: State<'_, SoloistManager>,
) -> Result<SoloistStatus, String> {
    let root = soloist_root(&app)?;
    let exe = exe_path(&root);
    let cfg = load_config(&root);

    if cfg.api_key.trim().is_empty() {
        return Err(
            "Soloist API Key girilmemiş. Ayarlar'dan kendi API anahtarını kaydet."
                .to_string(),
        );
    }

    if !exe.exists() || cfg.auto_update {
        if let Err(err) = perform_update(&app, state.inner(), !exe.exists()).await {
            if !exe.exists() {
                return Err(err);
            }
            if let Ok(mut rt) = state.runtime.lock() {
                rt.last_error = Some(format!("Güncelleme atlandı (mevcut sürümle açılıyor): {err}"));
            }
        }
    }

    // Stop any previous instance cleanly (including orphans from crashed/duplicate runs)
    if let Ok(mut rt) = state.runtime.lock() {
        stop_inner(&mut rt);
    }
    kill_orphaned_soloist_processes();
    tokio::time::sleep(Duration::from_millis(150)).await;

    match spawn_and_discover_ws(&app, state.inner(), &root, &exe, &cfg).await {
        Ok(status) => Ok(status),
        Err(err) if err == "EXPIRED_10" => {
            // Auto-recover 90-day expiration once
            perform_update(&app, state.inner(), true).await?;
            spawn_and_discover_ws(&app, state.inner(), &root, &exe, &cfg).await
        }
        Err(err) => Err(err),
    }
}

#[tauri::command]
pub fn soloist_stop(
    app: AppHandle,
    state: State<'_, SoloistManager>,
) -> Result<SoloistStatus, String> {
    if let Ok(mut rt) = state.runtime.lock() {
        stop_inner(&mut rt);
    }
    build_status(&app, state.inner())
}
