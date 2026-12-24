mod db;
mod backup;
mod windows;
mod files;
mod keychain;
mod shortcuts;
mod tray;
mod lifecycle;
mod legacy;
mod wispr;
mod attachments;

const DB_FILE: &str = "basquiat.db";

use tauri::{Emitter, Manager};

#[tauri::command]
async fn app_ready(app: tauri::AppHandle) -> Result<(), String> {
    windows::create_capture(&app)?;
    // Existing databases already contain settings; fresh databases are migrated by main first.
    if let Err(error) = shortcuts::initialize(&app) { eprintln!("Shortcut registration failed: {error}"); }
    app.emit("app://ready", serde_json::json!({})).map_err(|e| e.to_string())
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Err(error) = windows::show_main(app.clone(), None) { eprintln!("{error}"); }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().with_filter(|label| label == "main").build())
        .plugin(tauri_plugin_autostart::Builder::new().macos_launcher(tauri_plugin_autostart::MacosLauncher::LaunchAgent).build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(lifecycle::navigation_guard())
        .menu(lifecycle::app_menu)
        .on_menu_event(|app, event| {
            if event.id() == "quit" { lifecycle::request_quit(app); }
        })
        .manage(windows::WindowState::default())
        .manage(shortcuts::Shortcuts::default())
        .manage(lifecycle::QuitState::default())
        .manage(wispr::AppNames::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            // Pre-release installs lived under the old name; move them before the database is opened.
            if let Err(error) = legacy::migrate_data_dir(&dir, DB_FILE) { eprintln!("Could not move old data: {error}"); }
            std::fs::create_dir_all(&dir)?;
            let path = dir.join(DB_FILE);
            app.manage(db::Database { connection: std::sync::Mutex::new(db::open(&path)?), path });
            tray::create(app.handle())?;
            backup::schedule(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if let Err(error) = window.hide() { eprintln!("Hide window failed: {error}"); }
            }
        })
        .invoke_handler(tauri::generate_handler![
            db::db_select, db::db_execute, db::db_batch, db::db_path,
            keychain::get_api_key, keychain::set_api_key, keychain::delete_api_key,
            shortcuts::update_shortcuts, windows::show_capture, windows::hide_capture,
            windows::show_main, backup::backup_now, backup::backup_last,
            files::write_files, tray::set_tray_visible, app_ready, lifecycle::quit_app, lifecycle::quit_ready,
            wispr::wispr_status, wispr::wispr_read,
            attachments::attachments_dir, attachments::attachment_write, attachments::attachment_import,
            attachments::attachments_list, attachments::attachments_remove, attachments::attachments_copy
        ])
        .build(tauri::generate_context!()).expect("Failed to initialize Basquiat");
    app.run(|app, event| {
        if let tauri::RunEvent::Reopen { .. } = event {
            if let Err(error) = windows::show_main(app.clone(), None) { eprintln!("{error}"); }
        }
    });
}
