use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum PrefsError {
    #[error("偏好设置读写失败: {0}")]
    Io(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPreferences {
    /// light | dark | system
    pub theme: String,
    /// 关闭窗口时隐藏到托盘（托盘模式）
    pub tray_mode: bool,
    /// full | simple
    #[serde(default = "default_ui_mode_str")]
    pub ui_mode: String,
}

fn default_ui_mode_str() -> String {
    "simple".into()
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            theme: "system".into(),
            tray_mode: true,
            ui_mode: "simple".into(),
        }
    }
}

#[derive(Debug, Default)]
pub struct PreferencesStore {
    prefs: Mutex<AppPreferences>,
    loaded: Mutex<bool>,
}

impl PreferencesStore {
    pub fn new() -> Self {
        Self::default()
    }

    fn config_path() -> PathBuf {
        crate::setup::config_dir().join("preferences.json")
    }

    fn ensure_loaded(&self) -> Result<(), PrefsError> {
        let mut loaded = self.loaded.lock().map_err(|e| PrefsError::Io(e.to_string()))?;
        if *loaded {
            return Ok(());
        }
        let path = Self::config_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| PrefsError::Io(e.to_string()))?;
        }
        let prefs = if path.exists() {
            let data = fs::read_to_string(&path).map_err(|e| PrefsError::Io(e.to_string()))?;
            serde_json::from_str(&data).unwrap_or_default()
        } else {
            AppPreferences::default()
        };
        *self.prefs.lock().map_err(|e| PrefsError::Io(e.to_string()))? = prefs;
        *loaded = true;
        Ok(())
    }

    fn persist(&self) -> Result<(), PrefsError> {
        let path = Self::config_path();
        let prefs = self.prefs.lock().map_err(|e| PrefsError::Io(e.to_string()))?;
        let json = serde_json::to_string_pretty(&*prefs).map_err(|e| PrefsError::Io(e.to_string()))?;
        fs::write(path, json).map_err(|e| PrefsError::Io(e.to_string()))
    }

    pub fn get(&self) -> Result<AppPreferences, PrefsError> {
        self.ensure_loaded()?;
        let prefs = self.prefs.lock().map_err(|e| PrefsError::Io(e.to_string()))?;
        Ok(prefs.clone())
    }

    pub fn update(&self, patch: AppPreferencesPatch) -> Result<AppPreferences, PrefsError> {
        self.ensure_loaded()?;
        {
            let mut prefs = self.prefs.lock().map_err(|e| PrefsError::Io(e.to_string()))?;
            if let Some(theme) = patch.theme {
                prefs.theme = normalize_theme(&theme);
            }
            if let Some(tray_mode) = patch.tray_mode {
                prefs.tray_mode = tray_mode;
            }
            if let Some(ui_mode) = patch.ui_mode {
                prefs.ui_mode = normalize_ui_mode(&ui_mode);
            }
        }
        self.persist()?;
        self.get()
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPreferencesPatch {
    pub theme: Option<String>,
    pub tray_mode: Option<bool>,
    pub ui_mode: Option<String>,
}

fn normalize_theme(theme: &str) -> String {
    match theme {
        "light" | "dark" | "system" => theme.to_string(),
        _ => "system".to_string(),
    }
}

fn normalize_ui_mode(mode: &str) -> String {
    match mode {
        "full" | "simple" => mode.to_string(),
        _ => "simple".to_string(),
    }
}
