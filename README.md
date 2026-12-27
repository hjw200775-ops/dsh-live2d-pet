# DSH DeepSeek-chan Live2D

DSH（DeepSeek Harness）的 Live2D 桌宠：跟随助手运行状态切换动作与表情。**默认是独立透明桌面窗口**——装完插件重开 DSH，桌宠会自己出现在桌面上，页面里不会再叠浮层。代码 MIT 开源。

> **装完基本不用再折腾**：模型包（原始模型约 48 MB，RC3 身体约 65 MB）和 Electron 运行时（约 100 MB）都在首次启动时自动下载并校验，只需一次。
> 唯一要手动的是 **Live2D Cubism Core**：它属 Live2D 专有许可，不能随包分发，请从 [Live2D 官网](https://www.live2d.com/en/sdk/download/web/) 下载 `live2dcubismcore.min.js` 放到 `~/.dsh/live2d/`。
> 模型 **DeepSeek-chan** 由 [Kamiya Ryoko](https://vgen.co/KAMIYA)（神宫凉子）绘制并免费发布、霓虹猫_NeonNeko 绑定，本仓库已在作者许可下把模型放进 GitHub Release 附件。

## v0.8.5 候选 · 一键安装圣诞衣装

在 DSH 「插件 → 已安装」启用「圣诞衣装」后，右键独立桌宠，打开「外观」，点击「下载并安装（约 73 MB）」。下载可取消或重试。安装完成后选择「圣诞装」。已有完整衣装时可直接选择。安装沿用 0.8.4 的 GitHub Release 衣装资源，并校验归档和每项文件。

缺资源的桌宠继续使用原服。同名的现有衣装资源会保留。若提示本地资源损坏，请先备份并移走那两项衣装资源，再重新启用组件。原模型、Core 与个人设置无需清理。

## v0.8.4 · DSH 0.4.0-rc.1 与可选圣诞衣装

从 npm 包名安装的用户可在 DSH「插件 → 已安装」刷新并升级。0.8.3 在 DSH 0.4.0-rc.1 会被宿主拒绝。若下载失败后桌宠消失，待下载恢复后从「添加插件」按原包名重新安装 0.8.4，模型和设置无需清理。[v0.8.4 发行说明](https://github.com/hjw200775-ops/dsh-live2d-pet/releases/tag/v0.8.4)

衣装用独立 ZIP 提供给个人非商业使用。[下载圣诞衣装 ZIP](https://github.com/hjw200775-ops/dsh-live2d-pet/releases/download/v0.8.4/DeepSeek-chan_Christmas-Wardrobe_for_DSH-v0.8.4.zip) · [SHA-256 校验](https://github.com/hjw200775-ops/dsh-live2d-pet/releases/download/v0.8.4/DeepSeek-chan_Christmas-Wardrobe_for_DSH-v0.8.4.zip.sha256)

1. 解压后把 `wardrobe-xmas` 文件夹和 `wardrobe-runtime-0.8.3.tgz` 一起复制到 `%USERPROFILE%\.dsh\live2d`。归档只供桌宠读取，保留原名，无需解压或作为插件安装。若存在同名资源，先备份并移走旧项。
2. 打开插件详情的「圣诞衣装」组件。组件默认关闭，若已启用，放入资源后关闭再打开一次以重新校验。
3. 右键独立桌宠，打开「外观」并选择「圣诞装」。默认、体型 1、体型 2 分别对应大姐、二姐、小妹。
4. 关闭组件或选择「原服」可恢复原服。关闭组件会保留衣装偏好。

圣诞服饰为个人二次改装，并非神宫凉子本人制作。原画署名神宫凉子（Kamiya Ryoko），原绑定署名霓虹猫_NeonNeko。资源不包含 Cubism Core。请勿转售、商用或再上传分发。

## v0.8.3 · 更新与桌宠交互

**从 npm 包名安装的用户**可以在 DSH 的「插件」→「已安装」里找到 dsh-deepseek-live2d，检查版本并点击「更新」。如果 DSH 提示重启，请按提示操作。更新沿用原有的模型、Cubism Core 和个人设置。新版本显示时间取决于 DSH 使用的 registry。

**以前从 Git、压缩包或本地文件夹安装的用户**，请先核对安装来源。如果没有在线更新入口，请先备份个人数据，在插件管理器中移除旧来源并保留数据，再按包名安装。若宿主无法保留数据或不支持按包名安装，请先停止迁移。无需编辑 profile 或锁文件。

**旧版占用提示**　v0.8.0 和 v0.8.1 运行中的桌宠可能占用安装目录。如果替换文件时遇到 ERR_PNPM_EPERM，请用桌宠托盘菜单正常退出，再从 DSH 重试。新版只能在加载后交接旧进程，无法提前解除旧版文件锁。

本版修复鼠标捕获丢失后的拖动状态，缓和袖口和手臂抖动，为支持的耳部参数增加随动。继续使用原版模型和原有换装选项。包内不含节日服饰、模型、Core 或音轨。

## v0.8.1 · 默认关闭系统朗读

新安装和从 0.8.0 升级后，系统朗读均默认关闭，保留文字气泡和自主活动设置。如需使用 Windows 合成语音，可右键托盘图标，勾选「中文语音朗读」。模型沿用 v0.8.0。

## v0.8.0 · RC3 桌宠

Windows 桌面模式加入自主待机、坐姿、换装、触摸反馈和任务气泡，改善袖子和体型 1 的互动。任务跟随 DSH 发出的事件，无指定目录或 TXT 要求。取消反馈取决于宿主是否提供中止事件，未附带修改版 DSH。首次启动请先放好 Core。若关闭自动下载，请将v0.8.0 GitHub Release 的 RC3-body-0.8.0.zip 解压至 ~/.dsh/live2d/body-0.8.0/，确保其下有 model/model.model3.json。

## v0.7.11 · 兼容 DSH 0.3

修复了 DSH 0.3.0-rc.3 在安装或启动时因版本声明拒绝加载桌宠的问题。保留原有 DSH 0.2 系列支持，已在 0.2.3-alpha.2 和 0.3.0-rc.3 上验证桌宠自动启动、模型加载和窗口置顶。

已安装旧版的用户可直接升级插件并重启 DSH。已有的模型、Cubism Core 和个人设置可以继续使用。

## 状态表现

| DSH 状态 | 桌宠表现 |
|---|---|
| 待机 | Idle，清除临时表情 |
| 思考 / 工具步骤 | Idle + 加载表情 |
| 回答正文 | 抬手强调动作 + 脸红表情 + 示意性嘴部动作 |
| 错误 | 流冷汗；必要时收手，保留约 6 秒后回到当前活动状态 |

状态来自宿主的 `agent/status`、`agent/assistant-stream`、`agent/error`，不抓聊天 DOM、不猜输出文字。
多回合并行时按「错误 > 正在回答 > 正在思考 > 待机」聚合。嘴部是示意动画，不是音频口型同步。

## 首次安装与手动安装

### 0. 先找到 `dsh` 命令

Windows 上 `dsh` **通常不在 PATH 里**，直接敲会提示"无法识别"。它就在 DSH 安装目录下：

```powershell
# 假设 DSH 装在 F:\dsh1（换成你自己的安装目录）
$dsh = "F:\dsh1\resources\runtime\cli\bin\dsh.cmd"
& $dsh plugin --profile desktop add dsh-deepseek-live2d@0.8.3
```

日常在线更新请使用上方的插件管理器入口。以下命令仅供手动安装。

### 1. 装插件

```powershell
# 推荐：指定版本，避免刚发布时缓存滞后装到旧版
& $dsh plugin --profile desktop add dsh-deepseek-live2d@0.8.3

# 或从 Release 里的 tgz
& $dsh plugin --profile desktop add '<绝对路径>\dsh-deepseek-live2d-0.8.3.tgz'

# 或直接从 GitHub 源码装
& $dsh plugin --profile desktop add github:hjw200775-ops/dsh-live2d-pet
```

**0.6.9 起（当前 0.8.3）安装是干净的：** 依赖里不再有 `electron`，也没有 `postinstall`，所以不会出现
`Ignored build scripts`，命令正常返回 0，插件管理器才会把这一层挂进 `dsh.profile.bundles`。

> 0.6.8 及更早会返回退出码 1，于是出现"包装了、层没挂上、桌宠永远不出现"的问题——必须手改 bundles 才行。
> 如果你踩过这个坑，`~/.dsh/profiles/desktop/pnpm-workspace.yaml` 里可能被写进了
> `onlyBuiltDependencies: electron: "set this to true or false"` 这类占位符。0.6.9 不需要任何构建审批，
> 把整个 `onlyBuiltDependencies` 段删掉即可。

### 2. 放 Core（唯一需要手动的一步）

从 [Live2D 官网](https://www.live2d.com/en/sdk/download/web/) 下载 Cubism Core，把 `live2dcubismcore.min.js` 放到：

```
~/.dsh/live2d/live2dcubismcore.min.js
```

这一步没法自动化：Core 有独立授权，既不能随包分发，也不适合让插件替用户接受协议。
**没放也不影响启动**：桌面窗口会照常出现，并在窗口正中显示一张大字卡片，写清缺什么、去哪下载。

手里已经有 Core（比如别的插件带的、或之前下过）就不用重下，直接导入：

```powershell
npx dsh-live2d-import-core "C:\下载\live2dcubismcore.min.js"
# 也可以给包含它的目录
npx dsh-live2d-import-core "C:\下载\core解压目录"
```

它会先检查文件大小和特征字符串（防止把浏览器下到的 404 页面当成 Core），再复制到约定目录，
旧的会自动备份成 `.bak-时间戳`。

### 3. 重新打开 DSH

**应用 → 退出**（别只关窗口、别只刷新），再启动。首次启动时插件会依次：

1. 自动下载模型包（原始模型约 48 MB，RC3 身体约 65 MB，校验 sha256 后解压到 `~/.dsh/live2d`）；
2. 自动下载 Electron 运行时（约 100 MB，解压到 `~/.dsh/live2d/electron/v33.4.11`，多个 profile 共用一份）；
3. 拉起独立透明桌面窗口。

两个下载都只做一次，之后每次启动都是秒开；进度会打在 DSH 控制台里（`[live2d] …`）。

想提前准备好、或者下载失败要重试，跑一条命令即可（不用重启 DSH）：

```powershell
# 在 desktop profile 目录里执行，npx 才会用到已安装的那份插件
cd "$env:USERPROFILE\.dsh\profiles\desktop"
npx dsh-live2d-setup
```

在别的目录里执行也没关系：脚本发现自己跑在 npx 的临时副本里时，会自动回到
`~/.dsh/profiles/*` 找真正装好的那份再补。也可以直接指定：

```powershell
npx dsh-live2d-setup --plugin "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\dsh-deepseek-live2d"
```

### 3.1 Electron 下载慢或失败（国内网络）

Electron 的二进制由插件自己下载，**并且会自动切换镜像，通常不用管**：先试 GitHub，
卡住 20 秒不动或报错就自动换 `npmmirror`，下载完做 sha256 校验。
（实测国内 GitHub 直连经常直接失败，镜像约 25 秒下完；插件内默认顺序就是 GitHub → npmmirror。）

想强制指定某个源（例如公司内网镜像），再设环境变量：

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"

cd "$env:USERPROFILE\.dsh\profiles\desktop"
npx dsh-live2d-setup
```

模型包（48 MB）走的是 `api.github.com`，脚本自带直链回退；如果两条都不通，可以手动从
[Releases](https://github.com/hjw200775-ops/dsh-live2d-pet/releases) 下载模型 zip，解压到
`~/.dsh/live2d`（应得到 `~/.dsh/live2d/DeepSeek-chan/大肥鱼.model3.json`）。

### 3.2 出问题了：先跑自检

```powershell
npx dsh-live2d-doctor
```

一次查完：插件版本、配置文件、模型文件（纹理/动作/表情数量）、Core 是否真的是 Core、
Electron 运行时、桌面窗口是否在跑。有问题的地方会标 ✖ 并写明下一步怎么做，
最后附一段「复制给作者」的摘要——报问题直接粘这段，比描述“它就是不出现”有用一百倍。

日志也和以前不一样了：**现在会落盘**到 `~/.dsh/live2d/logs/`（按天分文件，保留最近 5 份）。
桌面窗口的托盘右键菜单里有「打开日志目录」，出问题一键打开就能把文件发出来。

### 4. 可选配置

默认配置已经写在包里（`cordis.patch.yml`）：独立桌面窗口 + 首次自动下载。要覆盖就在 desktop profile 的 `cordis.patch.yml` 里改：

```yaml
- id: deepseek-live2d
  config:
    overlay: true         # 改成页面内浮层（带「移动 / 收起」按钮）
    autoFetchModel: false # 关掉首次自动下载，改由 dsh-live2d-setup 手动触发
```

也可以写 `~/.dsh/live2d/config.json` 指向自己的模型与 Core（**可选**：没有这个文件时，
桌面窗口会按约定路径 `~/.dsh/live2d` 自动找，0.6.8 及更早缺这个文件会直接起不来）：

```json
{
  "modelFile": "D:\\models\\DeepSeek-chan\\大肥鱼.model3.json",
  "coreFile": "D:\\live2d\\live2dcubismcore.min.js",
  "overlay": false
}
```

### 5. 独立桌面窗口（默认模式）

这就是默认模式：DSH 启动时由插件自动拉起，透明、无边框、置顶、不占任务栏。
拖动可以搬位置，右键出侧边设置（装扮、置顶、随 DSH 退出），也可用 Shift+F10 打开设置、Esc 收起；托盘图标也能管理。

阶段 A 开发分支增加了「鼠标跟随」开关和识别范围：以脸部为中心，可用滑块或数值输入设置半径 100–4000，默认 1200，也可勾选全屏跟随。眼睛先看向鼠标，头部稍后跟上，转头后眼球适度回收；指针停住时保持注视，移出范围后平滑回正。设置会保存到桌面偏好，重启后保留。暂停、手动锁定动作以及回答/出错状态仍会抑制跟随，待机小动作不会再整段中断跟随。

只想手动开一次（不跟着 DSH 自动启动）：

```powershell
npx dsh-live2d-desktop
```

它读取同一份 `~/.dsh/live2d/config.json`。窗口有单实例锁，重复执行只会把已有那只叫到前面，
不会同时出现两只。


## 模型与许可

- 模型署名（请在任何公开场合保留）：
  - Illustration & PSD Layer Separation / Model Release：**Kamiya Ryoko（神宫凉子）**
  - Live2D Rigging：**霓虹猫_NeonNeko**
- 本仓库的 GitHub Release 附件包含该模型，**已获得著作权人许可**（2026-10-31，记录见
  [docs/permission.md](docs/permission.md)），仅限本仓库发布使用；不构成对模型的再授权。
- 使用者**不得转售**模型、不得把模型再次上传到其他平台供他人下载；商业用途请按原作者条款联系作者。
- 模型原始 `Terms of Use` 随压缩包提供，以其为准。
- **Live2D Cubism Core 不随本仓库分发**，其使用遵循 Live2D 的许可协议。
- PSD 源文件不在发布包内。

## 开发

```bash
npm ci --ignore-scripts
node --test test/*.test.mjs     # 30 个测试
node scripts/preview.mjs <config.json>
node scripts/check_release.mjs  # 发布前检查：不得混入模型 / Core / 本机路径 / 密钥
```

## 已知限制

- 浮层在 DSH 内，不能拖出窗口；透明区域仍接收鼠标，没有逐像素点击穿透。
- 未实现多角色切换。
- 其他模型若缺少对应动作/表情，需要自行映射；不保证套用本模型的动作名即可运行。
- 5 张 4096 纹理占用显存，兼容性结论仅覆盖作者本机测试组合。

## 停用与卸载

插件页关闭 `dsh-deepseek-live2d` 即可停用；卸载：

```powershell
dsh plugin --profile desktop remove dsh-deepseek-live2d
```

再移除 `cordis.patch.yml` 里的覆盖项。私有模型、Core 与 `preferences.json` 不会被卸载。

## 致谢

- DeepSeek-chan 模型：Kamiya Ryoko（神宫凉子）、霓虹猫_NeonNeko
- [PixiJS](https://github.com/pixijs/pixijs)、[pixi-live2d-display](https://github.com/guansss/pixi-live2d-display)
- 许可细节见 [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md)
