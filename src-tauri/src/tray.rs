use crate::{AppState, map_err};
use serde::Serialize;
use std::sync::Mutex;
use crate::store::VaultRecord;
use tauri::{
    menu::{Menu, MenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

pub struct TrayState(pub Mutex<Option<TrayIcon>>);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayActionPayload {
    pub action: String,
    pub vault_id: Option<String>,
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn notify_vaults_changed(app: &AppHandle) {
    refresh_tray_menu(app).ok();
    let _ = app.emit("vaults-changed", ());
}

pub fn refresh_tray_menu(app: &AppHandle) -> Result<(), String> {
    let menu = build_tray_menu(app)?;
    let tray_state = app.state::<TrayState>();
    let tray_guard = tray_state.0.lock().map_err(map_err)?;
    if let Some(tray) = tray_guard.as_ref() {
        tray.set_menu(Some(menu)).map_err(map_err)?;
    }
    Ok(())
}

fn build_tray_menu(app: &AppHandle) -> Result<Menu<tauri::Wry>, String> {
    let vaults = list_vaults_for_tray(app)?;

    let show_i = MenuItem::with_id(app, "show", "显示浮窗", true, None::<&str>)
        .map_err(map_err)?;
    let add_i = MenuItem::with_id(app, "add_vault", "添加加密卷", true, None::<&str>)
        .map_err(map_err)?;
    let import_i =
        MenuItem::with_id(app, "import_vault", "导入加密卷", true, None::<&str>)
            .map_err(map_err)?;

    let mount_sub = build_mount_submenu(app, &vaults)?;

    let quit_i = MenuItem::with_id(app, "quit", "退出", true, None::<&str>).map_err(map_err)?;

    Menu::with_items(app, &[&show_i, &mount_sub, &add_i, &import_i, &quit_i])
        .map_err(map_err)
}

fn build_mount_submenu(
    app: &AppHandle,
    vaults: &[VaultRecord],
) -> Result<Submenu<tauri::Wry>, String> {
    let submenu = Submenu::with_id(app, "mount_menu", "挂载 / 卸载", true).map_err(map_err)?;

    if vaults.is_empty() {
        let none = MenuItem::with_id(app, "no_vaults", "暂无加密卷", false, None::<&str>)
            .map_err(map_err)?;
        submenu.append(&none).map_err(map_err)?;
        return Ok(submenu);
    }

    for vault in vaults {
        let (id, label) = if vault.mounted {
            (
                format!("unmount:{}", vault.id),
                format!("卸载 {} ({})", vault.name, vault.mount_point),
            )
        } else {
            (
                format!("mount:{}", vault.id),
                format!("挂载 {} ({})", vault.name, vault.mount_point),
            )
        };
        let item = MenuItem::with_id(app, id, label, true, None::<&str>).map_err(map_err)?;
        submenu.append(&item).map_err(map_err)?;
    }

    Ok(submenu)
}

fn list_vaults_for_tray(app: &AppHandle) -> Result<Vec<VaultRecord>, String> {
    let state = app.state::<Mutex<AppState>>();
    let app_state = state.lock().map_err(map_err)?;
    app_state.store.list().map_err(map_err)
}

fn emit_tray_action(app: &AppHandle, action: &str, vault_id: Option<String>) {
    let _ = app.emit(
        "tray-action",
        TrayActionPayload {
            action: action.into(),
            vault_id,
        },
    );
}

fn handle_menu_event(app: &AppHandle, id: &str) {
    match id {
        "show" => show_main_window(app),
        "add_vault" => {
            show_main_window(app);
            emit_tray_action(app, "create", None);
        }
        "import_vault" => {
            show_main_window(app);
            emit_tray_action(app, "import", None);
        }
        "quit" => app.exit(0),
        _ if id.starts_with("mount:") => {
            let vault_id = id.strip_prefix("mount:").unwrap_or(id).to_string();
            show_main_window(app);
            emit_tray_action(app, "mount", Some(vault_id));
        }
        _ if id.starts_with("unmount:") => {
            let vault_id = id.strip_prefix("unmount:").unwrap_or(id).to_string();
            tray_unmount_vault(app, vault_id);
        }
        _ => {}
    }
}

fn tray_unmount_vault(app: &AppHandle, vault_id: String) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = unmount_vault_internal(&app, &vault_id).await;
        if let Err(e) = result {
            app.dialog()
                .message(format!("卸载失败: {e}"))
                .kind(MessageDialogKind::Error)
                .blocking_show();
        } else {
            notify_vaults_changed(&app);
        }
    });
}

pub async fn unmount_vault_internal(app: &AppHandle, id: &str) -> Result<(), String> {
    let mount_point = {
        let state = app.state::<Mutex<AppState>>();
        let app_state = state.lock().map_err(map_err)?;
        app_state.store.get(id).map_err(map_err)?.mount_point.clone()
    };

    let unmount_result = tauri::async_runtime::spawn_blocking(move || {
        if crate::securefs::is_mounted(&mount_point).unwrap_or(false) {
            return crate::securefs::unmount_vault(&mount_point).map_err(|e| e.to_string());
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?;

    unmount_result?;

    let state = app.state::<Mutex<AppState>>();
    let app_state = state.lock().map_err(map_err)?;
    app_state.store.update_mounted(id, false).map_err(map_err)?;
    Ok(())
}

pub fn setup_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let menu = build_tray_menu(app)?;

    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or("缺少应用图标")?;

    let tray = TrayIconBuilder::new()
        .icon(icon)
        .menu(&menu)
        .tooltip("Vis SecureFS")
        .on_menu_event(|app, event| handle_menu_event(app, event.id.as_ref()))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    let tray_state = app.state::<TrayState>();
    *tray_state.0.lock().map_err(|e| e.to_string())? = Some(tray);

    Ok(())
}
