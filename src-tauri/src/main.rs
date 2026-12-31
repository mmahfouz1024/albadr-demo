// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
fn ensure_valid_webview2_folder() {
    use std::fs;
    use std::path::PathBuf;

    // Respect explicit user/system override if already set
    if std::env::var_os("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER").is_some() {
        return;
    }

    let roots = [
        PathBuf::from(r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application"),
        PathBuf::from(r"C:\Program Files\Microsoft\EdgeWebView\Application"),
    ];

    for root in roots {
        let Ok(entries) = fs::read_dir(&root) else {
            continue;
        };

        let mut versions: Vec<(Vec<u64>, PathBuf)> = Vec::new();
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let parsed: Result<Vec<u64>, _> = name.split('.').map(|p| p.parse::<u64>()).collect();
            if let Ok(parts) = parsed {
                if !parts.is_empty() {
                    versions.push((parts, path));
                }
            }
        }

        if versions.is_empty() {
            continue;
        }

        versions.sort_by(|a, b| b.0.cmp(&a.0));

        // If the newest version folder is intact, use standard Evergreen WebView2
        if versions[0].1.join("msedgewebview2.exe").is_file() {
            return;
        }

        // Otherwise fall back to the newest intact sibling version folder
        for (_, dir) in versions.into_iter().skip(1) {
            if dir.join("msedgewebview2.exe").is_file() {
                std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", &dir);
                return;
            }
        }
    }
}

fn main() {
    #[cfg(target_os = "windows")]
    ensure_valid_webview2_folder();

    albadr_lib::run()
}
