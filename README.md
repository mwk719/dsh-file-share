# 文件分享 · @mwk719/dsh-file-share

为 **DeepSeek Harness（DSH）桌面版** 的文件卡片增加一个 **「分享」**（英文界面 **Share**）菜单。选中本地文件后，可以把文件放入系统剪贴板，并安全地恢复微信、飞书或钉钉的主窗口；由你自己选择联系人、粘贴并手动发送。

- 不上传文件，不调用外部网络服务，不读取聊天内容。
- 不自动选择联系人、不自动输入、不自动发送消息。
- 仅支持 Windows 桌面版 DSH，版本 **0.1.9**，MIT License。

仓库地址：<https://github.com/mwk719/dsh-file-share>

## 使用说明

**目前支持：微信、飞书、钉钉。**

1. 在 DSH 的文件卡片上**右键**（或点「…」更多菜单），选择 **「分享」**（英文界面 **Share**）。
2. 在弹出的分享面板中选择要分享到的应用：**微信**、**飞书** 或 **钉钉**。插件会把该文件复制到 Windows 剪贴板，并置前或唤出所选应用的主窗口。
3. 在打开的应用里自己选择联系人或群，按 `Ctrl+V` 粘贴文件，然后手动点击发送。

只把本地文件复制到剪贴板，不上传、不读取聊天、不自动发送。若应用未能自动打开，请从系统托盘或任务栏手动打开后重试；此时文件已在剪贴板中，可直接粘贴。

## 安装

需要已安装并能正常使用 **DSH 桌面版**（Windows 10/11 x64）、Windows PowerShell 5.1，以及至少一个受支持的客户端（微信 / 飞书 / 钉钉）。插件本身没有需要联网安装的依赖，也不需要构建步骤。

### 方式一：npm 包（推荐）

本插件的 npm 包名是 **`@mwk719/dsh-file-share`**（public scoped 包，与 bundle 模块名 / client 模块加载器 id 一致）。

> 旧的无作用域包 `dsh-file-share` 已弃用，请改用 `@mwk719/dsh-file-share`；旧包仅保留供历史查看，不再更新。

在 DSH 打开 **设置 → 插件 → 添加插件**，输入包名：

```text
@mwk719/dsh-file-share
```

或者使用 `plugin_manager` 工具从 npm 注册表安装：

```text
plugin_manager install_bundle target=@mwk719/dsh-file-share
```

确认安装后等待 Host 重载；如页面仍显示旧的插件，请刷新 DSH 页面（F5 / Ctrl+R）。如果 npm 上尚未同步到当前版本，可先使用下方的 GitHub 方式安装最新 `main`。

### 方式二：GitHub 仓库（最新 `main`）

在 **设置 → 插件 → 添加插件** 中输入 Git 仓库地址：

```text
github:mwk719/dsh-file-share
```

或者使用 `plugin_manager` 工具：

```text
plugin_manager install_bundle target=github:mwk719/dsh-file-share
```

`github:` 是 pnpm/Git 安装简写，等价于从 `https://github.com/mwk719/dsh-file-share.git` 安装。也可以在 `target` 后追加 `#<commit>` 固定到某个提交。

安装完成后，用下面的健康探针确认载入的是正确版本：

```powershell
# 健康探针（端口以当前 DSH Desktop 实际监听为准）
Invoke-RestMethod http://127.0.0.1:<port>/api/dsh-file-share/health
# 期望：{ ok: true, revision: "0.1.9-trusted-publish", nativeRevision: "0.1.9-trusted-publish" }
```

在 DSH 的文件卡片上打开更多菜单（右键或「…」），应看到新增的 **「分享」** / **Share**；点击后出现包含微信、飞书、钉钉的分享面板。若没有出现，先刷新页面；确认 Host 已载入新插件。

### 本地开发安装（可选）

从已克隆的仓库目录安装（把占位路径换成你本机的实际路径）：

```text
plugin_manager install_bundle target=link:<本机仓库绝对路径>
```

## 更新与卸载

第三方插件不会自动覆盖更新。升级时先卸载旧包，再按上面的安装方式重新安装（npm scoped 包或 GitHub 最新 `main` 二选一）：

```text
plugin_manager remove_bundle target=@mwk719/dsh-file-share
# 从 npm 重装（推荐）
plugin_manager install_bundle target=@mwk719/dsh-file-share
# 或从 GitHub 最新 main 重装
plugin_manager install_bundle target=github:mwk719/dsh-file-share
```

也可以直接在 **设置 → 插件** 中移除本插件后重新添加 `@mwk719/dsh-file-share` 或 `github:mwk719/dsh-file-share`，然后刷新 DSH 页面。本插件不保存单独的配置或用户数据；重装不会改动剪贴板内容和你的聊天/联系人。

如果你之前安装的是已弃用的无作用域 `dsh-file-share`，请先移除旧 bundle，再切换到新 scoped 包：

```text
plugin_manager remove_bundle target=dsh-file-share
plugin_manager install_bundle target=@mwk719/dsh-file-share
```

卸载（不再使用时）：

```text
plugin_manager remove_bundle target=@mwk719/dsh-file-share
```

或在设置页的插件列表中移除。卸载后文件卡片菜单不再出现「分享 / Share」。

## 应用窗口如何被打开

DSH 插件不直接粘贴或发送消息，只负责让客户端的主窗口以正常、可交互的状态出现：

| 渠道 | 应用已经在运行 | 应用完全未运行（冷启动） |
| --- | --- | --- |
| **微信** | 主窗已可见且未最小化：仅置前。主窗在托盘/最小化：通过通知区域的真实「微信」托盘图标左键点击让微信自己恢复已登录主窗。若图标在「显示隐藏的图标」溢出区，会先点击展开按钮，再点击溢出区里唯一的「微信」图标。确认主窗持续可见并置前。 | 仅在确认没有微信进程时启动一次并等待主窗；若没有出现可用主窗，只显示安全提示，不强行显示隐藏窗。 |
| **飞书** | 主窗已可见：仅置前。托盘隐藏/最小化：使用飞书自己的 `--open-file` 入口和插件生成的无害哨兵文本文件，让飞书自己恢复主窗，再确认可见并置前。 | 同左：仅在未运行时启动一次并等待真正的主窗。 |
| **钉钉** | 主窗可见时置前；隐藏/最小化时使用已验证的原生恢复逻辑（`ShowWindow`）恢复主窗并置前。 | 仅在未运行时启动一次并等待主窗。 |

如果窗口无法安全显示（例如找不到托盘图标、图标被遮挡、光标未落到预期按钮、应用自显失败或主窗又隐藏），面板会显示安全提示：

> 文件已复制到剪贴板。请从系统托盘或任务栏手动打开该应用，再选择联系人或群按 `Ctrl+V` 粘贴并发送。

此时文件已经在剪贴板中，不会丢失，也不会为了“成功”而强行显示一个不可用的窗口。

## 安全设计与限制

- **只处理用户明确分享的一个本地文件**：Host 路由只接受同源、已认证的 JSON 请求，`channel` 为固定白名单，`path` 必须是已存在的绝对普通文件；页面不能传入任意程序或参数。
- **不 raw-show 微信/飞书隐藏窗**：旧式 `ShowWindow` 直接显示托盘隐藏窗可能绕过应用状态，产生无关闭按钮/无法交互的假窗口；微信/飞书路径不使用该方式。钉钉保留已验证正常的原生恢复路径。
- **微信托盘点击的安全闸门**：仅接受可见通知区域（或溢出区）中文本精确为 `微信` / `Weixin` / `WeChat` 的**唯一**非隐藏 Toolbar 按钮；校验按钮矩形、所属 explorer 进程、屏幕中心 `WindowFromPoint` 命中，以及 `GetCursorPos` 实际位置后才注入一次左键按下/抬起。找不到、多个匹配、矩形无效、被其他窗口遮挡或光标不稳定时不会点击。
- **真实鼠标副作用**：微信在托盘隐藏时，插件会把系统光标短暂移到微信图标（必要时先移到隐藏图标展开按钮）并注入一次真实左键点击，然后恢复原光标位置；溢出路径会先后点击展开按钮与微信图标各一次，两者都经过同一套校验。整个过程不使用键盘、不点击其他托盘图标、不切换账号、不输入内容。
- **飞书哨兵**：`%TEMP%\dsh-file-share-feishu-reveal.txt` 是固定内容的约 120 字节文本文件，不含用户数据；只用于让飞书自己的打开入口恢复主窗，不会打开或上传用户文件。
- **剪贴板**：只写入用户选中的本地文件引用，不读取剪贴板内容；不会上传文件或读取聊天记录。
- **不实现微信「发送给」原生分享框**：本插件不依赖微信开放平台凭据或云端文件链接；微信内的联系人选择、粘贴和发送由用户手动完成。

### 已知限制

- 仅 Windows；需要交互式桌面会话（屏幕未锁定）且在 DSH 同一登录会话中。
- 托盘图标必须位于可见通知区域或隐藏图标溢出区，并且按钮文本为 `微信`/`Weixin`/`WeChat`。Windows 版本、语言、任务栏布局或其他托盘工具改变时可能无法定位；此时安全回退到剪贴板提示，不会猜测或点击其他图标。
- 微信主窗恢复成功与否以真正的主窗类/尺寸、可见性、非最小化以及短暂延迟后的复检为准；入口小窗（约 296×388）和辅助小窗不计为主窗。
- 不同客户端版本可能调整托盘/打开入口；插件已按 Windows 10 桌面版验证，在较新的系统或客户端版本上若无法恢复，会回退到安全提示。
- 钉钉的隐藏窗恢复保留原生 `ShowWindow` 路径；如钉钉未来出现类似微信/飞书的假窗问题，需要改用其自身入口。

## 文件

| 路径 | 作用 |
| --- | --- |
| `package.json` | DSH 插件清单（bundle patch、client 入口、平台）与版本 |
| `cordis.patch.yml` | 在 DSH profile 中插入 `include:dsh-file-share` 这一行 |
| `lib/index.js` | DSH Host 半区：health / channels / share 本地路由，来源与请求校验 |
| `lib/share-core.js` | 渠道解析、`CF_HDROP` 剪贴板、窗口恢复调用、微信托盘/溢出区与飞书哨兵唤出 |
| `lib/client.js` | DSH 浏览器半区：文件卡片菜单「分享 / Share」、分享面板、双语提示、样式与无障碍 |
| `lib/clipboard-hdrop.ps1` | 将单个文件写入 Windows 剪贴板（`CF_HDROP` + 复制） |
| `lib/window-activate.ps1` | Windows 主窗识别/置前；微信/飞书绝不 raw-show 隐藏窗；保留钉钉原生恢复 |
| `lib/wechat-tray-reveal.ps1` | 通知区域与溢出区工具条枚举、安全校验、单次真实左键点击 |
| `locale/zh.json`、`locale/en.json` | 插件管理列表显示名与描述（「文件分享」/「File sharing」） |
| `icon.svg` | 插件与文件卡片菜单图标 |

## 从源码检查

不需要构建或安装依赖；只需要 Node.js 与 Windows PowerShell 即可做静态检查：

```powershell
node --check lib/index.js
node --check lib/share-core.js
node --check lib/client.js
```

维护提示：`lib/wechat-tray-reveal.ps1` 必须保存为 **UTF-8 with BOM**，供 Windows PowerShell 5.1 正确解析；同时它的微信名称比较已经使用 C# Unicode 转义（`\u5FAE\u4FE1`），不依赖源文件编码。修改该脚本后请确认文件前三个字节为 `EF BB BF`，并运行相关回归测试；缺失 BOM 会导致 PowerShell 5.1 无法识别托盘图标文本，从而误报“请手动打开微信”。

本地加载后可以请求健康探针；没有 Cookie 访问 `/channels` 或 `/share` 应返回 `401`。分享面板、菜单文案与托盘/守卫逻辑的详细手测因操作系统和客户端版本而异，建议在独立的非工作账号中先验证“窗口是否正常恢复、是否可交互”，再实际分享文件。插件不会在后台自动运行，也不会自动发送任何消息。

## 自动发布（维护者）

发布由 GitHub Actions workflow [`.github/workflows/publish.yml`](.github/workflows/publish.yml) 完成：推送与 `package.json` 版本一致的 tag（如 `v0.1.9`）触发，也可在 Actions 页面手动 `workflow_dispatch`。tag 触发时会校验 tag 与 `package.json` 版本一致。

workflow 使用 **npm Trusted Publishing（GitHub Actions OIDC）**：`permissions` 仅 `contents: read` 与 `id-token: write`，不保存或引用 `NPM_TOKEN`；在 Ubuntu runner 上用 Node 24、npm ≥ 11.5.1 执行 `npm publish --access public --provenance`，为发布的 npm 包生成 provenance/attestation。发布前需在 npm 包设置中把 Trusted Publisher 指向本仓库与 `publish.yml`，并允许 npm publish。

## 许可证

[MIT](LICENSE)
