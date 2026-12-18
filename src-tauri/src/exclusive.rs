//! Exclusive VOD: installation registration, device proofs and playback sessions.
//! The installation key and token stay here (system keyring) and are never logged.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use ed25519_dalek::{Signer, SigningKey};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::async_runtime::Mutex;

const API: &str = "https://api.itvt.xyz";
const VOD: &str = "https://assets-vod.itvt.xyz";
#[cfg(windows)]
const ORIGIN: &str = "http://tauri.localhost";
#[cfg(not(windows))]
const ORIGIN: &str = "tauri://localhost";

const KEYRING_SERVICE: &str = "my.itvt.desktop-app";
const KEYRING_USER: &str = "exclusive-install";

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Install {
    install_id: String,
    install_token: String,
    seed: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    slug: String,
    expires_at: i64,
    bearer: String,
}

#[derive(Default)]
struct Inner {
    install: Option<Install>,
    /// server time at a given local instant, so a wrong computer clock does not matter
    clock: Option<(i64, Instant)>,
    /// films opened in this run; key proofs are signed only for these
    opened: HashSet<String>,
}

#[derive(Default)]
pub struct Exclusive(Mutex<Inner>);

/// Error codes understood by the frontend
fn code_for(status: u16) -> &'static str {
    match status {
        401 => "unauthorized",
        403 => "denied",
        426 => "update",
        429 => "limit",
        503 => "disabled",
        _ => "server",
    }
}

fn version_code() -> u32 {
    let mut parts = env!("CARGO_PKG_VERSION").split('.').map(|p| p.parse::<u32>().unwrap_or(0));
    let mut next = || parts.next().unwrap_or(0);
    next() * 10_000 + next() * 100 + next()
}

fn valid_name(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && !s.starts_with('.')
        && s.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c))
}

/// `https://assets-vod.itvt.xyz/vod/<slug>/master.m3u8` -> slug
fn slug_from_play_url(url: &str) -> Option<String> {
    let rest = url.strip_prefix(VOD)?.strip_prefix("/vod/")?;
    let slug = rest.split('/').next()?;
    valid_name(slug).then(|| slug.to_string())
}

fn signing_key(install: &Install) -> Result<SigningKey, String> {
    let bytes = B64.decode(&install.seed).map_err(|_| "keyring")?;
    let seed: [u8; 32] = bytes.try_into().map_err(|_| "keyring")?;
    Ok(SigningKey::from_bytes(&seed))
}

fn random<const N: usize>() -> Result<[u8; N], String> {
    let mut buf = [0u8; N];
    getrandom::getrandom(&mut buf).map_err(|_| "random")?;
    Ok(buf)
}

/// The three X-App-* headers: Ed25519 over `prefix + subject + timestamp + nonce`
fn proof(install: &Install, prefix: &str, subject: &str, server_now: i64) -> Result<BTreeMap<&'static str, String>, String> {
    let ts = server_now.to_string();
    let nonce = B64.encode(random::<18>()?);
    let signature = signing_key(install)?.sign(format!("{prefix}{subject}{ts}{nonce}").as_bytes());
    Ok(BTreeMap::from([
        ("X-App-Proof", format!("{}.{}", install.install_id, B64.encode(signature.to_bytes()))),
        ("X-App-Timestamp", ts),
        ("X-App-Nonce", nonce),
    ]))
}

fn http() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| "network".into())
}

async fn read_json(request: reqwest::RequestBuilder) -> Result<Value, (u16, String)> {
    let response = request
        .header("Origin", ORIGIN)
        .send()
        .await
        .map_err(|_| (0, "network".to_string()))?;
    let status = response.status().as_u16();
    if status != 200 && status != 201 {
        return Err((status, code_for(status).to_string()));
    }
    response.json().await.map_err(|_| (status, "server".to_string()))
}

fn text(value: &Value, key: &str) -> Result<String, String> {
    value[key].as_str().map(str::to_string).ok_or_else(|| "server".to_string())
}

async fn server_now(inner: &mut Inner) -> Result<i64, String> {
    if let Some((time, at)) = inner.clock {
        if at.elapsed() < Duration::from_secs(600) {
            return Ok(time + at.elapsed().as_secs() as i64);
        }
    }
    let list = read_json(http()?.get(format!("{API}/api/vod?v=4"))).await.map_err(|e| e.1)?;
    let local = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let time = list["serverTime"].as_i64().unwrap_or(local);
    inner.clock = Some((time, Instant::now()));
    Ok(time)
}

async fn register() -> Result<Install, String> {
    let client = http()?;
    let challenge = read_json(client.post(format!("{API}/api/app/challenge"))).await.map_err(|e| e.1)?;
    let challenge = text(&challenge, "challenge")?;
    let key = SigningKey::from_bytes(&random::<32>()?);
    let signature = key.sign(format!("itvt-register-v1.{challenge}").as_bytes());
    let body = json!({
        "challenge": challenge,
        "platform": "desktop",
        "publicKey": B64.encode(key.verifying_key().to_bytes()),
        "appVersionCode": version_code(),
        "proof": B64.encode(signature.to_bytes()),
    });
    let reply = read_json(client.post(format!("{API}/api/app/register")).json(&body)).await.map_err(|e| e.1)?;
    Ok(Install {
        install_id: text(&reply, "installId")?,
        install_token: text(&reply, "installToken")?,
        seed: B64.encode(key.to_bytes()),
    })
}

// The keyring API blocks, so it runs off the async runtime
async fn keyring_call<T: Send + 'static>(
    f: impl FnOnce(keyring::Entry) -> keyring::Result<T> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).and_then(f))
        .await
        .map_err(|_| "keyring".to_string())?
        .map_err(|_| "keyring".to_string())
}

async fn install(inner: &mut Inner) -> Result<Install, String> {
    if let Some(i) = &inner.install {
        return Ok(i.clone());
    }
    let stored = keyring_call(|entry| match entry.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e),
    })
    .await?;
    let found = stored.and_then(|s| serde_json::from_str::<Install>(&s).ok());
    let install = match found {
        Some(i) => i,
        None => {
            let new = register().await?;
            let secret = serde_json::to_string(&new).map_err(|_| "keyring")?;
            keyring_call(move |entry| entry.set_password(&secret)).await?;
            new
        }
    };
    inner.install = Some(install.clone());
    Ok(install)
}

async fn forget(inner: &mut Inner) {
    inner.install = None;
    let _ = keyring_call(|entry| entry.delete_credential()).await;
}

/// `/play` for a ticket, then exchange it at the Worker for a session token
async fn session_for(install: &Install, inner: &mut Inner, id: &str) -> Result<Session, (u16, String)> {
    let local = |e: String| (0, e);
    let client = http().map_err(local)?;
    let now = server_now(inner).await.map_err(local)?;

    let mut request = client
        .post(format!("{API}/api/vod/{id}/play?v=4"))
        .bearer_auth(&install.install_token);
    for (name, value) in proof(install, "itvt-play-v1.", id, now).map_err(local)? {
        request = request.header(name, value);
    }
    let play = read_json(request).await?;
    let slug = play["playUrl"]
        .as_str()
        .and_then(slug_from_play_url)
        .ok_or_else(|| local("server".into()))?;
    let ticket = play["session"]["ticket"].as_str().ok_or_else(|| local("server".into()))?;

    let now = server_now(inner).await.map_err(local)?;
    let mut request = client
        .post(format!("{VOD}/vod/{slug}/session"))
        .json(&json!({ "ticket": ticket }));
    for (name, value) in proof(install, "itvt-session-v1.", &slug, now).map_err(local)? {
        request = request.header(name, value);
    }
    let session = read_json(request).await?;
    Ok(Session {
        expires_at: session["expiresAt"].as_i64().unwrap_or(now + 1800),
        bearer: text(&session, "sessionToken").map_err(local)?,
        slug,
    })
}

async fn open(inner: &mut Inner, id: &str) -> Result<Session, String> {
    let current = install(inner).await?;
    let session = match session_for(&current, inner, id).await {
        Ok(s) => s,
        // revoked installation: register again, once
        Err((401, _)) => {
            forget(inner).await;
            let fresh = install(inner).await?;
            session_for(&fresh, inner, id).await.map_err(|e| e.1)?
        }
        // stale timestamp or nonce: resync the clock, once
        Err((403, _)) => {
            inner.clock = None;
            session_for(&current, inner, id).await.map_err(|e| e.1)?
        }
        Err((_, e)) => return Err(e),
    };
    inner.opened.insert(session.slug.clone());
    Ok(session)
}

#[tauri::command]
pub async fn exclusive_open(state: tauri::State<'_, Exclusive>, id: String) -> Result<Session, String> {
    if !valid_name(&id) {
        return Err("server".into());
    }
    open(&mut *state.0.lock().await, &id).await
}

/// Signs only AES key requests, and only for a film this app has opened
#[tauri::command]
pub async fn exclusive_key_proof(
    state: tauri::State<'_, Exclusive>,
    slug: String,
) -> Result<BTreeMap<&'static str, String>, String> {
    let mut inner = state.0.lock().await;
    if !inner.opened.contains(&slug) {
        return Err("denied".into());
    }
    let current = install(&mut inner).await?;
    let now = server_now(&mut inner).await?;
    proof(&current, "itvt-key-v1.", &slug, now)
}

/// Keeps the window out of screenshots and recordings where the system supports it
#[tauri::command]
pub fn exclusive_protect(window: tauri::Window, on: bool) -> Result<(), String> {
    window.set_content_protected(on).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signature, Verifier};

    fn test_install() -> Install {
        Install { install_id: "abc".into(), install_token: "t".into(), seed: B64.encode([7u8; 32]) }
    }

    #[test]
    fn proof_signs_prefix_subject_time_and_nonce() {
        let install = test_install();
        let headers = proof(&install, "itvt-key-v1.", "test_exclusive", 1_700_000_000).unwrap();
        let (id, sig) = headers["X-App-Proof"].split_once('.').unwrap();
        assert_eq!(id, "abc");
        let message = format!("itvt-key-v1.test_exclusive1700000000{}", headers["X-App-Nonce"]);
        let sig = Signature::from_slice(&B64.decode(sig).unwrap()).unwrap();
        signing_key(&install).unwrap().verifying_key().verify(message.as_bytes(), &sig).unwrap();
        assert!((8..=64).contains(&headers["X-App-Nonce"].len()));
    }

    #[test]
    fn slug_only_from_our_vod_host() {
        assert_eq!(slug_from_play_url("https://assets-vod.itvt.xyz/vod/a_b/master.m3u8"), Some("a_b".into()));
        assert_eq!(slug_from_play_url("https://evil.example/vod/a/master.m3u8"), None);
        assert_eq!(slug_from_play_url("https://assets-vod.itvt.xyz/vod/../master.m3u8"), None);
    }

    /// Talks to the real API and creates an installation there:
    /// `cargo test live_flow -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn live_flow() {
        tauri::async_runtime::block_on(async {
            let install = register().await.expect("register");
            println!("registered installId {}", install.install_id);
            let mut inner = Inner::default();
            let session = session_for(&install, &mut inner, "test-exclusive").await.map_err(|e| e).expect("session");
            println!("session for {} valid {} s", session.slug, session.expires_at - server_now(&mut inner).await.unwrap());
            let client = http().unwrap();
            let base = format!("{VOD}/vod/{}", session.slug);
            let master = client.get(format!("{base}/master.m3u8")).header("Origin", "https://player-itv.itvt.xyz")
                .bearer_auth(&session.bearer).send().await.unwrap();
            println!("master with session: {}", master.status());
            let anonymous = client.get(format!("{base}/master.m3u8")).send().await.unwrap();
            println!("master without session: {}", anonymous.status());
            let mut key = client.get(format!("{base}/key")).header("Origin", "https://player-itv.itvt.xyz")
                .bearer_auth(&session.bearer);
            let now = server_now(&mut inner).await.unwrap();
            for (name, value) in proof(&install, "itvt-key-v1.", &session.slug, now).unwrap() {
                key = key.header(name, value);
            }
            let key = key.send().await.unwrap();
            let status = key.status();
            println!("key with proof: {status}, {} bytes", key.bytes().await.unwrap().len());
        });
    }
}
