//! Shell totals across all volumes. Windows owns the confirmation dialog.
#[tauri::command]
pub async fn bin_status() -> Result<(i64, i64), String> {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::{SHQUERYRBINFO, SHQueryRecycleBinW};
        let mut info = SHQUERYRBINFO {
            cbSize: size_of::<SHQUERYRBINFO>() as u32,
            ..Default::default()
        };
        // SAFETY: null selects all drives, info remains valid throughout.
        unsafe { SHQueryRecycleBinW(None, &mut info) }.map_err(|e| e.to_string())?;
        Ok((info.i64NumItems, info.i64Size))
    }
    #[cfg(not(windows))]
    Err("Windows only".into())
}

#[tauri::command]
pub async fn bin_open() -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("explorer.exe")
            .arg("shell:RecycleBinFolder")
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    Err("Windows only".into())
}

#[tauri::command]
pub async fn bin_empty() -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::SHEmptyRecycleBinW;
        // SAFETY: no borrowed handles or paths. Zero flags retain confirmation.
        unsafe { SHEmptyRecycleBinW(None, None, 0) }.map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    Err("Windows only".into())
}
