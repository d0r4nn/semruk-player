#[cfg(target_os = "windows")]
mod imp {
    use std::sync::mpsc::{self, Sender};
    use std::sync::Mutex;
    use tauri::{AppHandle, Emitter};
    use windows::core::HSTRING;
    use windows::Foundation::{TypedEventHandler, Uri};
    use windows::Media::{
        MediaPlaybackStatus, MediaPlaybackType, SystemMediaTransportControls,
        SystemMediaTransportControlsButton, SystemMediaTransportControlsButtonPressedEventArgs,
    };
    use windows::Storage::Streams::RandomAccessStreamReference;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::WinRT::{
        ISystemMediaTransportControlsInterop, RO_INIT_MULTITHREADED, RoInitialize,
    };

    pub struct SmtcMetadataMsg {
        pub title: String,
        pub artist: String,
        pub album: String,
        pub cover_url: String,
        pub is_playing: bool,
    }

    pub struct SmtcManager {
        tx: Mutex<Option<Sender<SmtcMetadataMsg>>>,
    }

    impl SmtcManager {
        pub fn new() -> Self {
            Self {
                tx: Mutex::new(None),
            }
        }

        pub fn update(
            &self,
            title: String,
            artist: String,
            album: String,
            cover_url: String,
            is_playing: bool,
        ) {
            if let Ok(guard) = self.tx.lock() {
                if let Some(tx) = guard.as_ref() {
                    let _ = tx.send(SmtcMetadataMsg {
                        title,
                        artist,
                        album,
                        cover_url,
                        is_playing,
                    });
                }
            }
        }

        pub fn init(&self, app: AppHandle, hwnd_raw: isize) {
            if let Ok(guard) = self.tx.lock() {
                if guard.is_some() {
                    return;
                }
            }

            let (tx, rx) = mpsc::channel::<SmtcMetadataMsg>();
            if let Ok(mut guard) = self.tx.lock() {
                *guard = Some(tx);
            }

            std::thread::spawn(move || unsafe {
                let _ = RoInitialize(RO_INIT_MULTITHREADED);

                let interop: ISystemMediaTransportControlsInterop =
                    match windows::core::factory::<
                        SystemMediaTransportControls,
                        ISystemMediaTransportControlsInterop,
                    >() {
                        Ok(i) => i,
                        Err(_) => return,
                    };

                let hwnd = HWND(hwnd_raw as *mut core::ffi::c_void);
                let smtc: SystemMediaTransportControls = match interop.GetForWindow(hwnd) {
                    Ok(c) => c,
                    Err(_) => return,
                };

                let _ = smtc.SetIsEnabled(true);
                let _ = smtc.SetIsPlayEnabled(true);
                let _ = smtc.SetIsPauseEnabled(true);
                let _ = smtc.SetIsNextEnabled(true);
                let _ = smtc.SetIsPreviousEnabled(true);

                let app_for_handler = app.clone();
                let handler = TypedEventHandler::<
                    SystemMediaTransportControls,
                    SystemMediaTransportControlsButtonPressedEventArgs,
                >::new(move |_, args| {
                    if let Some(args) = args.as_ref() {
                        if let Ok(btn) = args.Button() {
                            if btn == SystemMediaTransportControlsButton::Play
                                || btn == SystemMediaTransportControlsButton::Pause
                            {
                                let _ = app_for_handler.emit("semruk://media-action", "toggle_play");
                            } else if btn == SystemMediaTransportControlsButton::Next {
                                let _ = app_for_handler.emit("semruk://media-action", "skip_next");
                            } else if btn == SystemMediaTransportControlsButton::Previous {
                                let _ = app_for_handler.emit("semruk://media-action", "skip_prev");
                            }
                        }
                    }
                    Ok(())
                });

                let _ = smtc.ButtonPressed(&handler);

                while let Ok(msg) = rx.recv() {
                    let status = if msg.is_playing {
                        MediaPlaybackStatus::Playing
                    } else {
                        MediaPlaybackStatus::Paused
                    };
                    let _ = smtc.SetPlaybackStatus(status);

                    if let Ok(updater) = smtc.DisplayUpdater() {
                        let _ = updater.SetType(MediaPlaybackType::Music);
                        if let Ok(props) = updater.MusicProperties() {
                            let _ = props.SetTitle(&HSTRING::from(msg.title.as_str()));
                            let _ = props.SetArtist(&HSTRING::from(msg.artist.as_str()));
                            let _ = props.SetAlbumTitle(&HSTRING::from(msg.album.as_str()));
                        }

                        if msg.cover_url.starts_with("https://") {
                            if let Ok(uri) = Uri::CreateUri(&HSTRING::from(msg.cover_url.as_str()))
                            {
                                if let Ok(thumb) = RandomAccessStreamReference::CreateFromUri(&uri) {
                                    let _ = updater.SetThumbnail(&thumb);
                                }
                            }
                        }

                        let _ = updater.Update();
                    }
                }
            });
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use tauri::AppHandle;

    pub struct SmtcManager;
    impl SmtcManager {
        pub fn new() -> Self {
            Self
        }
        pub fn init(&self, _app: AppHandle, _hwnd_raw: isize) {}
        pub fn update(
            &self,
            _title: String,
            _artist: String,
            _album: String,
            _cover_url: String,
            _is_playing: bool,
        ) {
        }
    }
}

pub use imp::SmtcManager;

#[tauri::command]
pub fn smtc_update_metadata(
    state: tauri::State<'_, SmtcManager>,
    title: String,
    artist: String,
    album: String,
    cover_url: String,
    is_playing: bool,
) {
    state.update(title, artist, album, cover_url, is_playing);
}
