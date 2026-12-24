use std::{collections::HashSet, sync::Mutex, time::Duration};
use tauri::{
    menu::{Menu, MenuItem, MenuItemKind},
    AppHandle, Emitter, Manager, Runtime,
};

/// Windows that still have to confirm they saved; `Some` while a quit is in progress.
#[derive(Default)]
pub struct QuitState {
    waiting: Mutex<Option<HashSet<String>>>,
}

/// The single quit path (⌘Q, tray "Quit Basquiat", user menu): every window flushes its pending autosave and
/// capture drafts (PRODUCT §14, AC4.1), then the app exits; a stuck window can delay it by at most 1.5 s.
pub fn request_quit<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<QuitState>();
    {
        let mut waiting = state.waiting.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if waiting.is_some() { return; }
        let labels: HashSet<String> = app.webview_windows().into_keys().collect();
        if labels.is_empty() { app.exit(0); return; }
        *waiting = Some(labels);
    }
    if app.emit("app://quit-requested", serde_json::json!({})).is_err() { app.exit(0); return; }
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(1500));
        handle.exit(0);
    });
}

#[tauri::command]
pub fn quit_app(app: AppHandle) { request_quit(&app); }

#[tauri::command]
pub fn quit_ready(app: AppHandle, window: tauri::WebviewWindow, state: tauri::State<'_, QuitState>) {
    let mut waiting = state.waiting.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(labels) = waiting.as_mut() {
        labels.remove(window.label());
        if labels.is_empty() {
            drop(waiting);
            app.exit(0);
        }
    }
}

/// The default macOS menu with its Quit item replaced by ours, so ⌘Q flushes before exiting
/// (the predefined item terminates the process without any event the app can wait on).
pub fn app_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(app)?;
    if let Some(MenuItemKind::Submenu(app_menu)) = menu.items()?.into_iter().next() {
        for item in app_menu.items()? {
            if let MenuItemKind::Predefined(predefined) = &item {
                if predefined.text()?.starts_with("Quit") { app_menu.remove(predefined)?; }
            }
        }
        app_menu.append(&MenuItem::with_id(app, "quit", "Quit Basquiat", true, Some("CmdOrCtrl+Q"))?)?;
    }
    Ok(menu)
}

/// No webview may leave the app: a link in a note, AI answer or task update must never load a website in
/// the app's window (where it could pose as the app). Links open in the browser via the opener plugin.
pub fn navigation_guard<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("navigation-guard")
        .on_navigation(|_, url| {
            let dev_server = cfg!(debug_assertions) && matches!(url.host_str(), Some("127.0.0.1" | "localhost"));
            url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost") || url.scheme() == "about" || dev_server
        })
        .build()
}
