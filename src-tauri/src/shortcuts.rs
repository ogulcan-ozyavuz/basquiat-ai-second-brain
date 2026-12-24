use crate::{db::Database, windows::{self, CaptureMode}};
use serde::Serialize;
use std::sync::Mutex;
use tauri::Manager;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Clone)]
struct Pair { note: String, task: String }
#[derive(Default)]
pub struct Shortcuts(Mutex<Option<Pair>>);
#[derive(Serialize)]
#[serde(untagged)]
pub enum ShortcutResult {
    Success { ok: bool },
    Failure { ok: bool, which: &'static str, error: &'static str },
}
fn conflict(which: &'static str) -> ShortcutResult {
    ShortcutResult::Failure { ok: false, which, error: "This shortcut is used by another app" }
}
fn register(app: &tauri::AppHandle, accelerator: &str, mode: CaptureMode) -> Result<(), String> {
    app.global_shortcut().on_shortcut(accelerator, move |app, _, event| {
        if event.state == ShortcutState::Pressed {
            if let Err(error) = windows::toggle_capture(app, mode) { eprintln!("Capture shortcut failed: {error}"); }
        }
    }).map_err(|e| e.to_string())
}
fn restore(app: &tauri::AppHandle, old: &Option<Pair>) -> Result<(), String> {
    if let Some(old) = old {
        register(app, &old.note, CaptureMode::Note)?;
        register(app, &old.task, CaptureMode::Task)?;
    }
    Ok(())
}
#[tauri::command]
pub fn update_shortcuts(app: tauri::AppHandle, quick_note: String, quick_task: String) -> Result<ShortcutResult, String> {
    let note: Shortcut = match quick_note.parse() { Ok(s) => s, Err(_) => return Ok(conflict("quickNote")) };
    let task: Shortcut = match quick_task.parse() { Ok(s) => s, Err(_) => return Ok(conflict("quickTask")) };
    if note == task { return Ok(conflict("quickTask")); }
    let state = app.state::<Shortcuts>();
    let mut current = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(old) = current.as_ref() {
        app.global_shortcut().unregister(old.note.as_str()).map_err(|e| e.to_string())?;
        if let Err(error) = app.global_shortcut().unregister(old.task.as_str()) {
            register(&app, &old.note, CaptureMode::Note)?;
            return Err(error.to_string());
        }
    }
    if register(&app, &quick_note, CaptureMode::Note).is_err() {
        restore(&app, &current)?;
        return Ok(conflict("quickNote"));
    }
    if register(&app, &quick_task, CaptureMode::Task).is_err() {
        app.global_shortcut().unregister(quick_note.as_str()).map_err(|e| e.to_string())?;
        restore(&app, &current)?;
        return Ok(conflict("quickTask"));
    }
    crate::tray::show_shortcuts(&app, &quick_note, &quick_task);
    *current = Some(Pair { note: quick_note, task: quick_task });
    Ok(ShortcutResult::Success { ok: true })
}
pub fn initialize(app: &tauri::AppHandle) -> Result<(), String> {
    if app.state::<Shortcuts>().0.lock().map_err(|e| e.to_string())?.is_some() { return Ok(()); }
    let pair = {
        let db = app.state::<Database>(); let connection = db.connection.lock().map_err(|e| e.to_string())?;
        let setting = |key: &str, fallback: &str| -> String {
            connection.query_row("SELECT value FROM settings WHERE key = ?", [key], |r| r.get::<_, String>(0))
                .ok().and_then(|v| serde_json::from_str::<String>(&v).ok()).unwrap_or_else(|| fallback.into())
        };
        Pair { note: setting("shortcuts.quickNote", "Control+Alt+N"), task: setting("shortcuts.quickTask", "Control+Alt+T") }
    };
    match update_shortcuts(app.clone(), pair.note, pair.task)? {
        ShortcutResult::Success { .. } => Ok(()),
        ShortcutResult::Failure { which, error, .. } => Err(format!("{which}: {error}")),
    }
}
