use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '-',
            c if c.is_control() => '-',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "export.txt".to_string()
    } else {
        trimmed.to_string()
    }
}

#[tauri::command]
async fn save_text_file(
    app: tauri::AppHandle,
    default_name: String,
    content: String,
    filter_name: String,
    extensions: Vec<String>,
    open_after_save: bool,
) -> Result<Option<String>, String> {
    let safe_name = sanitize_filename(&default_name);
    let dialog_app = app.clone();

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = dialog_app.dialog().file().set_file_name(&safe_name);
        if !extensions.is_empty() {
            let ext_refs: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
            builder = builder.add_filter(&filter_name, &ext_refs);
        }
        builder.blocking_save_file()
    })
    .await
    .map_err(|e| format!("فشل فتح نافذة الحفظ: {e}"))?;

    let Some(file_path) = picked else {
        return Ok(None);
    };

    let path = file_path
        .into_path()
        .map_err(|e| format!("مسار الحفظ غير صالح: {e}"))?;

    std::fs::write(&path, content.as_bytes()).map_err(|e| format!("تعذر كتابة الملف: {e}"))?;

    let path_str = path.to_string_lossy().to_string();
    if open_after_save {
        let _ = app.opener().open_path(&path_str, None::<&str>);
    }

    Ok(Some(path_str))
}

#[tauri::command]
async fn save_binary_file(
    app: tauri::AppHandle,
    default_name: String,
    bytes: Vec<u8>,
    filter_name: String,
    extensions: Vec<String>,
    open_after_save: bool,
) -> Result<Option<String>, String> {
    let safe_name = sanitize_filename(&default_name);
    let dialog_app = app.clone();

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = dialog_app.dialog().file().set_file_name(&safe_name);
        if !extensions.is_empty() {
            let ext_refs: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
            builder = builder.add_filter(&filter_name, &ext_refs);
        }
        builder.blocking_save_file()
    })
    .await
    .map_err(|e| format!("فشل فتح نافذة الحفظ: {e}"))?;

    let Some(file_path) = picked else {
        return Ok(None);
    };

    let path = file_path
        .into_path()
        .map_err(|e| format!("مسار الحفظ غير صالح: {e}"))?;

    std::fs::write(&path, &bytes).map_err(|e| format!("تعذر كتابة الملف: {e}"))?;

    let path_str = path.to_string_lossy().to_string();
    if open_after_save {
        let _ = app.opener().open_path(&path_str, None::<&str>);
    }

    Ok(Some(path_str))
}

#[tauri::command]
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("رابط غير مدعوم".to_string());
    }
    app.opener()
        .open_url(&url, None::<&str>)
        .map_err(|e| format!("تعذر فتح الرابط: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![save_text_file, save_binary_file, open_external_url])
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
