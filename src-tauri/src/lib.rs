use std::sync::atomic::AtomicU16;
use tauri::Manager;

mod exclusive;
mod player;

/// The webview may only move between the app itself and the services it embeds
fn navigation_allowed(url: &tauri::Url) -> bool {
    let host = url.host_str().unwrap_or("");
    let own = matches!(url.scheme(), "tauri" | "about" | "blob" | "data")
        || matches!(host, "tauri.localhost" | "localhost" | "127.0.0.1");
    own || (url.scheme() == "https"
        && ["itvt.xyz", "odysee.com", "odycdn.com"]
            .iter()
            .any(|d| host == *d || host.ends_with(&format!(".{d}"))))
}

struct ProxyPort(AtomicU16);

/// Major version from `/proc/driver/nvidia/version`
#[cfg(target_os = "linux")]
fn nvidia_major(version: &str) -> Option<u32> {
    let line = version.lines().next()?;
    let number = line
        .split_whitespace()
        .find(|w| w.starts_with(|c: char| c.is_ascii_digit()) && w.contains('.'))?;
    number.split('.').next()?.parse().ok()
}

/// With legacy NVIDIA drivers the webview freezes when a video decoded by nvcodec is closed,
/// so decode in software there. An explicit GST_PLUGIN_FEATURE_RANK still wins.
#[cfg(target_os = "linux")]
fn avoid_legacy_nvdec() {
    let legacy = std::fs::read_to_string("/proc/driver/nvidia/version")
        .ok()
        .and_then(|v| nvidia_major(&v))
        .is_some_and(|major| major <= 470);
    if legacy && std::env::var_os("GST_PLUGIN_FEATURE_RANK").is_none() {
        let off = ["h264", "h264sl", "h265", "h265sl", "vp8", "vp9", "av1"].map(|c| format!("nv{c}dec:NONE"));
        std::env::set_var("GST_PLUGIN_FEATURE_RANK", off.join(","));
    }
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    #[test]
    fn reads_the_driver_version() {
        let text = "NVRM version: NVIDIA UNIX x86_64 Kernel Module  470.256.02  Thu May  2 2024\nGCC version: 12.3.0";
        assert_eq!(super::nvidia_major(text), Some(470));
        assert_eq!(super::nvidia_major("nothing here"), None);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // before any thread or webview starts, they inherit the environment
    #[cfg(target_os = "linux")]
    avoid_legacy_nvdec();

    let proxy = player::AppProxy::start().expect("failed to start proxy");
    let proxy_port = proxy.port;
    eprintln!("[iTVT] Proxy on port {proxy_port}");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("navigation-guard")
                .on_navigation(|_, url| navigation_allowed(url))
                .build(),
        )
        .manage(exclusive::Exclusive::default())
        .manage(ProxyPort(AtomicU16::new(proxy_port)))
        .setup(move |app| {
            let _window = app.get_webview_window("main").unwrap();
            // Don't navigate — load the embedded default `index.html`
            // The frontend calls get_proxy_port via IPC to discover the proxy
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_proxy_port,
            exclusive::exclusive_open,
            exclusive::exclusive_key_proof,
            exclusive::exclusive_protect
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[tauri::command]
fn get_proxy_port(state: tauri::State<'_, ProxyPort>) -> Result<u16, String> {
    Ok(state.0.load(std::sync::atomic::Ordering::Relaxed))
}
