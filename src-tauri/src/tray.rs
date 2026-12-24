use crate::windows::{self, CaptureMode};
use tauri::{menu::{Menu, MenuItem, PredefinedMenuItem}, tray::TrayIconBuilder};

pub fn create(app: &tauri::AppHandle) -> tauri::Result<()> {
    let note = MenuItem::with_id(app, "new-note", "New note", true, Some("Control+Alt+N"))?;
    let task = MenuItem::with_id(app, "new-task", "New task", true, Some("Control+Alt+T"))?;
    let open = MenuItem::with_id(app, "open", "Open Basquiat", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Basquiat", true, Some("Command+Q"))?;
    let menu = Menu::with_items(app, &[&note, &task, &open, &separator, &settings, &quit])?;
    TrayIconBuilder::with_id("basquiat")
        .icon_templated(tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?)
        .tooltip("Basquiat").menu(&menu)
        .on_menu_event(|app, event| {
            let result = match event.id.as_ref() {
                "new-note" => windows::show_capture(app.clone(), CaptureMode::Note),
                "new-task" => windows::show_capture(app.clone(), CaptureMode::Task),
                "open" => windows::show_main(app.clone(), None),
                "settings" => windows::show_main(app.clone(), Some("/notes?settings=general".into())),
                "quit" => { crate::lifecycle::request_quit(app); Ok(()) }
                _ => Ok(()),
            };
            if let Err(error) = result { eprintln!("Menu action failed: {error}"); }
        }).build(app)?;
    Ok(())
}
#[tauri::command]
pub fn set_tray_visible(app: tauri::AppHandle, visible: bool) -> Result<(), String> {
    app.tray_by_id("basquiat").ok_or("Tray unavailable")?.set_visible(visible).map_err(|e| e.to_string())
}
