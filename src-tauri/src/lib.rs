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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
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
