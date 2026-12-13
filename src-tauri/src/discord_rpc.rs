use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct DiscordConfigDisk {
    #[serde(default)]
    enabled: bool,
    #[serde(default)]
    client_id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiscordStatusPublic {
    pub enabled: bool,
    pub client_id: String,
    pub connected: bool,
    pub status_text: String,
}

#[derive(Default)]
struct DiscordState {
    pipe: Option<File>,
    connected: bool,
    active_client_id: String,
    last_error: Option<String>,
}

pub struct DiscordRpcManager {
    state: Mutex<DiscordState>,
}

impl DiscordRpcManager {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(DiscordState::default()),
        }
    }

    pub fn shutdown(&self) {
        if let Ok(mut st) = self.state.lock() {
            clear_activity_inner(&mut st);
        }
    }
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("discord");
    fs::create_dir_all(&dir).map_err(|e| format!("Discord dizini oluşturulamadı: {e}"))?;
    Ok(dir.join("config.json"))
}

fn read_config(app: &AppHandle) -> DiscordConfigDisk {
    let Ok(path) = config_path(app) else {
        return DiscordConfigDisk::default();
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return DiscordConfigDisk::default();
    };
    serde_json::from_str::<DiscordConfigDisk>(&raw).unwrap_or_default()
}

fn write_config(app: &AppHandle, cfg: &DiscordConfigDisk) -> Result<(), String> {
    let path = config_path(app)?;
    let serialized = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Discord ayarları serileştirilemedi: {e}"))?;
    fs::write(path, serialized).map_err(|e| format!("Discord ayarları kaydedilemedi: {e}"))
}

fn write_frame(pipe: &mut File, op: u32, payload: &Value) -> std::io::Result<()> {
    let json_bytes = serde_json::to_vec(payload)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    let len = json_bytes.len() as u32;
    let mut header = [0u8; 8];
    header[0..4].copy_from_slice(&op.to_le_bytes());
    header[4..8].copy_from_slice(&len.to_le_bytes());
    pipe.write_all(&header)?;
    pipe.write_all(&json_bytes)?;
    pipe.flush()
}

fn read_frame(pipe: &mut File) -> std::io::Result<(u32, Value)> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)?;
    let op = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if len > 256 * 1024 {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "Discord IPC frame too large",
        ));
    }
    let mut buf = vec![0u8; len];
    pipe.read_exact(&mut buf)?;
    let val = serde_json::from_slice::<Value>(&buf)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    Ok((op, val))
}

#[cfg(target_os = "windows")]
fn open_discord_ipc_pipe() -> Option<File> {
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{i}");
        if let Ok(file) = OpenOptions::new().read(true).write(true).open(&path) {
            return Some(file);
        }
    }
    None
}

#[cfg(not(target_os = "windows"))]
fn open_discord_ipc_pipe() -> Option<File> {
    None
}

fn connect_if_needed(st: &mut DiscordState, client_id: &str) -> Result<(), String> {
    let trimmed = client_id.trim();
    if trimmed.is_empty() {
        return Err("Discord Application ID girilmedi.".to_string());
    }

    if st.connected && st.pipe.is_some() && st.active_client_id == trimmed {
        return Ok(());
    }

    st.pipe = None;
    st.connected = false;

    let Some(mut pipe) = open_discord_ipc_pipe() else {
        return Err("Açık Discord masaüstü istemcisi bulunamadı.".to_string());
    };

    let handshake = json!({
        "v": 1,
        "client_id": trimmed,
    });

    if let Err(e) = write_frame(&mut pipe, 0, &handshake) {
        return Err(format!("Discord el sıkışma gönderilemedi: {e}"));
    }

    match read_frame(&mut pipe) {
        Ok((_op, _val)) => {
            st.pipe = Some(pipe);
            st.connected = true;
            st.active_client_id = trimmed.to_string();
            st.last_error = None;
            Ok(())
        }
        Err(e) => Err(format!("Discord el sıkışma yanıtı alınamadı: {e}")),
    }
}

fn clear_activity_inner(st: &mut DiscordState) {
    if let Some(pipe) = st.pipe.as_mut() {
        let clear_cmd = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": null
            },
            "nonce": "semruk-clear"
        });
        let _ = write_frame(pipe, 1, &clear_cmd);
    }
    st.pipe = None;
    st.connected = false;
    st.active_client_id.clear();
}

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[tauri::command]
pub fn discord_get_status(
    app: AppHandle,
    manager: State<'_, DiscordRpcManager>,
) -> Result<DiscordStatusPublic, String> {
    let cfg = read_config(&app);
    let st = manager
        .state
        .lock()
        .map_err(|_| "Discord kilidi alınamadı".to_string())?;

    let status_text = if !cfg.enabled {
        "Kapalı".to_string()
    } else if cfg.client_id.trim().is_empty() {
        "Application ID bekleniyor".to_string()
    } else if st.connected {
        "Discord'a Bağlı".to_string()
    } else if let Some(err) = &st.last_error {
        err.clone()
    } else {
        "Discord bekleniyor".to_string()
    };

    Ok(DiscordStatusPublic {
        enabled: cfg.enabled,
        client_id: cfg.client_id,
        connected: st.connected,
        status_text,
    })
}

#[tauri::command]
pub fn discord_save_config(
    app: AppHandle,
    manager: State<'_, DiscordRpcManager>,
    enabled: bool,
    client_id: String,
) -> Result<DiscordStatusPublic, String> {
    let cfg = DiscordConfigDisk {
        enabled,
        client_id: client_id.trim().to_string(),
    };
    write_config(&app, &cfg)?;

    if !cfg.enabled || cfg.client_id.is_empty() {
        if let Ok(mut st) = manager.state.lock() {
            clear_activity_inner(&mut st);
            st.last_error = None;
        }
    }

    discord_get_status(app, manager)
}

#[tauri::command]
pub async fn discord_update_presence(
    app: AppHandle,
    title: String,
    artist: String,
    album: String,
    cover_url: String,
    is_playing: bool,
    position_ms: u64,
    duration_ms: u64,
) -> Result<(), String> {
    let cfg = read_config(&app);
    let app_clone = app.clone();

    tokio::task::spawn_blocking(move || {
        let manager = app_clone.state::<DiscordRpcManager>();
        let Ok(mut st) = manager.state.lock() else {
            return;
        };

        if !cfg.enabled || cfg.client_id.trim().is_empty() {
            clear_activity_inner(&mut st);
            return;
        }

        if let Err(err) = connect_if_needed(&mut st, &cfg.client_id) {
            st.last_error = Some(err);
            return;
        }

        let details = if title.trim().chars().count() < 2 {
            format!("{} ♪", title.trim())
        } else {
            title.trim().chars().take(120).collect()
        };
        let state_text = if artist.trim().chars().count() < 2 {
            "Semruk Player".to_string()
        } else {
            artist.trim().chars().take(120).collect()
        };

        let mut assets = serde_json::Map::new();
        if cover_url.starts_with("https://") {
            assets.insert("large_image".to_string(), json!(cover_url));
        }
        if !album.trim().is_empty() {
            let alb_clipped: String = album.trim().chars().take(120).collect();
            assets.insert("large_text".to_string(), json!(alb_clipped));
        }

        let mut activity = json!({
            "type": 2,
            "details": details,
            "state": state_text,
        });

        if !assets.is_empty() {
            activity["assets"] = Value::Object(assets);
        }

        if is_playing && duration_ms > 0 {
            let now = now_epoch_secs();
            let elapsed_s = position_ms / 1000;
            let total_s = (duration_ms / 1000).max(1);
            let start = now.saturating_sub(elapsed_s);
            let end = start + total_s;
            activity["timestamps"] = json!({
                "start": start,
                "end": end
            });
        }

        let nonce = format!("semruk-{}", now_epoch_secs());
        let cmd = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": activity
            },
            "nonce": nonce
        });

        if let Some(pipe) = st.pipe.as_mut() {
            if let Err(e) = write_frame(pipe, 1, &cmd) {
                st.last_error = Some(format!("Discord durum gönderilemedi: {e}"));
                st.pipe = None;
                st.connected = false;
                return;
            }
            let _ = read_frame(pipe);
            st.last_error = None;
        }
    })
    .await
    .map_err(|e| format!("Discord görevi hatası: {e}"))?;

    Ok(())
}
