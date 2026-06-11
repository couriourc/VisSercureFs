use std::path::PathBuf;

/// securefs 在 Windows 上要求盘符形式为 `V:`（无尾部反斜杠）
pub fn normalize_mount_point(mount: &str) -> String {
    let s = mount.trim().trim_end_matches(['\\', '/']);
    #[cfg(windows)]
    {
        if s.len() == 1 {
            if let Some(c) = s.chars().next() {
                if c.is_ascii_alphabetic() {
                    return format!("{}:", c.to_ascii_uppercase());
                }
            }
        }
        if s.len() == 2 {
            let mut chars = s.chars();
            let letter = chars.next().unwrap();
            let colon = chars.next().unwrap();
            if colon == ':' && letter.is_ascii_alphabetic() {
                return format!("{}:", letter.to_ascii_uppercase());
            }
        }
    }
    s.to_string()
}

/// 浏览/列目录时使用 `V:\`，避免 `V:` 触发 ERROR_UNRECOGNIZED_VOLUME (1005)
pub fn mount_point_for_browse(mount: &str) -> PathBuf {
    let normalized = normalize_mount_point(mount);
    #[cfg(windows)]
    {
        if normalized.len() == 2 {
            let bytes = normalized.as_bytes();
            if bytes[1] == b':' && bytes[0].is_ascii_alphabetic() {
                return PathBuf::from(format!("{normalized}\\"));
            }
        }
    }
    PathBuf::from(&normalized)
}

/// 解析 Windows 盘符挂载点，如 `V:` → `Some('V')`
pub fn parse_drive_letter(mount: &str) -> Option<char> {
    let normalized = normalize_mount_point(mount);
    let bytes = normalized.as_bytes();
    if bytes.len() == 2 && bytes[1] == b':' && bytes[0].is_ascii_alphabetic() {
        return Some(bytes[0].to_ascii_uppercase() as char);
    }
    None
}
