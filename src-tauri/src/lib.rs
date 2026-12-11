mod cover_cache;
mod lyrics;
mod soloist;
mod spotify_auth;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};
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
    app.state::<soloist::SoloistManager>().shutdown();
    app.exit(0);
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

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window
                    .state::<AppPrefs>()
                    .close_to_tray
                    .load(Ordering::Relaxed)
                {
                    api.prevent_close();
                    let _ = window.hide();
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
            lyrics::lyrics_get_config,
            lyrics::lyrics_save_config,
            lyrics::lyrics_clear_cache,
            lyrics::lyrics_fetch,
            set_close_to_tray,
            quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building semruk-player");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            app_handle.state::<soloist::SoloistManager>().shutdown();
        }
    });
}
