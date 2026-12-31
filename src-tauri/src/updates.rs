//! Check only Oddform releases. Installation is manual.

use std::sync::{LazyLock, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_opener::OpenerExt;

use crate::i18n::tr;
use crate::peeks::{self, SystemPeek};

pub const STATUS_EVENT: &str = "updates://status";
const FIRST_CHECK: Duration = Duration::from_secs(60);
const EVERY: Duration = Duration::from_secs(6 * 60 * 60);

/// Mirrors `UpdateStatus` in `src/ipc/updates.ts`.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub current: String,
    /// The newer version found, if any.
    pub available: Option<String>,
    pub checking: bool,
    pub installing: bool,
    /// Why the last check or install failed.
    pub error: Option<String>,
}

struct State {
    status: Status,
    /// The version already announced on the island, so it is said once.
    announced: Option<String>,
}

static STATE: LazyLock<Mutex<State>> = LazyLock::new(|| {
    Mutex::new(State {
        status: Status::default(),
        announced: None,
    })
});

fn state() -> std::sync::MutexGuard<'static, State> {
    STATE.lock().unwrap_or_else(|e| e.into_inner())
}

/// The newer version found, if any (for the tray menu).
pub fn available() -> Option<String> {
    state().status.available.clone()
}

fn changed(app: &AppHandle) {
    let status = state().status.clone();
    crate::tray::refresh(app);
    if let Err(e) = app.emit(STATUS_EVENT, status) {
        log::warn!("could not send the update status: {e}");
    }
}

/// Starts the periodic check, on its own thread: it sleeps most of the time.
pub fn start(app: &AppHandle) {
    state().status.current = app.package_info().version.to_string();
    let app = app.clone();
    let spawned = std::thread::Builder::new()
        .name("quiera-updates".into())
        .spawn(move || {
            std::thread::sleep(FIRST_CHECK);
            loop {
                if crate::settings::get().general.check_updates {
                    tauri::async_runtime::block_on(check(&app, false));
                }
                std::thread::sleep(EVERY);
            }
        });
    if let Err(e) = spawned {
        log::error!("could not start the update check: {e}");
    }
}

/// Looks for a new version. `manual`: asked by the user, who sees errors.
async fn check(app: &AppHandle, manual: bool) {
    {
        let mut state = state();
        if state.status.checking || state.status.installing {
            return;
        }
        state.status.checking = true;
        state.status.error = None;
    }
    changed(app);
    let result = tauri::async_runtime::spawn_blocking(latest)
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r);
    let announce = {
        let mut state = state();
        state.status.checking = false;
        match result {
            Ok(found) => {
                state.status.available = found;
            }
            Err(e) => {
                log::warn!("update check failed: {e}");
                if manual {
                    state.status.error = Some(
                        tr(
                            "Impossible de vérifier (pas de connexion ?)",
                            "Could not check (no connection?)",
                            "Не удалось проверить обновления. Проверьте подключение.",
                        )
                        .into(),
                    );
                }
            }
        }
        let version = state.status.available.clone();
        let new = version.is_some() && version != state.announced;
        if new {
            state.announced.clone_from(&version);
        }
        new.then_some(version).flatten()
    };
    changed(app);
    if let Some(version) = announce {
        log::info!("update available: {version}");
        peeks::announce(app, SystemPeek::Update { version });
    }
}

fn latest() -> Result<Option<String>, String> {
    let mut response =
        ureq::get("https://api.github.com/repos/oddform-dev/quiera-island/releases/latest")
            .header("User-Agent", "Quiera-Oddform")
            .call()
            .map_err(|e| e.to_string())?;
    let data: serde_json::Value = response.body_mut().read_json().map_err(|e| e.to_string())?;
    let tag = data["tag_name"].as_str().ok_or("missing release tag")?;
    let remote = build_number(tag).ok_or("unexpected release tag")?;
    let local = option_env!("ODDFORM_BUILD")
        .and_then(build_number)
        .unwrap_or_default();
    Ok((remote > local).then(|| tag.to_owned()))
}

fn build_number(tag: &str) -> Option<(u64, u64)> {
    let (run, attempt) = tag.strip_prefix("oddform-")?.split_once('-')?;
    Some((run.parse().ok()?, attempt.parse().ok()?))
}

#[test]
fn only_fork_tags() {
    assert_eq!(build_number("v1.0.0"), None);
    assert!(build_number("oddform-10-1") > build_number("oddform-9-2"));
}

async fn install(app: &AppHandle) -> Result<(), String> {
    app.opener()
        .open_url(
            "https://github.com/oddform-dev/quiera-island/releases/latest",
            None::<&str>,
        )
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn updates_status() -> Status {
    state().status.clone()
}

#[tauri::command]
pub async fn updates_check(app: AppHandle) {
    check(&app, true).await;
}

#[tauri::command]
pub async fn updates_install(app: AppHandle) -> Result<(), String> {
    install(&app).await
}

/// The tray item: opens Releases when a version is known, looks for one otherwise.
pub fn tray_clicked(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if available().is_some() {
            let _ = install(&app).await;
        } else {
            check(&app, true).await;
            if state().status.available.is_none() {
                // Nothing new: the settings' About page says so.
                crate::settings::open_window_at(&app, Some("about"));
            }
        }
    });
}
