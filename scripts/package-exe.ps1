# Build NSIS installer and copy to exe/ for distribution
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ExeDir = Join-Path $Root "exe"
$SrcTauri = Join-Path $Root "src-tauri"

Write-Host "Building Vis SecureFS NSIS installer..." -ForegroundColor Cyan

Push-Location $Root
npm run tauri build
$buildExit = $LASTEXITCODE
Pop-Location

$NsisDir = Join-Path $SrcTauri "target\release\bundle\nsis"
if (-not (Test-Path $NsisDir)) {
    if ($buildExit -ne 0) {
        throw "tauri build failed and no NSIS output at $NsisDir"
    }
    throw "NSIS bundle not found: $NsisDir"
}

$Setup = Get-ChildItem $NsisDir -Filter "*-setup.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $Setup) {
    throw "No *-setup.exe in $NsisDir"
}

New-Item -ItemType Directory -Force -Path $ExeDir | Out-Null

# Clean legacy bat/portable layout
@("app", "bundled", "tools", "install.ps1", "securefs.exe", "logo.png") | ForEach-Object {
    $p = Join-Path $ExeDir $_
    if (Test-Path $p) { Remove-Item $p -Recurse -Force -ErrorAction SilentlyContinue }
}
Get-ChildItem $ExeDir -Filter "*.bat" -ErrorAction SilentlyContinue | Remove-Item -Force

$DestName = "Vis-SecureFS-Setup.exe"
$Dest = Join-Path $ExeDir $DestName
Copy-Item -Force $Setup.FullName $Dest

$Readme = @"
Vis SecureFS 安装包
==================

请双击运行：Vis-SecureFS-Setup.exe

这是标准 Windows 安装向导（NSIS），已内置 winfsp MSI 与 securefs.exe，
安装过程中会自动配置运行环境并启动应用。

若自动安装未完成，首次启动时应用内「环境配置向导」可一键补全。
建议安装时选择「为所有用户安装」以便安装 WinFSP。

无需运行任何 .bat 脚本。

构建版本：$($Setup.Name)
"@
Set-Content -Path (Join-Path $ExeDir "README.txt") -Value $Readme -Encoding UTF8

Write-Host ""
Write-Host "Done: $Dest" -ForegroundColor Green
Write-Host ("  Size: {0:N1} MB" -f ($Setup.Length / 1MB))
