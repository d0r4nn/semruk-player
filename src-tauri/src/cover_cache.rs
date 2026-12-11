use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;
use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct CoverCacheStats {
    pub file_count: usize,
    pub total_bytes: u64,
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("cache").join("covers");
    fs::create_dir_all(&dir).map_err(|e| format!("Kapak önbellek dizini açılamadı: {e}"))?;
    Ok(dir)
}

fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn detect_mime(bytes: &[u8]) -> &'static str {
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        "image/png"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.len() >= 6 && &bytes[0..6] == b"<svg x" {
        "image/svg+xml"
    } else {
        "image/jpeg"
    }
}

fn encode_base64(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    let mut i = 0;
    while i < data.len() {
        let b0 = data[i] as u32;
        let b1 = if i + 1 < data.len() { data[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < data.len() { data[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if i + 1 < data.len() {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < data.len() {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

fn to_data_uri(bytes: &[u8]) -> String {
    let mime = detect_mime(bytes);
    let encoded = encode_base64(bytes);
    format!("data:{mime};base64,{encoded}")
}

#[tauri::command]
pub async fn cache_discover_covers(
    app: AppHandle,
    urls: Vec<String>,
) -> Result<HashMap<String, String>, String> {
    let dir = cache_dir(&app)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP istemcisi hatası: {e}"))?;

    let mut unique_urls = Vec::new();
    for u in urls.into_iter() {
        if u.starts_with("https://") && !unique_urls.contains(&u) {
            unique_urls.push(u);
            if unique_urls.len() >= 12 {
                break;
            }
        }
    }

    let mut handles = Vec::with_capacity(unique_urls.len());
    for url in unique_urls {
        let dir_clone = dir.clone();
        let client_clone = client.clone();
        handles.push(tokio::spawn(async move {
            let file_path = dir_clone.join(format!("{}.img", fnv1a_hex(&url)));
            if let Ok(existing) = fs::read(&file_path) {
                if !existing.is_empty() {
                    return Some((url, to_data_uri(&existing)));
                }
            }

            let resp = client_clone.get(&url).send().await.ok()?;
            if !resp.status().is_success() {
                return None;
            }
            let bytes = resp.bytes().await.ok()?;
            if bytes.is_empty() {
                return None;
            }
            let _ = fs::write(&file_path, &bytes);
            Some((url, to_data_uri(&bytes)))
        }));
    }

    let mut resolved = HashMap::new();
    for handle in handles {
        if let Ok(Some((url, data_uri))) = handle.await {
            resolved.insert(url, data_uri);
        }
    }

    Ok(resolved)
}

#[tauri::command]
pub fn get_cover_cache_stats(app: AppHandle) -> Result<CoverCacheStats, String> {
    let dir = cache_dir(&app)?;
    let mut file_count = 0usize;
    let mut total_bytes = 0u64;

    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    file_count += 1;
                    total_bytes += meta.len();
                }
            }
        }
    }

    Ok(CoverCacheStats {
        file_count,
        total_bytes,
    })
}

#[tauri::command]
pub fn clear_cover_cache(app: AppHandle) -> Result<CoverCacheStats, String> {
    let dir = cache_dir(&app)?;
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                let _ = fs::remove_file(path);
            }
        }
    }
    Ok(CoverCacheStats {
        file_count: 0,
        total_bytes: 0,
    })
}
