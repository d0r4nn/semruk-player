mod cover_cache;
mod credits;
mod discord_rpc;
mod lyrics;
mod smtc;
mod soloist;
mod spotify_auth;
mod taskbar;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

pub struct AppPrefs {
    pub close_to_tray: AtomicBool,
}

impl Default for AppPrefs {
    fn default() -> Self {
        Self {
            close_to_tray: AtomicBool::new(false),
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn set_close_to_tray(state: State<'_, AppPrefs>, enabled: bool) {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    if let Some(win) = app.get_webview_window("floating-lyrics") {
        let _ = win.close();
    }
    app.state::<discord_rpc::DiscordRpcManager>().shutdown();
    app.state::<soloist::SoloistManager>().shutdown();
    app.exit(0);
}

#[tauri::command]
fn set_window_material(app: AppHandle, material: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if let Some(win) = app.get_webview_window("main") {
            let _ = window_vibrancy::clear_mica(&win);
            let _ = window_vibrancy::clear_acrylic(&win);
            match material.as_str() {
                "mica" => {
                    if window_vibrancy::apply_mica(&win, Some(true)).is_err() {
                        let _ = window_vibrancy::apply_acrylic(&win, Some((10, 10, 14, 155)));
                    }
                }
                "acrylic" => {
                    let _ = window_vibrancy::apply_acrylic(&win, Some((10, 10, 14, 145)));
                }
                _ => {}
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, material);
    }
    Ok(())
}

#[tauri::command]
fn toggle_floating_lyrics(app: AppHandle) -> Result<bool, String> {
    if let Some(win) = app.get_webview_window("floating-lyrics") {
        let is_vis = win.is_visible().unwrap_or(false);
        if is_vis {
            let _ = win.close();
            let _ = app.emit("semruk://floating-lyrics-state", false);
            return Ok(false);
        }
        let _ = win.set_ignore_cursor_events(false);
        let _ = win.show();
        let _ = app.emit("semruk://floating-lyrics-state", true);
        return Ok(true);
    }

    let win = WebviewWindowBuilder::new(
        &app,
        "floating-lyrics",
        WebviewUrl::App("index.html#floating-lyrics".into()),
    )
    .title("Semruk Mini Sözler")
    .inner_size(680.0, 132.0)
    .min_inner_size(360.0, 90.0)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(true)
    .shadow(false)
    .build()
    .map_err(|e| format!("Yüzen söz penceresi açılamadı: {e}"))?;

    let _ = win.show();
    let _ = app.emit("semruk://floating-lyrics-state", true);
    Ok(true)
}

#[tauri::command]
fn set_floating_lyrics_click_through(app: AppHandle, ignore: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("floating-lyrics") {
        win.set_ignore_cursor_events(ignore)
            .map_err(|e| format!("Tıklama geçirgenliği ayarlanamadı: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn is_floating_lyrics_open(app: AppHandle) -> bool {
    app.get_webview_window("floating-lyrics")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let play_pause = Shortcut::new(None, Code::MediaPlayPause);
                    let next = Shortcut::new(None, Code::MediaTrackNext);
                    let prev = Shortcut::new(None, Code::MediaTrackPrevious);
                    if shortcut == &play_pause {
                        let _ = app.emit("semruk://media-action", "toggle_play");
                    } else if shortcut == &next {
                        let _ = app.emit("semruk://media-action", "skip_next");
                    } else if shortcut == &prev {
                        let _ = app.emit("semruk://media-action", "skip_prev");
                    }
                })
                .build(),
        )
        .manage(soloist::SoloistManager::new())
        .manage(discord_rpc::DiscordRpcManager::new())
        .manage(smtc::SmtcManager::new())
        .manage(AppPrefs::default())
        .setup(|app| {
            // System Tray Menu
            let show_item = MenuItemBuilder::with_id("show", "Semruk Player'ı Göster").build(app)?;
            let play_item = MenuItemBuilder::with_id("toggle_play", "Oynat / Duraklat").build(app)?;
            let next_item = MenuItemBuilder::with_id("skip_next", "Sonraki Parça").build(app)?;
            let prev_item = MenuItemBuilder::with_id("skip_prev", "Önceki Parça").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Çıkış").build(app)?;

            let menu = MenuBuilder::new(app)
                .item(&show_item)
                .separator()
                .item(&play_item)
                .item(&next_item)
                .item(&prev_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Semruk Player")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "toggle_play" => {
                        let _ = app.emit("semruk://media-action", "toggle_play");
                    }
                    "skip_next" => {
                        let _ = app.emit("semruk://media-action", "skip_next");
                    }
                    "skip_prev" => {
                        let _ = app.emit("semruk://media-action", "skip_prev");
                    }
                    "quit" => {
                        app.state::<discord_rpc::DiscordRpcManager>().shutdown();
                        app.state::<soloist::SoloistManager>().shutdown();
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app);

            // Register hardware media keys gracefully (ignore conflicts)
            let _ = app
                .global_shortcut()
                .register(Shortcut::new(None, Code::MediaPlayPause));
            let _ = app
                .global_shortcut()
                .register(Shortcut::new(None, Code::MediaTrackNext));
            let _ = app
                .global_shortcut()
                .register(Shortcut::new(None, Code::MediaTrackPrevious));

            #[cfg(target_os = "windows")]
            if let Some(main_win) = app.get_webview_window("main") {
                if let Ok(hwnd) = main_win.hwnd() {
                    let hwnd_raw = hwnd.0 as isize;
                    app.state::<smtc::SmtcManager>()
                        .init(app.handle().clone(), hwnd_raw);
                    taskbar::install_taskbar_toolbar(app.handle().clone(), hwnd_raw);
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    if window
                        .state::<AppPrefs>()
                        .close_to_tray
                        .load(Ordering::Relaxed)
                    {
                        api.prevent_close();
                        let _ = window.hide();
                    } else if let Some(fl) = window.app_handle().get_webview_window("floating-lyrics")
                    {
                        let _ = fl.close();
                    }
                }
            } else if let tauri::WindowEvent::Destroyed = event {
                if window.label() == "floating-lyrics" {
                    let _ = window
                        .app_handle()
                        .emit("semruk://floating-lyrics-state", false);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            soloist::soloist_get_config,
            soloist::soloist_save_config,
            soloist::soloist_get_status,
            soloist::soloist_check_and_update,
            soloist::soloist_start,
            soloist::soloist_stop,
            spotify_auth::spotify_get_session,
            spotify_auth::spotify_save_client_id,
            spotify_auth::spotify_oauth_login,
            spotify_auth::spotify_refresh_token,
            spotify_auth::spotify_logout,
            cover_cache::cache_discover_covers,
            cover_cache::get_cover_cache_stats,
            cover_cache::clear_cover_cache,
            credits::fetch_track_credits,
            credits::fetch_artist_dossier,
            discord_rpc::discord_get_status,
            discord_rpc::discord_save_config,
            discord_rpc::discord_update_presence,
            smtc::smtc_update_metadata,
            set_window_material,
            lyrics::lyrics_get_config,
            lyrics::lyrics_save_config,
            lyrics::lyrics_clear_cache,
            lyrics::lyrics_fetch,
            toggle_floating_lyrics,
            set_floating_lyrics_click_through,
            is_floating_lyrics_open,
            set_close_to_tray,
            quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building semruk-player");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            app_handle
                .state::<discord_rpc::DiscordRpcManager>()
                .shutdown();
            app_handle.state::<soloist::SoloistManager>().shutdown();
        }
    });
}
