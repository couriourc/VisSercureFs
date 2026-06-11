use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("存储读写失败: {0}")]
    Io(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultRecord {
    pub id: String,
    pub name: String,
    pub storage_path: String,
    pub mount_point: String,
    pub format: String,
    pub mounted: bool,
    pub created_at: String,
}

#[derive(Debug, Default)]
pub struct VaultStore {
    records: Mutex<Vec<VaultRecord>>,
    path: Mutex<Option<PathBuf>>,
}

impl VaultStore {
    pub fn new() -> Self {
        Self::default()
    }

    fn config_path() -> PathBuf {
        dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("vis-securefs")
            .join("vaults.json")
    }

    fn ensure_loaded(&self) -> Result<(), StoreError> {
        let mut path_guard = self
            .path
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        if path_guard.is_some() {
            return Ok(());
        }
        let path = Self::config_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| StoreError::Io(e.to_string()))?;
        }
        let records = if path.exists() {
            let data = fs::read_to_string(&path).map_err(|e| StoreError::Io(e.to_string()))?;
            serde_json::from_str(&data).unwrap_or_default()
        } else {
            Vec::new()
        };
        *path_guard = Some(path);
        let mut rec = self
            .records
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        *rec = records;
        Ok(())
    }

    fn persist(&self) -> Result<(), StoreError> {
        let path = self
            .path
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?
            .clone()
            .ok_or_else(|| StoreError::Io("未初始化".into()))?;
        let records = self
            .records
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        let json =
            serde_json::to_string_pretty(&*records).map_err(|e| StoreError::Io(e.to_string()))?;
        fs::write(path, json).map_err(|e| StoreError::Io(e.to_string()))
    }

    fn normalize_record(mut record: VaultRecord) -> VaultRecord {
        record.mount_point = crate::path_util::normalize_mount_point(&record.mount_point);
        record
    }

    pub fn sync_mount_states(&self) -> Result<(), StoreError> {
        self.ensure_loaded()?;
        let mut changed = false;
        {
            let mut records = self
                .records
                .lock()
                .map_err(|e| StoreError::Io(e.to_string()))?;
            for record in records.iter_mut() {
                // 列表同步以系统盘符/路径是否存在为准
                let actual =
                    crate::fs_browser::mount_point_present(&record.mount_point);
                if record.mounted != actual {
                    record.mounted = actual;
                    changed = true;
                }
            }
        }
        if changed {
            self.persist()?;
        }
        Ok(())
    }

    pub fn list(&self) -> Result<Vec<VaultRecord>, StoreError> {
        self.sync_mount_states()?;
        let records = self
            .records
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        Ok(records
            .iter()
            .cloned()
            .map(Self::normalize_record)
            .collect())
    }

    pub fn add(
        &self,
        name: String,
        storage_path: String,
        mount_point: String,
        format: String,
    ) -> Result<VaultRecord, StoreError> {
        self.ensure_loaded()?;
        let record = VaultRecord {
            id: Uuid::new_v4().to_string(),
            name,
            storage_path,
            mount_point,
            format,
            mounted: false,
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M").to_string(),
        };
        {
            let mut records = self
                .records
                .lock()
                .map_err(|e| StoreError::Io(e.to_string()))?;
            records.push(record.clone());
        }
        self.persist()?;
        Ok(record)
    }

    pub fn update_mounted(&self, id: &str, mounted: bool) -> Result<VaultRecord, StoreError> {
        self.ensure_loaded()?;
        let mut records = self
            .records
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        let item = records
            .iter_mut()
            .find(|r| r.id == id)
            .ok_or_else(|| StoreError::Io("卷不存在".into()))?;
        item.mounted = mounted;
        let out = item.clone();
        drop(records);
        self.persist()?;
        Ok(out)
    }

    pub fn remove(&self, id: &str) -> Result<(), StoreError> {
        self.ensure_loaded()?;
        {
            let mut records = self
                .records
                .lock()
                .map_err(|e| StoreError::Io(e.to_string()))?;
            records.retain(|r| r.id != id);
        }
        self.persist()
    }

    pub fn get(&self, id: &str) -> Result<VaultRecord, StoreError> {
        self.ensure_loaded()?;
        let records = self
            .records
            .lock()
            .map_err(|e| StoreError::Io(e.to_string()))?;
        records
            .iter()
            .find(|r| r.id == id)
            .cloned()
            .map(Self::normalize_record)
            .ok_or_else(|| StoreError::Io("卷不存在".into()))
    }
}
