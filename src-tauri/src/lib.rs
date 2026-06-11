mod fs_browser;
mod path_util;
mod preferences;
mod securefs;
mod setup;
mod store;
mod tray;
mod tty_log;
mod winfsp_check;
mod winfsp_install;

use path_util::normalize_mount_point;
use preferences::{AppPreferences, AppPreferencesPatch, PreferencesStore};
use securefs::{
    change_password, create_vault, is_mount_accessible, is_mounted, is_vault_storage, mount_vault,
    resolve_binary, unmount_vault, version,
};
use setup::{
    ensure_integration_from_environment, finalize_setup_with_app,
    get_setup_status as build_setup_status, install_securefs_from_bundle,
    install_winfsp_from_bundle, run_auto_setup,
};
use std::path::PathBuf;
use std::sync::Mutex;
use store::{VaultRecord, VaultStore};
use tauri::{AppHandle, Manager, State, WindowEvent};

pub struct AppState {
    pub store: VaultStore,
    pub prefs: PreferencesStore,
}

pub(crate) fn map_err<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

#[tauri::command]
fn get_system_status(app: AppHandle) -> Result<serde_json::Value, String> {
    let securefs_version = version().unwrap_or_else(|e| e.to_string());
    let winfsp = winfsp_check::platform_status().unwrap_or_else(|e| e.to_string());
    let setup = build_setup_status(&app);
    Ok(serde_json::json!({
        "securefsVersion": securefs_version,
        "winfspStatus": winfsp,
        "securefsPath": resolve_binary().ok().map(|p| p.display().to_string()),
        "setupComplete": setup.setup_complete,
    }))
}

#[tauri::command]
fn get_setup_status(app: AppHandle) -> Result<setup::SetupStatus, String> {
    Ok(build_setup_status(&app))
}

#[tauri::command]
fn install_bundled_winfsp(app: AppHandle) -> Result<String, String> {
    install_winfsp_from_bundle(&app)
}

#[tauri::command]
fn install_bundled_securefs(app: AppHandle) -> Result<String, String> {
    install_securefs_from_bundle(&app)
}

#[tauri::command]
fn run_setup_auto_integrate(app: AppHandle) -> Result<setup::SetupStatus, String> {
    run_auto_setup(&app)
}

#[tauri::command]
fn complete_setup(app: AppHandle) -> Result<setup::SetupStatus, String> {
    finalize_setup_with_app(&app)
}

#[tauri::command]
fn get_preferences(state: State<'_, Mutex<AppState>>) -> Result<AppPreferences, String> {
    let app = state.lock().map_err(map_err)?;
    app.prefs.get().map_err(map_err)
}

#[tauri::command]
fn set_preferences(
    theme: Option<String>,
    tray_mode: Option<bool>,
    ui_mode: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<AppPreferences, String> {
    let app = state.lock().map_err(map_err)?;
    app.prefs
        .update(AppPreferencesPatch {
            theme,
            tray_mode,
            ui_mode,
        })
        .map_err(map_err)
}

#[tauri::command]
fn show_main_window(app: AppHandle) -> Result<(), String> {
    tray::show_main_window(&app);
    Ok(())
}

#[tauri::command]
fn list_vaults(state: State<'_, Mutex<AppState>>) -> Result<Vec<VaultRecord>, String> {
    let app = state.lock().map_err(map_err)?;
    app.store.list().map_err(map_err)
}

#[tauri::command]
fn register_vault(
    name: String,
    storage_path: String,
    mount_point: String,
    format: String,
    app: AppHandle,
    state: State<'_, Mutex<AppState>>,
) -> Result<VaultRecord, String> {
    let record = {
        let app_state = state.lock().map_err(map_err)?;
        app_state
            .store
            .add(
                name,
                storage_path,
                normalize_mount_point(&mount_point),
                format,
            )
            .map_err(map_err)?
    };
    #[cfg(desktop)]
    tray::notify_vaults_changed(&app);
    Ok(record)
}

#[tauri::command]
fn remove_vault(
    id: String,
    app: AppHandle,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    {
        let app_state = state.lock().map_err(map_err)?;
        app_state.store.remove(&id).map_err(map_err)?;
    }
    #[cfg(desktop)]
    tray::notify_vaults_changed(&app);
    Ok(())
}

#[tauri::command]
fn create_securefs_vault(
    storage_path: String,
    password: String,
    format: String,
    name: String,
    mount_point: String,
    app: AppHandle,
    state: State<'_, Mutex<AppState>>,
) -> Result<VaultRecord, String> {
    let path = PathBuf::from(&storage_path);
    if path.exists() && is_vault_storage(&path) {
        return Err("该目录已是 securefs 卷".into());
    }
    std::fs::create_dir_all(&path).map_err(map_err)?;
    create_vault(&path, &password, &format).map_err(map_err)?;
    let mount_point = normalize_mount_point(&mount_point);
    let record = {
        let app_state = state.lock().map_err(map_err)?;
        app_state
            .store
            .add(name, storage_path, mount_point, format)
            .map_err(map_err)?
    };
    #[cfg(desktop)]
    tray::notify_vaults_changed(&app);
    Ok(record)
}

#[tauri::command]
async fn mount_securefs_vault(
    id: String,
    password: String,
    app: AppHandle,
    state: State<'_, Mutex<AppState>>,
) -> Result<VaultRecord, String> {
    let (storage, mount_point) = {
        let app = state.lock().map_err(map_err)?;
        let vault = app.store.get(&id).map_err(map_err)?;
        let storage = PathBuf::from(&vault.storage_path);
        if !is_vault_storage(&storage) {
            return Err("存储目录无效，缺少 .config.pb".into());
        }
        (storage, vault.mount_point.clone())
    };

    tauri::async_runtime::spawn_blocking(move || mount_vault(&storage, &mount_point, &password))
        .await
        .map_err(|e| e.to_string())?
        .map_err(map_err)?;

    let record = {
        let app_state = state.lock().map_err(map_err)?;
        app_state.store.update_mounted(&id, true).map_err(map_err)?
    };
    #[cfg(desktop)]
    tray::notify_vaults_changed(&app);
    Ok(record)
}

#[tauri::command]
async fn unmount_securefs_vault(
    id: String,
    app: AppHandle,
    state: State<'_, Mutex<AppState>>,
) -> Result<VaultRecord, String> {
    let mount_point = {
        let app = state.lock().map_err(map_err)?;
        app.store.get(&id).map_err(map_err)?.mount_point.clone()
    };

    tauri::async_runtime::spawn_blocking(move || {
        if is_mounted(&mount_point).unwrap_or(false) {
            unmount_vault(&mount_point)
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(map_err)?;

    let record = {
        let app_state = state.lock().map_err(map_err)?;
        app_state.store.update_mounted(&id, false).map_err(map_err)?
    };
    #[cfg(desktop)]
    tray::notify_vaults_changed(&app);
    Ok(record)
}

#[tauri::command]
fn refresh_vault_mount_state(
    id: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<VaultRecord, String> {
    let app = state.lock().map_err(map_err)?;
    let vault = app.store.get(&id).map_err(map_err)?;
    let mounted = is_mounted(&vault.mount_point).unwrap_or(false);
    app.store.update_mounted(&id, mounted).map_err(map_err)
}

#[tauri::command]
fn change_vault_password(
    id: String,
    old_password: String,
    new_password: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    let app = state.lock().map_err(map_err)?;
    let vault = app.store.get(&id).map_err(map_err)?;
    let storage = PathBuf::from(&vault.storage_path);
    change_password(&storage, &old_password, &new_password).map_err(map_err)
}

#[tauri::command]
fn open_in_explorer(path: String, kind: Option<String>) -> Result<(), String> {
    if kind.as_deref() == Some("mount") && !is_mount_accessible(&path) {
        return Err(format!(
            "挂载点 {} 当前不可访问，请先重新挂载或更换盘符",
            normalize_mount_point(&path)
        ));
    }

    let resolved = if kind.as_deref() == Some("mount") {
        crate::path_util::mount_point_for_browse(&path)
    } else {
        PathBuf::from(&path)
    };
    let path_str = resolved.display().to_string();

    #[cfg(windows)]
    let result = std::process::Command::new("explorer")
        .arg(&path_str)
        .spawn()
        .map(|_| ())
        .map_err(map_err);
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open")
        .arg(&path_str)
        .spawn()
        .map(|_| ())
        .map_err(map_err);
    #[cfg(not(any(windows, target_os = "macos")))]
    let result = std::process::Command::new("xdg-open")
        .arg(&path_str)
        .spawn()
        .map(|_| ())
        .map_err(map_err);
    result
}

fn attach_close_to_tray(app: &AppHandle) {
    let app_handle = app.clone();
    if let Some(window) = app.get_webview_window("main") {
        window.on_window_event(move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let tray_mode = app_handle
                    .state::<Mutex<AppState>>()
                    .lock()
                    .map(|s| s.prefs.get().map(|p| p.tray_mode).unwrap_or(true))
                    .unwrap_or(true);
                if tray_mode {
                    api.prevent_close();
                    if let Some(w) = app_handle.get_webview_window("main") {
                        let _ = w.hide();
                    }
                }
            }
        });
    }
}

fn prevent_default_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    use tauri_plugin_prevent_default::PlatformOptions;
    tauri_plugin_prevent_default::Builder::new()
        .platform(
            PlatformOptions::new()
                .browser_accelerator_keys(false)
                .default_context_menus(false),
        )
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let mut builder = tauri::Builder::default()
        .plugin(prevent_default_plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Mutex::new(AppState {
            store: VaultStore::new(),
            prefs: PreferencesStore::new(),
        }));

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_autostart::Builder::new().build())
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                tray::show_main_window(app);
            }));
    }

    builder
        .setup(|app| {
            tty_log::ensure_tty();
            tty_log::log("应用启动");
            ensure_integration_from_environment(app.handle());
            if let Ok(app_state) = app.state::<Mutex<AppState>>().lock() {
                let _ = app_state.store.sync_mount_states();
            }

            #[cfg(desktop)]
            {
                app.manage(tray::TrayState(Mutex::new(None)));
                tray::setup_tray(app.handle()).expect("托盘初始化失败");
                attach_close_to_tray(app.handle());
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_status,
            get_setup_status,
            install_bundled_winfsp,
            install_bundled_securefs,
            run_setup_auto_integrate,
            complete_setup,
            get_preferences,
            set_preferences,
            show_main_window,
            list_vaults,
            register_vault,
            remove_vault,
            create_securefs_vault,
            mount_securefs_vault,
            unmount_securefs_vault,
            refresh_vault_mount_state,
            change_vault_password,
            open_in_explorer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
