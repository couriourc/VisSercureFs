; 安装后统一路径：$INSTDIR\securefs.exe、$INSTDIR\winfsp-2.1.25156.msi

!macro VIS_COPY_SECUREFS
  IfFileExists "$INSTDIR\securefs.exe" securefs_done
    IfFileExists "$INSTDIR\_up_\resources\securefs-windows-amd64-release\securefs.exe" 0 +3
      CopyFiles /SILENT "$INSTDIR\_up_\resources\securefs-windows-amd64-release\securefs.exe" "$INSTDIR\securefs.exe"
      Goto securefs_done
    IfFileExists "$INSTDIR\_up_\securefs-windows-amd64-release\securefs.exe" 0 +3
      CopyFiles /SILENT "$INSTDIR\_up_\securefs-windows-amd64-release\securefs.exe" "$INSTDIR\securefs.exe"
      Goto securefs_done
    IfFileExists "$INSTDIR\_up_\securefs.exe" 0 securefs_done
      CopyFiles /SILENT "$INSTDIR\_up_\securefs.exe" "$INSTDIR\securefs.exe"
  securefs_done:
!macroend

!macro VIS_COPY_WINFSP_MSI
  IfFileExists "$INSTDIR\winfsp-2.1.25156.msi" winfsp_copy_done
    IfFileExists "$INSTDIR\_up_\resources\winfsp-2.1.25156.msi" 0 +3
      CopyFiles /SILENT "$INSTDIR\_up_\resources\winfsp-2.1.25156.msi" "$INSTDIR\winfsp-2.1.25156.msi"
      Goto winfsp_copy_done
    IfFileExists "$INSTDIR\_up_\winfsp-2.1.25156.msi" 0 winfsp_copy_done
      CopyFiles /SILENT "$INSTDIR\_up_\winfsp-2.1.25156.msi" "$INSTDIR\winfsp-2.1.25156.msi"
  winfsp_copy_done:
!macroend

!macro VIS_INSTALL_WINFSP
  IfFileExists "$PROGRAMFILES32\WinFsp\bin\winfsp-x64.dll" winfsp_done
  IfFileExists "$PROGRAMFILES64\WinFsp\bin\winfsp-x64.dll" winfsp_done
  IfFileExists "$INSTDIR\winfsp-2.1.25156.msi" 0 winfsp_done
    ExecWait '"$SYSDIR\msiexec.exe" /i "$INSTDIR\winfsp-2.1.25156.msi" /passive /norestart' $R1
  winfsp_done:
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro VIS_COPY_SECUREFS
  !insertmacro VIS_COPY_WINFSP_MSI
  !insertmacro VIS_INSTALL_WINFSP
  Exec '"$INSTDIR\vis-securefs.exe"'
!macroend
