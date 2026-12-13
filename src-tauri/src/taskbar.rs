#[cfg(target_os = "windows")]
mod imp {
    use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Emitter};
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
    };
    use windows::Win32::UI::Shell::{
        ITaskbarList3, THBF_ENABLED, THB_ICON, THB_TOOLTIP, THBN_CLICKED, THUMBBUTTON,
        TaskbarList,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, CreateIcon, GWLP_WNDPROC, HICON, RegisterWindowMessageW,
        SetWindowLongPtrW, WM_COMMAND, WNDPROC,
    };

    const BTN_PREV: u32 = 4001;
    const BTN_PLAY_PAUSE: u32 = 4002;
    const BTN_NEXT: u32 = 4003;

    static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
    static ORIG_WNDPROC: AtomicIsize = AtomicIsize::new(0);
    static TASKBAR_CREATED_MSG: AtomicU32 = AtomicU32::new(0);
    static BUTTONS_ADDED: AtomicBool = AtomicBool::new(false);

    #[derive(Copy, Clone)]
    enum IconGlyph {
        Prev,
        PlayPause,
        Next,
    }

    fn rasterize_glyph_icon(glyph: IconGlyph) -> Option<HICON> {
        // 16x16 32bpp BGRA XOR buffer + 1bpp AND mask (0 = use per-pixel alpha)
        let mut xor = [0u8; 16 * 16 * 4];
        let and = [0u8; 32];

        let mut set_px = |x: i32, y: i32| {
            if (0..16).contains(&x) && (0..16).contains(&y) {
                let idx = ((y * 16 + x) * 4) as usize;
                xor[idx] = 242;     // B
                xor[idx + 1] = 244; // G
                xor[idx + 2] = 246; // R
                xor[idx + 3] = 255; // A
            }
        };

        match glyph {
            IconGlyph::Prev => {
                // Vertical bar at x=3..4, left-pointing triangle at x=6..12
                for y in 3..=12 {
                    set_px(3, y);
                    set_px(4, y);
                }
                for dx in 0..=6 {
                    let half = dx;
                    for dy in -half..=half {
                        if 8 + dy >= 2 && 8 + dy <= 13 {
                            set_px(6 + dx, 8 + dy);
                        }
                    }
                }
            }
            IconGlyph::PlayPause => {
                // Play triangle (left) + Pause bars (right)
                for dx in 0..=4 {
                    let half = 4 - dx;
                    for dy in -half..=half {
                        set_px(2 + dx, 8 + dy);
                    }
                }
                for y in 3..=12 {
                    set_px(9, y);
                    set_px(10, y);
                    set_px(12, y);
                    set_px(13, y);
                }
            }
            IconGlyph::Next => {
                // Right-pointing triangle at x=3..9, vertical bar at x=11..12
                for dx in 0..=6 {
                    let half = 6 - dx;
                    for dy in -half..=half {
                        if 8 + dy >= 2 && 8 + dy <= 13 {
                            set_px(3 + dx, 8 + dy);
                        }
                    }
                }
                for y in 3..=12 {
                    set_px(11, y);
                    set_px(12, y);
                }
            }
        }

        unsafe { CreateIcon(None, 16, 16, 1, 32, and.as_ptr(), xor.as_ptr()).ok() }
    }

    fn write_tooltip(buf: &mut [u16; 260], text: &str) {
        buf.fill(0);
        for (i, ch) in text.encode_utf16().take(259).enumerate() {
            buf[i] = ch;
        }
    }

    unsafe fn add_thumb_buttons(hwnd: HWND) {
        if BUTTONS_ADDED.load(Ordering::Relaxed) {
            return;
        }
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let Ok(tb): Result<ITaskbarList3, _> =
                CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER)
            else {
                return;
            };
            if tb.HrInit().is_err() {
                return;
            }

            let Some(icon_prev) = rasterize_glyph_icon(IconGlyph::Prev) else {
                return;
            };
            let Some(icon_play) = rasterize_glyph_icon(IconGlyph::PlayPause) else {
                return;
            };
            let Some(icon_next) = rasterize_glyph_icon(IconGlyph::Next) else {
                return;
            };

            let mut btns: [THUMBBUTTON; 3] = core::mem::zeroed();

            btns[0].dwMask = THB_ICON | THB_TOOLTIP | windows::Win32::UI::Shell::THB_FLAGS;
            btns[0].iId = BTN_PREV;
            btns[0].hIcon = icon_prev;
            btns[0].dwFlags = THBF_ENABLED;
            write_tooltip(&mut btns[0].szTip, "Önceki Parça");

            btns[1].dwMask = THB_ICON | THB_TOOLTIP | windows::Win32::UI::Shell::THB_FLAGS;
            btns[1].iId = BTN_PLAY_PAUSE;
            btns[1].hIcon = icon_play;
            btns[1].dwFlags = THBF_ENABLED;
            write_tooltip(&mut btns[1].szTip, "Oynat / Duraklat");

            btns[2].dwMask = THB_ICON | THB_TOOLTIP | windows::Win32::UI::Shell::THB_FLAGS;
            btns[2].iId = BTN_NEXT;
            btns[2].hIcon = icon_next;
            btns[2].dwFlags = THBF_ENABLED;
            write_tooltip(&mut btns[2].szTip, "Sonraki Parça");

            if tb.ThumbBarAddButtons(hwnd, &btns).is_ok() {
                BUTTONS_ADDED.store(true, Ordering::Relaxed);
            }
        }
    }

    unsafe extern "system" fn subclass_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        let created_msg = TASKBAR_CREATED_MSG.load(Ordering::Relaxed);
        if created_msg != 0 && msg == created_msg {
            BUTTONS_ADDED.store(false, Ordering::Relaxed);
            unsafe {
                add_thumb_buttons(hwnd);
            }
        } else if msg == WM_COMMAND {
            let hi = ((wparam.0 >> 16) & 0xFFFF) as u32;
            let lo = (wparam.0 & 0xFFFF) as u32;
            if hi == THBN_CLICKED {
                if let Some(app) = APP_HANDLE.get() {
                    match lo {
                        BTN_PREV => {
                            let _ = app.emit("semruk://media-action", "skip_prev");
                            return LRESULT(0);
                        }
                        BTN_PLAY_PAUSE => {
                            let _ = app.emit("semruk://media-action", "toggle_play");
                            return LRESULT(0);
                        }
                        BTN_NEXT => {
                            let _ = app.emit("semruk://media-action", "skip_next");
                            return LRESULT(0);
                        }
                        _ => {}
                    }
                }
            }
        }

        let prev = ORIG_WNDPROC.load(Ordering::Relaxed);
        if prev != 0 {
            let prev_fn: WNDPROC = unsafe { core::mem::transmute(prev) };
            return unsafe { CallWindowProcW(prev_fn, hwnd, msg, wparam, lparam) };
        }
        LRESULT(0)
    }

    pub fn install_taskbar_toolbar(app: AppHandle, hwnd_raw: isize) {
        let _ = APP_HANDLE.set(app);
        let hwnd = HWND(hwnd_raw as *mut core::ffi::c_void);

        unsafe {
            let msg_name: Vec<u16> = "TaskbarButtonCreated\0".encode_utf16().collect();
            let msg_id = RegisterWindowMessageW(PCWSTR(msg_name.as_ptr()));
            TASKBAR_CREATED_MSG.store(msg_id, Ordering::Relaxed);

            let prev = SetWindowLongPtrW(hwnd, GWLP_WNDPROC, subclass_proc as *const () as isize);
            ORIG_WNDPROC.store(prev, Ordering::Relaxed);

            add_thumb_buttons(hwnd);
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use tauri::AppHandle;
    pub fn install_taskbar_toolbar(_app: AppHandle, _hwnd_raw: isize) {}
}

pub use imp::install_taskbar_toolbar;
