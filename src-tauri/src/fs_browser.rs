use crate::path_util::{mount_point_for_browse, normalize_mount_point, parse_drive_letter};

/// 检测挂载点是否已出现在系统中（Windows 盘符用 GetLogicalDrives，其它路径用 exists）
pub fn mount_point_present(mount_point: &str) -> bool {
    let normalized = normalize_mount_point(mount_point);

    #[cfg(windows)]
    if let Some(letter) = parse_drive_letter(&normalized) {
        return windows_drive_letter_present(letter);
    }

    mount_point_for_browse(&normalized).exists()
}

#[cfg(windows)]
fn windows_drive_letter_present(letter: char) -> bool {
    use windows::Win32::Storage::FileSystem::GetLogicalDrives;

    let idx = letter.to_ascii_uppercase() as u32;
    if !(b'A'..=b'Z').contains(&(idx as u8)) {
        return false;
    }
    let bit = 1u32 << (idx - b'A' as u32);
    unsafe { GetLogicalDrives() & bit != 0 }
}
