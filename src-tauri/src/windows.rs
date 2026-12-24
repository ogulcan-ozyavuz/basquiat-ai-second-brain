use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager, LogicalPosition, WebviewUrl, WebviewWindowBuilder};

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CaptureMode { Note, Task }
#[derive(Default)]
pub struct WindowState { main_was_focused: AtomicBool }
pub fn capture_origin(monitor: (f64, f64, f64, f64), panel: (f64, f64)) -> (f64, f64) {
    (monitor.0 + (monitor.2 - panel.0) / 2.0, monitor.1 + monitor.3 * 0.22 - 48.0)
}
// Tao 0.38 cursor_position scales desktop points by the primary display scale,
// but its macOS monitor_from_point consumes unscaled CGDisplayBounds points.
fn monitor_lookup_point(cursor: (f64, f64), primary_scale: f64) -> (f64, f64) {
    (cursor.0 / primary_scale, cursor.1 / primary_scale)
}
/// Transparent, borderless and larger than the card (shadow margin, room to grow). No window effect: a
/// vibrancy layer always covers the whole window, which showed as a gray box around the card.
pub fn create_capture(app: &tauri::AppHandle) -> Result<(), String> {
    if app.get_webview_window("capture").is_some() { return Ok(()); }
    WebviewWindowBuilder::new(app, "capture", WebviewUrl::App("capture.html".into()))
        .title("Quick Capture").inner_size(736.0, 656.0).transparent(true)
        .decorations(false).always_on_top(true).skip_taskbar(true)
        .visible_on_all_workspaces(true).resizable(false).shadow(false)
        .visible(false).focused(false)
        .build().map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn show_capture(app: tauri::AppHandle, mode: CaptureMode) -> Result<(), String> {
    // Wall-clock stamp for the AC1.1 latency log in the capture window (same clock as JS Date.now()).
    let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
    let window = app.get_webview_window("capture").ok_or("Capture is not ready")?;
    if !window.is_visible().map_err(|e| e.to_string())? {
        let focused = app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false));
        app.state::<WindowState>().main_was_focused.store(focused, Ordering::Relaxed);
    }
    let cursor = window.cursor_position().map_err(|e| e.to_string())?;
    let primary = window.primary_monitor().map_err(|e| e.to_string())?
        .ok_or("Primary monitor unavailable")?;
    let point = monitor_lookup_point((cursor.x, cursor.y), primary.scale_factor());
    if let Some(monitor) = window.monitor_from_point(point.0, point.1).map_err(|e| e.to_string())? {
        let scale = monitor.scale_factor();
        let p = monitor.position().to_logical::<f64>(scale);
        let s = monitor.size().to_logical::<f64>(scale);
        let origin = capture_origin((p.x, p.y, s.width, s.height), (736.0, 656.0));
        window.set_position(LogicalPosition::new(origin.0, origin.1)).map_err(|e| e.to_string())?;
    }
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    window.emit("capture://open", serde_json::json!({ "mode": mode, "at": at })).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn hide_capture(app: tauri::AppHandle, restore_focus: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("capture") { window.hide().map_err(|e| e.to_string())?; }
    if restore_focus && !app.state::<WindowState>().main_was_focused.load(Ordering::Relaxed) {
        app.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}
pub fn toggle_capture(app: &tauri::AppHandle, mode: CaptureMode) -> Result<(), String> {
    if app.get_webview_window("capture").is_some_and(|w| w.is_visible().unwrap_or(false)) {
        hide_capture(app.clone(), true)
    } else { show_capture(app.clone(), mode) }
}
#[tauri::command]
pub fn show_main(app: tauri::AppHandle, route: Option<String>) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("Main window unavailable")?;
    window.show().map_err(|e| e.to_string())?;
    window.unminimize().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    if let Some(route) = route { window.emit("main://navigate", serde_json::json!({ "route": route })).map_err(|e| e.to_string())?; }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn capture_origin_centers_on_monitor_at_22_percent() {
        assert_eq!(capture_origin((-1440.0, 100.0, 1440.0, 900.0), (736.0, 656.0)), (-1088.0, 250.0));
    }
    #[test]
    fn retina_cursor_is_normalized_before_monitor_lookup() {
        assert_eq!(monitor_lookup_point((2400.0, 1200.0), 2.0), (1200.0, 600.0));
    }

    #[test]
    fn mixed_scale_lookup_uses_primary_not_destination_scale() {
        // A 1x display to the right of the 1440pt-wide 2x primary display.
        // Tao returns desktop points multiplied by the primary's 2x scale.
        let point = monitor_lookup_point((3200.0, 800.0), 2.0);
        assert_eq!(point, (1600.0, 400.0));
        assert!(point.0 >= 1440.0 && point.0 < 3360.0);
        // Conversely, a Retina secondary does not change a 1x primary's cursor units.
        assert_eq!(monitor_lookup_point((1600.0, 400.0), 1.0), (1600.0, 400.0));
    }

    #[test]
    fn cursor_lookup_preserves_negative_monitor_origins() {
        let point = monitor_lookup_point((-2200.0, -600.0), 2.0);
        assert_eq!(point, (-1100.0, -300.0));
        assert_eq!(capture_origin((-1920.0, -1080.0, 1920.0, 1080.0), (736.0, 656.0)), (-1328.0, -890.4));
    }
}
