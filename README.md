# Vis SecureFS

基于 [Tauri](https://tauri.app) + React + [shadcn/ui](https://ui.shadcn.com) 的 [securefs](https://github.com/netheril96/securefs) 图形界面。在 Windows 上通过 [winfsp_wrs](https://github.com/Scille/winfsp_wrs) 校验 WinFSP 运行时，并由 securefs 完成透明加解密挂载。

## 功能

- 创建 securefs 加密卷（lite / full）
- 挂载 / 卸载卷（调用 `securefs mount` / `securefs unmount`）
- 查看加密卷信息；通过按钮在系统资源管理器中打开明文盘符或密文存储目录

## 内置安装包（首次引导）

将以下文件放在 `src-tauri/resources/`（已包含在应用安装包内）：

| 文件 | 安装后路径 |
|------|------|
| `src-tauri/resources/winfsp-2.1.25156.msi` | `{安装目录}\winfsp-2.1.25156.msi` |
| `src-tauri/resources/securefs-windows-amd64-release/securefs.exe` | `{安装目录}\securefs.exe` |

首次启动若 WinFSP 未就绪会进入 **安装引导**（仅需安装 WinFSP，securefs 已在安装目录）。

### 手动安装（可选）

若不使用引导，也可自行安装：

1. [WinFsp](https://winfsp.dev/)：`winget install WinFsp.WinFsp`
2. [securefs](https://github.com/netheril96/securefs)：`winget install -e netheril96.securefs`

可选环境变量：`SECUREFS_PATH` 指向 `securefs.exe`。

### 开发环境

- Node.js 20+
- Rust stable
- 构建 Tauri 所需的 Windows SDK / WebView2

## 开发

```bash
npm install
npm run tauri dev
```

若已安装 WinFsp 并需链接 [winfsp_wrs](https://github.com/Scille/winfsp_wrs)：

```bash
cd src-tauri && cargo build --features winfsp-integration
```

## 应用图标

源文件为项目根目录 `logo.png`。生成各平台图标：

```bash
npm run icons
```

输出目录：`src-tauri/icons/`（含 `icon.ico`、`icon.icns`、各尺寸 PNG 等）。

## 构建与分发（exe 目录）

```bash
# 生成 NSIS 安装程序并复制到 exe/
npm run package:installer
```

输出：`exe/Vis-SecureFS-Setup.exe`（标准 Windows 安装向导，非 bat）。

**用户流程：**

1. 双击 `Vis-SecureFS-Setup.exe`（NSIS 安装向导）
2. 安装过程中自动从内置资源安装 **WinFSP** 与 **securefs**（建议选「为所有用户安装」）
3. 安装完成后自动启动；若环境未就绪，应用内向导可一键补全

`src-tauri/resources/winfsp-2.1.25156.msi` 与 `src-tauri/resources/securefs-windows-amd64-release/securefs.exe` 作为静态资源打入安装包。

## 架构说明

| 层级 | 职责 |
|------|------|
| React + shadcn | 卷列表、挂载对话框、双栏文件浏览器 |
| Tauri 命令 | 调用 securefs CLI、读写 `vaults.json`、目录列表 |
| securefs | 在存储目录与挂载点之间透明加解密 |
| winfsp_wrs | `init()` 检测 WinFSP；securefs 实际挂载仍由 WinFSP 驱动 |

挂载后：

- **应用内「明文视图」** → 访问 `mount_point`（如 `V:`），文件为解密后的内容
- **「密文视图」或资源管理器打开存储目录** → 仅看到 `.config.pb` 及加密后的文件名/内容

## 参考

- [securefs 文档](https://github.com/netheril96/securefs/blob/master/docs/usage.md)
- [winfsp_wrs](https://github.com/Scille/winfsp_wrs)
