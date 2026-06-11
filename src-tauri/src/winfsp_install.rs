//! Windows 下通过 Rust 直接调用 msiexec 安装 MSI（无 bat / PowerShell）

#[cfg(windows)]
use std::path::Path;

#[cfg(windows)]
pub fn install_msi(msi_path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    if !msi_path.exists() {
        return Err(format!("MSI 不存在: {}", msi_path.display()));
    }

    if crate::setup::is_winfsp_installed() {
        return Ok(());
    }

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let msi = msi_path.to_string_lossy().to_string();

    // 已具备管理员权限时直接安装
    if is_process_elevated() {
        let status = Command::new("msiexec.exe")
            .args(["/i", &msi, "/passive", "/norestart"])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| e.to_string())?;

        if status.success() || crate::setup::is_winfsp_installed() {
            return Ok(());
        }
        return Err(format!("msiexec 退出码: {status}"));
    }

    // 非管理员：ShellExecuteEx runas 触发 UAC
    run_msi_elevated(&msi)?;

    if crate::setup::is_winfsp_installed() {
        Ok(())
    } else {
        Err(
            "WinFSP 安装可能已取消或未生效。请确认 UAC 提示并允许管理员安装，必要时重启应用。"
                .into(),
        )
    }
}

#[cfg(windows)]
fn is_process_elevated() -> bool {
    use windows::Win32::Security::{
        GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    unsafe {
        let mut token = Default::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let _guard = TokenGuard(token);

        let mut elevation = TOKEN_ELEVATION::default();
        let mut size = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut _),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut size,
        )
        .is_ok();
        ok && elevation.TokenIsElevated != 0
    }
}

#[cfg(windows)]
struct TokenGuard(windows::Win32::Foundation::HANDLE);

#[cfg(windows)]
impl Drop for TokenGuard {
    fn drop(&mut self) {
        unsafe {
            let _ = windows::Win32::Foundation::CloseHandle(self.0);
        }
    }
}

#[cfg(windows)]
fn run_msi_elevated(msi_arg: &str) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::WaitForSingleObject;
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW};
    use windows::Win32::UI::WindowsAndMessaging::SW_HIDE;

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    let params = format!("/i \"{msi_arg}\" /passive /norestart");
    let mut file = wide("msiexec.exe");
    let mut verb = wide("runas");
    let mut parameters = wide(&params);

    let mut info = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS,
        lpVerb: PCWSTR(verb.as_mut_ptr()),
        lpFile: PCWSTR(file.as_mut_ptr()),
        lpParameters: PCWSTR(parameters.as_mut_ptr()),
        nShow: SW_HIDE.0,
        ..Default::default()
    };

    unsafe {
        ShellExecuteExW(&mut info).map_err(|e| format!("ShellExecuteEx 失败: {e}"))?;

        if info.hProcess.is_invalid() || info.hProcess.0.is_null() {
            return Err("未能启动 WinFSP 安装程序（用户可能取消了 UAC）".into());
        }

        WaitForSingleObject(info.hProcess, u32::MAX);
        let _ = CloseHandle(info.hProcess);
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn install_msi(_msi_path: &std::path::Path) -> Result<(), String> {
    Err("WinFSP 仅支持 Windows".into())
}
