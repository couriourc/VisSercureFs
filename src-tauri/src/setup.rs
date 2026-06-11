use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::AppHandle;

const WINFSP_MSI: &str = "winfsp-2.1.25156.msi";
const SECUREFS_EXE: &str = "securefs.exe";
const RESOURCES_DIR: &str = "resources";
const SECUREFS_BUNDLE_DIR: &str = "securefs-windows-amd64-release";

fn manifest_resources_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(RESOURCES_DIR)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntegrationConfig {
    pub setup_complete: bool,
    pub securefs_path: Option<String>,
    pub securefs_installed_at: Option<String>,
    pub winfsp_installed_at: Option<String>,
}

impl Default for IntegrationConfig {
    fn default() -> Self {
        Self {
            setup_complete: false,
            securefs_path: None,
            securefs_installed_at: None,
            winfsp_installed_at: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupStatus {
    pub setup_complete: bool,
    pub winfsp_installed: bool,
    pub securefs_installed: bool,
    pub securefs_path: Option<String>,
    pub winfsp_detail: String,
    pub securefs_detail: String,
    pub bundled_winfsp_available: bool,
    pub bundled_securefs_available: bool,
    pub bundled_winfsp_path: Option<String>,
    pub bundled_securefs_path: Option<String>,
    pub tools_dir: String,
}

pub fn config_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("vis-securefs")
}

fn integration_path() -> PathBuf {
    config_dir().join("integration.json")
}

pub fn load_integration() -> IntegrationConfig {
    let path = integration_path();
    if !path.exists() {
        return IntegrationConfig::default();
    }
    let data = fs::read_to_string(&path).unwrap_or_default();
    serde_json::from_str(&data).unwrap_or_default()
}

pub fn save_integration(config: &IntegrationConfig) -> Result<(), String> {
    fs::create_dir_all(config_dir()).map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    fs::write(integration_path(), json).map_err(|e| e.to_string())
}

pub fn is_winfsp_installed() -> bool {
    crate::winfsp_check::platform_status().is_ok()
}

/// 应用安装目录（vis-securefs.exe 所在目录）
pub fn install_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
}

fn dev_securefs_exe() -> Option<PathBuf> {
    let p = manifest_resources_dir()
        .join(SECUREFS_BUNDLE_DIR)
        .join(SECUREFS_EXE);
    if p.exists() {
        Some(p)
    } else {
        None
    }
}

fn dev_winfsp_msi() -> Option<PathBuf> {
    let p = manifest_resources_dir().join(WINFSP_MSI);
    if p.exists() {
        Some(p)
    } else {
        None
    }
}

/// 安装目录内固定路径：{安装目录}/securefs.exe
pub fn securefs_install_path() -> PathBuf {
    install_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(SECUREFS_EXE)
}

/// 安装目录内固定路径：{安装目录}/winfsp-2.1.25156.msi
pub fn winfsp_msi_install_path() -> PathBuf {
    install_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(WINFSP_MSI)
}

fn bundled_securefs_sources() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(dir) = install_dir() {
        out.push(
            dir.join("_up_")
                .join(RESOURCES_DIR)
                .join(SECUREFS_BUNDLE_DIR)
                .join(SECUREFS_EXE),
        );
        // 旧版安装包路径（兼容）
        out.push(
            dir.join("_up_")
                .join(SECUREFS_BUNDLE_DIR)
                .join(SECUREFS_EXE),
        );
        out.push(dir.join("_up_").join(SECUREFS_EXE));
    }
    if let Some(p) = dev_securefs_exe() {
        out.push(p);
    }
    out
}

/// 将 securefs 放到安装目录根下的 securefs.exe（与 NSIS 安装脚本一致）
pub fn ensure_securefs_at_install_root() -> Option<PathBuf> {
    let target = securefs_install_path();
    if target.exists() {
        return Some(target);
    }

    let Some(dir) = install_dir() else {
        return dev_securefs_exe();
    };

    for src in bundled_securefs_sources() {
        if src.exists() {
            if fs::copy(&src, &target).is_ok() && target.exists() {
                return Some(target);
            }
        }
    }

    let _ = dir;
    dev_securefs_exe()
}

pub fn resolve_securefs_path() -> Option<PathBuf> {
    if let Some(p) = ensure_securefs_at_install_root() {
        return Some(p);
    }

    if let Ok(path) = std::env::var("SECUREFS_PATH") {
        let p = PathBuf::from(path);
        if p.exists() {
            return Some(p);
        }
    }

    None
}

pub fn ensure_winfsp_msi_at_install_root() -> Option<PathBuf> {
    let target = winfsp_msi_install_path();
    if target.exists() {
        return Some(target);
    }

    if let Some(dir) = install_dir() {
        for src in [
            dir.join("_up_").join(RESOURCES_DIR).join(WINFSP_MSI),
            dir.join("_up_").join(WINFSP_MSI),
        ] {
            if src.exists() {
                if fs::copy(&src, &target).is_ok() && target.exists() {
                    return Some(target);
                }
            }
        }
    }

    dev_winfsp_msi()
}

pub fn is_securefs_available() -> Option<PathBuf> {
    resolve_securefs_path()
}

pub fn ensure_integration_from_environment(_app: &AppHandle) {
    ensure_securefs_at_install_root();
    let _ = ensure_winfsp_msi_at_install_root();

    let winfsp_installed = is_winfsp_installed();
    let securefs_path = resolve_securefs_path();
    if !winfsp_installed || securefs_path.is_none() {
        return;
    }

    let mut cfg = load_integration();
    cfg.setup_complete = true;
    cfg.securefs_path = securefs_path.map(|p| p.display().to_string());
    let _ = save_integration(&cfg);
}

pub fn get_setup_status(_app: &AppHandle) -> SetupStatus {
    ensure_securefs_at_install_root();
    let winfsp_msi = ensure_winfsp_msi_at_install_root();

    let integration = load_integration();
    let winfsp_installed = is_winfsp_installed();
    let securefs_path = resolve_securefs_path();
    let securefs_installed = securefs_path.is_some();
    let winfsp_bundled = winfsp_msi.clone();
    let securefs_bundled = securefs_path.clone();

    let setup_complete = winfsp_installed && securefs_installed;

    if setup_complete && !integration.setup_complete {
        let mut cfg = integration;
        cfg.setup_complete = true;
        cfg.securefs_path = securefs_path.as_ref().map(|p| p.display().to_string());
        let _ = save_integration(&cfg);
    }

    let install_display = install_dir()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|| "?".into());

    SetupStatus {
        setup_complete,
        winfsp_installed,
        securefs_installed,
        securefs_path: securefs_path.as_ref().map(|p| p.display().to_string()),
        winfsp_detail: if winfsp_installed {
            crate::winfsp_check::platform_status().unwrap_or_default()
        } else if let Some(ref p) = winfsp_msi {
            format!("WinFSP 安装包: {}（可一键安装）", p.display())
        } else {
            format!(
                "未找到 WinFSP 安装包，期望: {}",
                winfsp_msi_install_path().display()
            )
        },
        securefs_detail: securefs_path
            .as_ref()
            .map(|p| format!("securefs: {}", p.display()))
            .unwrap_or_else(|| format!("securefs 未找到，期望: {install_display}\\securefs.exe")),
        bundled_winfsp_available: winfsp_bundled.is_some(),
        bundled_securefs_available: securefs_bundled.is_some(),
        bundled_winfsp_path: winfsp_bundled.map(|p| p.display().to_string()),
        bundled_securefs_path: securefs_bundled.map(|p| p.display().to_string()),
        tools_dir: install_display,
    }
}

pub fn install_securefs_from_bundle(_app: &AppHandle) -> Result<String, String> {
    let exe = resolve_securefs_path().ok_or_else(|| {
        format!(
            "未找到 securefs，期望: {}",
            securefs_install_path().display()
        )
    })?;

    let mut cfg = load_integration();
    cfg.securefs_path = Some(exe.display().to_string());
    if cfg.securefs_installed_at.is_none() {
        cfg.securefs_installed_at = Some(chrono::Local::now().to_rfc3339());
    }
    if is_winfsp_installed() {
        cfg.setup_complete = true;
    }
    save_integration(&cfg)?;

    Ok(exe.display().to_string())
}

pub fn install_winfsp_from_bundle(_app: &AppHandle) -> Result<String, String> {
    let msi_path = ensure_winfsp_msi_at_install_root().ok_or_else(|| {
        format!(
            "未找到 WinFSP 安装包，期望: {}",
            winfsp_msi_install_path().display()
        )
    })?;

    if !crate::setup::is_winfsp_installed() {
        crate::winfsp_install::install_msi(&msi_path)?;
    }

    if !is_winfsp_installed() {
        return Err("安装程序已运行，但未检测到 WinFSP。请重启应用后重试。".into());
    }

    let mut cfg = load_integration();
    cfg.winfsp_installed_at = Some(chrono::Local::now().to_rfc3339());
    if resolve_securefs_path().is_some() {
        cfg.setup_complete = true;
        cfg.securefs_path = resolve_securefs_path().map(|p| p.display().to_string());
    }
    save_integration(&cfg)?;

    Ok(format!("WinFSP 安装完成（{}）", msi_path.display()))
}

pub fn finalize_setup_with_app(app: &AppHandle) -> Result<SetupStatus, String> {
    if !is_winfsp_installed() {
        return Err("请先完成 WinFSP 安装".into());
    }
    let securefs = resolve_securefs_path().ok_or_else(|| {
        format!(
            "未找到 securefs，期望: {}",
            securefs_install_path().display()
        )
    })?;

    let mut cfg = load_integration();
    cfg.setup_complete = true;
    cfg.securefs_path = Some(securefs.display().to_string());
    save_integration(&cfg)?;

    Ok(get_setup_status(app))
}

pub fn run_auto_setup(app: &AppHandle) -> Result<SetupStatus, String> {
    ensure_securefs_at_install_root();
    let _ = ensure_winfsp_msi_at_install_root();

    let status = get_setup_status(app);

    if !status.winfsp_installed && status.bundled_winfsp_available {
        install_winfsp_from_bundle(app)?;
    }

    finalize_setup_with_app(app).or_else(|_| Ok(get_setup_status(app)))
}
