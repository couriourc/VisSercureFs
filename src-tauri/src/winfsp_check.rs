#[cfg(all(windows, feature = "winfsp-integration"))]
pub fn platform_status() -> Result<String, String> {
    match winfsp_wrs::init() {
        Ok(()) => Ok("WinFSP 运行时已就绪（winfsp_wrs::init）".into()),
        Err(e) => Err(format!(
            "WinFSP 初始化失败: {e}。请安装: winget install WinFsp.WinFsp"
        )),
    }
}

#[cfg(all(windows, not(feature = "winfsp-integration")))]
pub fn platform_status() -> Result<String, String> {
    use std::path::Path;

    let dll_candidates = [
        r"C:\Program Files (x86)\WinFsp\bin\winfsp-x64.dll",
        r"C:\Program Files\WinFsp\bin\winfsp-x64.dll",
    ];

    if let Some(path) = dll_candidates.iter().find(|p| Path::new(p).exists()) {
        Ok(format!(
            "WinFSP DLL 已找到: {path}（构建时加 --features winfsp-integration 可链接 winfsp_wrs）"
        ))
    } else {
        Err("未检测到 WinFSP。请安装: winget install WinFsp.WinFsp — securefs 挂载必需。".into())
    }
}

#[cfg(not(windows))]
pub fn platform_status() -> Result<String, String> {
    Ok("非 Windows：请安装 FUSE（Linux: libfuse-dev，macOS: MacFUSE）".into())
}
