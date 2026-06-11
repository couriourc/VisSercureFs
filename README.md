# Vis SecureFS

基于 [Tauri 2](https://tauri.app) + React + [shadcn/ui](https://ui.shadcn.com) 的 [securefs](https://github.com/netheril96/securefs) 图形界面。在 Windows 上通过 WinFSP 驱动挂载加密卷，由 securefs 完成透明加解密。

## 功能

- **加密卷管理**：新建（lite / full）、导入、删除配置
- **挂载 / 卸载**：调用 `securefs mount` / `securefs unmount`，挂载状态以系统盘符是否存在为准
- **两种界面**
  - **浮窗模式**（默认）：300×380 无边框置顶小窗，内嵌新建 / 导入 / 设置
  - **完整模式**：侧边栏 + 卷详情，适合多卷管理
- **系统托盘**：关闭窗口可隐藏到托盘；托盘菜单支持挂载 / 卸载、添加 / 导入卷
- **开机自启**、**明 / 暗 / 跟随系统**主题
- **单实例**：重复启动时聚焦已有窗口
- 在资源管理器中打开明文盘符或密文存储目录

## 内置依赖（打包资源）

开发时将以下文件放在 `src-tauri/resources/`，构建时会打入 NSIS 安装包：

| 源码路径 | 安装后路径 |
|----------|------------|
| `src-tauri/resources/winfsp-2.1.25156.msi` | `{安装目录}\winfsp-2.1.25156.msi` |
| `src-tauri/resources/securefs-windows-amd64-release/securefs.exe` | `{安装目录}\securefs.exe` |

首次启动若 WinFSP 未就绪，会进入 **环境配置向导**（应用内可一键安装 WinFSP；securefs 随安装包释放到安装目录）。

### 手动安装（可选）

1. [WinFsp](https://winfsp.dev/)：`winget install WinFsp.WinFsp`
2. [securefs](https://github.com/netheril96/securefs)：`winget install -e netheril96.securefs`

可选环境变量：

| 变量 | 说明 |
|------|------|
| `SECUREFS_PATH` | 指定 `securefs.exe` 路径 |
| `VIS_SECUREFS_LOG=1` | Release 版从终端启动时输出调试日志到 stderr |

## 开发环境

- Node.js 20+
- Rust stable
- Windows SDK / WebView2（Tauri 构建所需）

## 开发

```bash
npm install
npm run tauri dev
```

`tauri dev` 下会自动向终端输出 securefs 与应用日志（含挂载过程 tail）。Release 版需设置 `VIS_SECUREFS_LOG=1` 并从 CMD / PowerShell 启动。

若已安装 WinFsp 并需链接 [winfsp_wrs](https://github.com/Scille/winfsp_wrs)：

```bash
cd src-tauri && cargo build --features winfsp-integration
```

## 应用图标

源文件为项目根目录 `logo.png`：

```bash
npm run icons
```

输出：`src-tauri/icons/`（含 `icon.ico`、`icon.icns`、各尺寸 PNG 等）。

## 构建与分发

```bash
npm run package:installer
```

输出：`exe/Vis-SecureFS-Setup.exe`（NSIS 安装向导）。

**用户安装流程：**

1. 双击 `Vis-SecureFS-Setup.exe`
2. 安装程序释放 `securefs.exe` 与 WinFSP MSI，并尝试静默安装 WinFSP（建议选「为所有用户安装」）
3. 安装完成后自动启动；若环境未就绪，应用内向导可补全

## 数据与配置

| 路径 | 内容 |
|------|------|
| `%APPDATA%\vis-securefs\vaults.json` | 加密卷列表与挂载状态 |
| `%APPDATA%\vis-securefs\preferences.json` | 主题、托盘模式、界面模式 |
| `%APPDATA%\vis-securefs\integration.json` | 首次引导 / 集成状态 |

## 架构说明

| 层级 | 职责 |
|------|------|
| React + shadcn | 浮窗 / 完整 UI、内嵌面板、设置与引导 |
| Tauri 命令 | 调用 securefs CLI、卷存储、托盘、偏好、打开资源管理器 |
| securefs | 在存储目录与挂载点之间透明加解密 |
| WinFSP | 文件系统驱动；挂载点通常为盘符（如 `V:`） |

挂载后：

- **打开明文盘符** → 资源管理器中可见解密后的文件
- **打开存储目录** → 仅见 `.config.pb` 及加密后的文件名 / 内容

## 参考

- [securefs 用法](https://github.com/netheril96/securefs/blob/master/docs/usage.md)
- [WinFSP](https://winfsp.dev/)
- [winfsp_wrs](https://github.com/Scille/winfsp_wrs)
