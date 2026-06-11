use std::fs;
use std::io::{IsTerminal, Write};
use std::path::Path;

/// debug 构建或设置 VIS_SECUREFS_LOG=1 时向 stderr（TTY）输出日志
pub fn enabled() -> bool {
    cfg!(debug_assertions) || std::env::var("VIS_SECUREFS_LOG").is_ok()
}

/// 从终端启动 release 版时附加父进程控制台，使 stderr 可见
pub fn ensure_tty() {
    if !enabled() {
        return;
    }

    #[cfg(windows)]
    {
        if !std::io::stderr().is_terminal() {
            unsafe {
                use windows::Win32::System::Console::{AttachConsole, ATTACH_PARENT_PROCESS};
                let _ = AttachConsole(ATTACH_PARENT_PROCESS);
            }
        }
    }

    let _ = std::io::stderr().flush();
}

pub fn log(msg: impl AsRef<str>) {
    if !enabled() {
        return;
    }
    eprintln!("[vis-securefs] {}", msg.as_ref());
}

/// 将 securefs --log 文件的新增内容增量写入 stderr
pub fn tail_file_to_tty(path: &Path, offset: &mut u64) {
    if !enabled() {
        return;
    }
    let Ok(data) = fs::read(path) else {
        return;
    };
    let start = *offset as usize;
    if data.len() <= start {
        return;
    }
    eprint!("{}", String::from_utf8_lossy(&data[start..]));
    let _ = std::io::stderr().flush();
    *offset = data.len() as u64;
}

/// 日志参数中隐藏密码
pub fn redact_securefs_args(args: &[&str]) -> String {
    let mut parts = Vec::with_capacity(args.len());
    let mut hide_next = false;
    for arg in args {
        if hide_next {
            parts.push("***".into());
            hide_next = false;
            continue;
        }
        if matches!(*arg, "--pass" | "--oldpass" | "--newpass") {
            parts.push(arg.to_string());
            hide_next = true;
        } else {
            parts.push(arg.to_string());
        }
    }
    parts.join(" ")
}
