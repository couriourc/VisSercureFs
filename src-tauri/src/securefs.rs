use crate::fs_browser::mount_point_present;
use crate::path_util::normalize_mount_point;
use crate::tty_log;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use thiserror::Error;

/// 保持 securefs 挂载子进程句柄，避免 Drop 时 TerminateProcess 卸载卷
static MOUNT_CHILDREN: Mutex<Vec<(String, Child)>> = Mutex::new(Vec::new());

fn retain_mount_child_for(mount_point: &str, child: Child) {
    let mount_point = normalize_mount_point(mount_point);
    if let Ok(mut children) = MOUNT_CHILDREN.lock() {
        children.retain_mut(|(_, c)| c.try_wait().ok().flatten().is_none());
        children.push((mount_point, child));
    } else {
        std::mem::forget(child);
    }
}

/// 结束并移除指定挂载点对应的保活子进程（卸载前必须调用，否则 unmount 可能永久阻塞）
fn release_mount_children_for(mount_point: &str) {
    let mount_point = normalize_mount_point(mount_point);
    if let Ok(mut children) = MOUNT_CHILDREN.lock() {
        for (mp, child) in children.iter_mut() {
            if mp.as_str() == mount_point {
                let _ = child.kill();
            }
        }
        children.retain_mut(|(mp, child)| {
            if mp.as_str() == mount_point {
                false
            } else {
                child.try_wait().ok().flatten().is_none()
            }
        });
    }
}

fn wait_unmounted(mount_point: &str, timeout: Duration) -> Result<(), SecurefsError> {
    let mount_point = normalize_mount_point(mount_point);
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if !mount_point_present(&mount_point) {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    if mount_point_present(&mount_point) {
        return Err(SecurefsError::Other(format!(
            "卸载超时：{mount_point} 仍存在于系统中"
        )));
    }
    Ok(())
}

/// 挂载点是否可用（以系统盘符/路径是否存在为准）
pub fn is_mount_accessible(mount_point: &str) -> bool {
    mount_point_present(mount_point)
}

#[derive(Debug, Error)]
pub enum SecurefsError {
    #[error("未找到 securefs，期望位于安装目录下的 securefs.exe")]
    NotFound,
    #[error("securefs 执行失败: {0}")]
    CommandFailed(String),
    #[error("{0}")]
    Other(String),
}

pub fn resolve_binary() -> Result<PathBuf, SecurefsError> {
    if let Ok(path) = std::env::var("SECUREFS_PATH") {
        let p = PathBuf::from(path);
        if p.exists() {
            return Ok(p);
        }
    }

    if let Some(p) = crate::setup::is_securefs_available() {
        return Ok(p);
    }

    let candidates = ["securefs.exe", "securefs"];
    for name in candidates {
        if let Ok(output) = Command::new("where").arg(name).output() {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                if let Some(line) = text.lines().next() {
                    return Ok(PathBuf::from(line.trim()));
                }
            }
        }
    }

    let program_files = std::env::var("ProgramFiles").unwrap_or_default();
    for sub in [
        r"securefs\securefs.exe",
        r"netheril96\securefs\securefs.exe",
    ] {
        let p = PathBuf::from(&program_files).join(sub);
        if p.exists() {
            return Ok(p);
        }
    }

    Err(SecurefsError::NotFound)
}

fn run_securefs(args: &[&str]) -> Result<String, SecurefsError> {
    let binary = resolve_binary()?;
    tty_log::log(format!(
        "exec: {} {}",
        binary.display(),
        tty_log::redact_securefs_args(args)
    ));
    let mut cmd = Command::new(&binary);
    cmd.args(args);
    if let Some(parent) = binary.parent() {
        cmd.current_dir(parent);
    }
    let output = cmd
        .output()
        .map_err(|e| SecurefsError::Other(e.to_string()))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if output.status.success() {
        if !stdout.trim().is_empty() {
            tty_log::log(format!("stdout: {}", stdout.trim()));
        }
        if !stderr.trim().is_empty() {
            tty_log::log(format!("stderr: {}", stderr.trim()));
        }
        Ok(if stdout.is_empty() { stderr } else { stdout })
    } else {
        let err = if stderr.is_empty() { stdout.clone() } else { stderr.clone() };
        tty_log::log(format!("失败 ({}): {}", output.status, err.trim()));
        Err(SecurefsError::CommandFailed(if stderr.is_empty() {
            stdout
        } else {
            stderr
        }))
    }
}

fn tail_log_file(path: &Path, max_bytes: usize) -> String {
    let Ok(data) = fs::read(path) else {
        return String::new();
    };
    if data.is_empty() {
        return String::new();
    }
    let start = data.len().saturating_sub(max_bytes);
    String::from_utf8_lossy(&data[start..]).trim().to_string()
}

fn build_mount_command(
    binary: &Path,
    storage_dir: &Path,
    mount_point: &str,
    password: &str,
) -> (Command, PathBuf) {
    let log_path =
        std::env::temp_dir().join(format!("vis-securefs-mount-{}.log", uuid::Uuid::new_v4()));

    let mut cmd = Command::new(binary);
    cmd.args([
        "mount",
        &storage_dir.to_string_lossy(),
        mount_point,
        "--pass",
        password,
        "--log",
        &log_path.to_string_lossy(),
    ]);
    cmd.stdin(Stdio::null());
    cmd.stdout(Stdio::null());
    cmd.stderr(Stdio::null());

    if let Some(parent) = binary.parent() {
        cmd.current_dir(parent);
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    (cmd, log_path)
}

/// 挂载子进程仍在运行时保留句柄，避免 Drop 时终止 securefs
fn retain_child_if_running(mount_point: &str, mut child: Child) {
    if child.try_wait().ok().flatten().is_none() {
        retain_mount_child_for(mount_point, child);
    }
}

/// securefs 报告挂载成功且对应盘符/路径已出现在系统中
fn finish_mount_success(
    mount_point: &str,
    child: Child,
    log_path: &Path,
    log_offset: &mut u64,
) -> Result<(), SecurefsError> {
    tty_log::tail_file_to_tty(log_path, log_offset);
    tty_log::log(format!("挂载成功: {mount_point}"));
    let _ = fs::remove_file(log_path);
    retain_child_if_running(mount_point, child);
    Ok(())
}

fn finish_mount_failure(log_path: &Path, log_offset: &mut u64) {
    tty_log::tail_file_to_tty(log_path, log_offset);
    let _ = fs::remove_file(log_path);
}

/// 非阻塞挂载：spawn 守护进程后轮询盘符/路径是否出现（不使用 --background，避免 Windows 服务竞态）
pub fn mount_vault(
    storage_dir: &Path,
    mount_point: &str,
    password: &str,
) -> Result<(), SecurefsError> {
    let mount_point = normalize_mount_point(mount_point);

    if !crate::setup::is_winfsp_installed() {
        return Err(SecurefsError::Other(
            "未检测到 WinFSP，无法挂载。请通过安装向导或 winget install WinFsp.WinFsp 安装。"
                .into(),
        ));
    }

    if mount_point_present(&mount_point) {
        tty_log::log(format!("挂载点 {mount_point} 已存在，跳过"));
        return Ok(());
    }

    let binary = resolve_binary()?;
    let (mut cmd, log_path) = build_mount_command(&binary, storage_dir, &mount_point, password);
    tty_log::log(format!(
        "开始挂载 {mount_point} ← {}，日志: {}",
        storage_dir.display(),
        log_path.display()
    ));
    let mut child = cmd
        .spawn()
        .map_err(|e| SecurefsError::Other(e.to_string()))?;

    let mut log_offset = 0u64;
    let deadline = Instant::now() + Duration::from_secs(120);

    while Instant::now() < deadline {
        tty_log::tail_file_to_tty(&log_path, &mut log_offset);

        if mount_point_present(&mount_point) {
            return finish_mount_success(&mount_point, child, &log_path, &mut log_offset);
        }

        if let Ok(Some(status)) = child.try_wait() {
            tty_log::tail_file_to_tty(&log_path, &mut log_offset);

            if mount_point_present(&mount_point) {
                return finish_mount_success(&mount_point, child, &log_path, &mut log_offset);
            }

            let log_tail = tail_log_file(&log_path, 8192);
            finish_mount_failure(&log_path, &mut log_offset);
            tty_log::log(format!("mount 子进程退出，码: {status}"));

            if log_tail.is_empty() {
                return Err(SecurefsError::CommandFailed(format!(
                    "securefs mount 失败，退出码: {status}"
                )));
            }
            return Err(SecurefsError::CommandFailed(log_tail));
        }

        std::thread::sleep(Duration::from_millis(300));
    }

    tty_log::tail_file_to_tty(&log_path, &mut log_offset);

    if mount_point_present(&mount_point) {
        return finish_mount_success(&mount_point, child, &log_path, &mut log_offset);
    }

    let _ = child.kill();
    let log_tail = tail_log_file(&log_path, 8192);
    finish_mount_failure(&log_path, &mut log_offset);
    tty_log::log(format!("挂载超时: {mount_point}"));

    Err(SecurefsError::Other(if log_tail.is_empty() {
        format!(
            "挂载超时：请确认盘符 {mount_point} 未被占用、WinFSP 已安装，且 securefs 可正常启动"
        )
    } else {
        format!("挂载超时。securefs 日志：\n{log_tail}")
    }))
}

pub fn version() -> Result<String, SecurefsError> {
    run_securefs(&["version"]).map(|s| s.trim().to_string())
}

pub fn create_vault(storage_dir: &Path, password: &str, format: &str) -> Result<(), SecurefsError> {
    let dir = storage_dir.to_string_lossy();
    let fmt = if format == "full" { "full" } else { "lite" };
    run_securefs(&["create", &dir, "--pass", password, "--format", fmt])?;
    Ok(())
}

pub fn unmount_vault(mount_point: &str) -> Result<(), SecurefsError> {
    let mount_point = normalize_mount_point(mount_point);

    if !mount_point_present(&mount_point) {
        release_mount_children_for(&mount_point);
        tty_log::log(format!("卸载跳过（{mount_point} 不存在）"));
        return Ok(());
    }

    tty_log::log(format!("开始卸载 {mount_point}"));

    // 先结束本应用保活的 mount 子进程，否则 securefs unmount 可能一直阻塞
    release_mount_children_for(&mount_point);

    if !mount_point_present(&mount_point) {
        tty_log::log(format!("卸载完成（结束子进程后 {mount_point} 已消失）"));
        return Ok(());
    }

    let binary = resolve_binary()?;
    tty_log::log(format!(
        "exec: {} unmount {mount_point}",
        binary.display()
    ));
    let mut cmd = Command::new(&binary);
    cmd.args(["unmount", &mount_point]);
    if let Some(parent) = binary.parent() {
        cmd.current_dir(parent);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| SecurefsError::Other(e.to_string()))?;

    let deadline = Instant::now() + Duration::from_secs(30);
    while Instant::now() < deadline {
        if !mount_point_present(&mount_point) {
            let _ = child.kill();
            tty_log::log(format!("卸载成功: {mount_point}"));
            return Ok(());
        }
        if let Ok(Some(status)) = child.try_wait() {
            if !mount_point_present(&mount_point) {
                tty_log::log(format!("卸载成功: {mount_point}"));
                return Ok(());
            }
            tty_log::log(format!("unmount 失败，退出码: {status}"));
            return Err(SecurefsError::CommandFailed(format!(
                "securefs unmount 失败，退出码: {status}"
            )));
        }
        std::thread::sleep(Duration::from_millis(200));
    }

    let _ = child.kill();
    tty_log::log(format!("卸载轮询超时，等待 {mount_point} 消失…"));
    wait_unmounted(&mount_point, Duration::from_secs(10)).inspect(|_| {
        tty_log::log(format!("卸载成功: {mount_point}"));
    })
}

pub fn is_mounted(mount_point: &str) -> Result<bool, SecurefsError> {
    Ok(mount_point_present(mount_point))
}

pub fn change_password(
    storage_dir: &Path,
    old_password: &str,
    new_password: &str,
) -> Result<(), SecurefsError> {
    let dir = storage_dir.to_string_lossy();
    run_securefs(&[
        "chpass",
        &dir,
        "--oldpass",
        old_password,
        "--newpass",
        new_password,
    ])?;
    Ok(())
}

pub fn is_vault_storage(path: &Path) -> bool {
    path.join(".config.pb").exists()
}
