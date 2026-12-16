# 星语心声 · 前端同学使用说明书（小白版）

> 这份文档是给**完全没接触过后端**的前端同学看的。  
> 你不需要看懂后端代码，也不需要安装 MongoDB、Docker，按下面步骤操作就能看到页面。
>
> - **只想先看到页面？** 双击仓库根目录的 `index.html` 就行，什么都不用装。
> - **想把后端也一起跑起来？** 做第 3 步（Windows）或第 4 步（macOS）。

---

## 0. 先看结论

现在有两条路，按你要做的事选一条。

### 路线 A：只想看页面 / 改页面（前端同学先走这条）

1. 拿到 `index.html`（仓库根目录就有，或在 `SEU-Echo-Deploy.zip` 里）
2. 双击它，浏览器会打开「星语心声 · 四时」
3. 要改样式或交互 → 去 `seu-echo/` 改源码 → 运行 `python3 build.py` → 把生成的 `SEU-Echo.html` 复制回上一级目录并覆盖 `index.html`（细节见第 7 节）

这条路线**不需要 Node.js、不需要数据库、不需要打包器**。

### 路线 B：想把后端也跑起来（联调、部署前自测）

- Windows：双击 `start-windows.bat`
- macOS：双击 `start-mac.command`
- 等 1~10 分钟（第一次会下载依赖）
- 浏览器打开 <http://localhost:3000>
- 首屏有一段**序章**（`✦`、「今晚，过得怎么样？」），点 **「跳过序章 ›」** 进入
- 顶部导航可以切换 **星海拾语 / 湖畔漂信 / 湖畔拾光** 三个场景

这个「一键模式」会使用一个**临时内存数据库**：

- 不需要安装 MongoDB；
- 不需要改任何配置；
- 每次关闭服务，测试数据会清空；
- 非常适合前端联调、做页面、截图、演示；
- 不适合存真实数据。

如果你需要「关掉再打开数据还在」，看第 11 节的可选持久化方式。

> ⚠️ 有一件事必须先知道：**新版前端目前是离线演示版，还没有连接后端。**  
> 公开心事、共鸣、漂流信都是页面内的示例数据，**不调用任何 `/api/*` 接口**。第 6 节会详细讲清楚哪些是模拟的。

---

## 1. 你需要准备什么

按你要做的事选：

| 你要做的事 | 需要准备 |
| --- | --- |
| 只看页面 | 一个现代浏览器（Chrome / Edge / Safari / Firefox） |
| 改前端并重新构建 | 上面 + **Python 3**（只用来跑 `build.py`） |
| 跑后端（联调 / 部署自测） | 上面 + **Node.js 18.18 或更高** |

### Node.js

Node.js 是一个运行 JavaScript 的程序。这个后端需要它。

- 版本要求：**18.18 或更高**
- 推荐安装：**Node.js 20 LTS** 或 **22 LTS**
- 下载地址：<https://nodejs.org/zh-cn>

安装时注意：

1. 选择 **LTS** 版本，不要选 Current。
2. Windows 安装向导里勾选 **Add to PATH**（默认就是勾选的）。
3. 安装完成后，**重新打开**终端或重启电脑，让命令生效。

### Python 3（可选）

只有「用 `seu-echo/` 源码重新构建 `index.html`」才需要它。

- 版本：**Python 3.6+** 就行（`build.py` 只用标准库的 `pathlib` 和 `base64`，**没有第三方依赖**）
- 下载地址：<https://www.python.org/downloads/>
- Windows 安装时记得勾选 **Add python.exe to PATH**
- 命令名：Linux/macOS 一般是 `python3`，Windows 上可能只有 `python`

### 怎么检查装好了

Windows：

1. 按 `Win + R`
2. 输入 `cmd`
3. 按回车
4. 在黑色窗口输入：

```bat
node -v
npm -v
```

macOS：

1. 打开“终端”（Terminal）
2. 输入：

```bash
node -v
npm -v
```

如果出现类似：

```text
v20.11.1
10.2.4
```

说明安装成功。

如果提示：

```text
'node' 不是内部或外部命令
```

说明没装好，或者装完没有重开终端。重新安装 Node.js LTS，并确认勾选 Add to PATH。

要重建前端的话，再确认一下 Python：

```bash
python3 -v    # macOS / Linux
python -v     # Windows 上更常见
```

---

## 2. 先把压缩包解压

### 情况一：你拿到了完整仓库（要跑后端）

解压后应该看到：

```text
start-windows.bat        # Windows 双击启动
start-mac.command        # macOS 双击启动
package.json
package-lock.json
index.html               # 新版前端单文件页（约 2.8 MB，图片全部内联）
seu-echo/                # 新版前端源码
src/                     # 后端代码
scripts/                 # 一键启动用的临时内存数据库脚本
docs/                    # 接口契约、部署说明
tests/
FRONTEND-SETUP.md
.env.example
compose.yaml
Dockerfile
```

如果缺少 `package.json` 或 `src/`，说明解压不完整，重新解压。

### 情况二：你只拿到了前端部署包（`SEU-Echo-Deploy.zip`）

解压后应该看到：

```text
index.html
DEPLOY.md
seu-echo/
```

这个包**只有前端**，没有后端和启动脚本。双击 `index.html` 就能看页面；怎么部署见第 7.4 节。

### 通用提醒

不要直接双击压缩包里的文件，那样不能正常运行。要先解压到简单路径，例如：

```text
D:\xingyu-xinsheng
```

或

```text
~/dev/xingyu-xinsheng
```

---

## 3. Windows 一键启动（推荐）

### 3.1 双击启动

进入解压后的文件夹，双击：

```text
start-windows.bat
```

会出现一个黑色窗口。

### 3.2 第一次运行会发生什么

- 自动检查 Node.js 版本；
- 自动执行 `npm install` 安装依赖；
- 自动创建 `.env` 配置文件（本地演示模式不需要改）；
- 自动下载一个临时 MongoDB；
- 自动启动后端。

第一次可能需要 **3~10 分钟**，取决于网速。  
窗口里会显示类似：

```text
第一次运行，正在安装依赖，可能需要 3~10 分钟...
请不要关闭这个窗口。
```

**不要关窗口，不要按键盘，等它跑完。**

### 3.3 看到什么算成功

最后会出现：

```text
====================================================
  启动成功！
  浏览器打开：http://localhost:3000
  健康检查：  http://localhost:3000/api/health
====================================================
```

这时：

1. 打开浏览器
2. 地址栏输入：

```text
http://localhost:3000
```

3. 看到「星语心声 · 四时」的开场序章（`✦`、「今晚，过得怎么样？」），就是成功了。点 **「跳过序章 ›」** 进入。

### 3.4 如果窗口一闪就没了

说明启动过程中出错了。用下面的方式重新打开，才能看到报错：

1. 在文件夹空白处按住 `Shift`，右键
2. 选择“在此处打开 PowerShell 窗口”或“在终端中打开”
3. 输入：

```powershell
.\start-windows.bat
```

4. 把窗口里的报错截图发给后端同学。

### 3.5 怎么停止

在那个黑色窗口按：

```text
Ctrl + C
```

然后关闭窗口。

> 一键模式使用内存数据库，停止后数据会清空。  
> 下次启动会重新生成一份干净数据。

---

## 4. macOS 一键启动（推荐）

### 4.1 第一次需要给执行权限

macOS 可能会阻止 `.command` 文件运行。打开“终端”，执行：

```bash
cd ~/dev/xingyu-xinsheng
chmod +x start-mac.command
```

> 把 `~/dev/xingyu-xinsheng` 换成你实际解压的路径。  
> 偷懒方法：输入 `cd `（注意后面有空格），然后把文件夹拖进终端，按回车。

### 4.2 双击启动

双击：

```text
start-mac.command
```

> Linux 用户：在终端执行 `bash start-mac.command` 即可。

如果系统提示“无法打开，因为来自身份不明的开发者”：

1. 右键点击 `start-mac.command`
2. 选择“打开”
3. 在弹窗里再点“打开”

### 4.3 成功标志

和 Windows 一样，看到：

```text
启动成功！
浏览器打开：http://localhost:3000
```

然后浏览器打开 <http://localhost:3000>，看到序章就对了。

### 4.4 怎么停止

在终端窗口按：

```text
Control + C
```

---

## 5. 确认服务真的成功了

### 5.1 打开健康检查

浏览器访问：

```text
http://localhost:3000/api/health
```

如果看到类似：

```json
{
  "ok": true,
  "data": {
    "status": "ok",
    "db": "connected"
  }
}
```

说明后端和数据库都正常。

如果 `db` 是 `disconnected`，或者页面打不开，看第 12 节。

### 5.2 打开首页

浏览器访问：

```text
http://localhost:3000/
```

后端会把仓库根目录的 `index.html` 托管在 `/` 和 `/index.html`（用环境变量 `FRONTEND_FILE` 指定，默认 `./index.html`）。

首屏是**序章**：

- 一个 `✦` 符号；
- 一句问题「今晚，过得怎么样？」；
- 落款「星语心声　·　东南大学　·　九龙湖」；
- 一个按钮 **「跳过序章 ›」**。

点「跳过序章 ›」就进主页面了。序章只在**当前这个标签页首次打开时**显示（用 `sessionStorage` 的 `tide-intro` 记住），之后刷新直接进。想再看一次：右上角 **「菜单」→「使用说明与动效设置」→「重看序章」**。

### 5.3 如果浏览器显示“无法访问此网站”

1. 回到黑色窗口，确认没有退出；
2. 确认窗口最后没有红色报错；
3. 确认端口是 `3000`；
4. 如果被占用，看第 12.3 节改端口。

### 5.4 不启动后端也能看

如果你只是想看页面，**完全不用启后端**：

- 直接双击 `index.html`，或者
- 把 `index.html` 放到任意静态服务器 / 静态托管上

> 提示：个别浏览器在 `file://` 方式打开时会禁用 `localStorage`，页面会提示「本机存储不可用，关闭页面前请另存」。这时页面照常能用，只是写的手记存不下来。想要稳定的本地存储，就用 `http://localhost:3000` 访问。

---

## 6. 新页面现在能做什么

新版前端是一个**单文件离线体验页**，页面标题是「星语心声 · 四时」，顶部导航有三个场景，代码里用 `mode(0)` / `mode(1)` / `mode(2)` 切换：

| 场景 | 副标题 | 干什么 |
| --- | --- | --- |
| **星海拾语** | 匿名分享 | 写心事、看心事、给出「我也有同感」 |
| **湖畔漂信** | 寄信收信 | 拆纸船读信、回信、看发件箱 |
| **湖畔拾光** | 私密记录 | 写手记、按天/按月回看、收藏小画 |

### 6.1 星海拾语（匿名分享）

- 底部主按钮是 **「✧　写下心事」**，最多 300 字；
- 可以选**心情色调**：默认「自动 · 识别关键词」，也可以手选 喜悦 / 平静 / 悲伤 / 焦虑 / 愤怒 / 迷茫；
- 可以勾选「同时收藏至湖畔拾光」，写完之后在湖畔拾光里也能翻到；
- 写完的心事会化成一颗星落在这片夜空里，**点这颗星可以再读一遍**；
- 点别人的心事，可以点 **「✧ 我也有同感」**（可以再点一次收回）；
- 菜单里「浏览全部心事」能看到全部列表，还能按地点筛选；
- 每条自己写的心事都能删除；
- 本次体验的星空上限 95 条，写满了会提示「本次体验星空已满」。

### 6.2 湖畔漂信（寄信收信）

- 湖面上会漂着几只**纸船**，**轻触纸船**就能拆开一封信；
- 每封示例信**只能回一次**，回过之后按钮变成「已回信」；
- 「不再接收这封」可以把这封信从列表里去掉；
- 菜单里「寄出的信」是发件箱，可以查看和删除；
- 底部主按钮是 **「✧　寄一封信」**，寄出的纸船是**模拟**的，**不会送达任何真实用户**。

### 6.3 湖畔拾光（私密记录）

- 底部主按钮是 **「＋　写篇手记」**，写的时候会显示握笔的手和实时预览；
- **左右滑动切换月份**（也可以用底部日期条上的 `‹` `›` 前后翻一天）；
- **点日期**打开日历：有手记的日期有金点标记，可以点「今天」「拾光册」「全部手记」；
- **点长椅上的日记本**查看当天记录；当天没有记录就直接进入书写；
- 长椅上的小画可以点一下**收藏**，收进「拾光册」，拾光册里点藏品可以跳回那一天；
- 每天的小画不一样，**11 月 23 日是生日蛋糕**；
- **光影会随手记色调变化**：一天里最后一篇记录的颜色，决定这片湖的光；
- 天气是艺术效果，不是真实天气。

### 6.4 观星和倒影回信

- **鼠标向下滚**进入观星（镜头拉近），**向上滚**回湖畔；
- **手机上滑**或**双击空白天空**进入观星，**双指**或**滚轮**可以放大；放大后**双击空白天空**复位；
- 屏幕上有一个 **「↓ 回到湖畔」** 按钮，点它退出观星；菜单里也有「全屏观星 / 回到湖畔」；
- 点「我也有同感」会有一次**倒影回信**动画：普通模式约 2.16 秒，全屏观星约 1.46 秒；
- 进入/离开「湖畔拾光」有一层**分层动画**：进入约 1540ms，离开约 1160ms。

### 6.5 菜单里的小工具

右上角 **「菜单」** 里有：

| 菜单项 | 说明 |
| --- | --- |
| 浏览全部心事 / 寄出的信 / 回看全部手记 | 按当前场景变化 |
| 日历 / 拾光册 | 只在湖畔拾光场景出现 |
| 全屏观星 / 回到湖畔 | 只在星海拾语场景出现 |
| ♫ 有声 / ♫ 静音 | 声音是本地实时合成的，需要先点一次才能出声 |
| 使用说明与动效设置 | 里面有「减少动效 / 恢复动效」和「重看序章」 |
| 重新开启引导 | 把新手提示重新放出来 |

> 「减少动效」会关掉页面里的动画，切换时直接跳过去。系统设置里开了「减弱动态效果」的浏览器，启动时会自动按减少动效处理。

### 6.6 数据存在哪里、隐私边界

前端这边的数据存在**浏览器 localStorage** 的 `seu.aurora.1` 键里：

- 手记、收藏、引导标记都在这里；
- **未加密**，任何拿到你电脑的人都能在浏览器里看到；
- 不同文件地址、不同浏览器**不保证共享**；
- 清理站点数据 / 换浏览器 / 换电脑，手记就没了；
- 漂流信只在**当次页面内**模拟，不落盘。

心情色调来自关键词识别或手选，**以当天最后一篇记录为准**。

### 6.7 ⚠️ 重要：新版前端目前**没有连接后端**

这一点一定要清楚，不然会误判：

- 公开心事、共鸣、漂流信**全部是页面内的示例/模拟数据**，不调用任何 `/api/*` 接口；
- 页面里那些示例信件和初始记录**都是虚构的**；
- **请不要往这个页面里写真实的隐私数据**（比如真实姓名、联系方式、具体事件）。

后端 API **完整保留**着，等前端要接的时候按第 7.4 节的写法对接，契约见：

- [docs/FRONTEND-HANDOFF.md](docs/FRONTEND-HANDOFF.md)
- [README.md](README.md)

---

## 7. 改前端：源码结构、重建、预览

### 7.1 源码在哪

新版前端源码都在 `seu-echo/` 目录：

| 文件 | 负责什么 |
| --- | --- |
| `layout.html` | 页面骨架（含东南大学金色校标、序章、导航、CSP meta） |
| `skin.css` | 主题样式 |
| `base.css` | 基础样式 |
| `mobile.html` | 移动端片段（窄屏、横屏、底部弹层） |
| `records.js` | 手记文本与表单、写信、回信、列表 |
| `extras.js` | localStorage 存取与星色（心情色）计算 |
| `lake.js` | 湖畔绘制、日历、收藏与交互 |
| `film.js` | 进入/离开「湖畔拾光」的分层动画 |
| `echo.js` | 倒影回信 |
| `scene.js` | 主画布、触摸、场景切换、菜单、序章 |
| `lake0.webp` ~ `lake3.webp` | 春夏秋冬背景，每张从上至下三个阶段 |
| `desk.webp` | 桌面静置与握笔两种状态 |
| `night.webp` | 夜空图 |
| `build.py` | 构建脚本（纯 Python 3 标准库，无第三方依赖） |
| `README.md` | 源码自述 |

### 7.2 重新构建

在 `seu-echo/` 目录里执行：

```bash
cd seu-echo
python3 build.py
```

> Windows 上如果 `python3` 找不到，就用 `python build.py`。

它会做三件事：

1. 把 `skin.css`、`base.css`、`mobile.html`、各个 `.js` 填进 `layout.html` 的占位符；
2. 把 `lake0~3.webp`、`desk.webp`、`night.webp` 转成 **base64 内联**；
3. 生成 `seu-echo/SEU-Echo.html`。

然后**手动把产物放到上一级目录**（这一步别忘了）：

```bash
cp seu-echo/SEU-Echo.html index.html
```

Windows PowerShell：

```powershell
Copy-Item seu-echo\SEU-Echo.html index.html -Force
```

构建完的 `index.html` 约 2.8 MB —— 因为所有图片都是 base64 内联，**页面不请求任何外部资源**，可以直接丢到任意静态服务器上。

### 7.3 怎么预览

三种都行：

1. **双击 `index.html`**：最快，适合看视觉效果；
2. **用后端托管**：`npm run dev:memory` 之后访问 <http://localhost:3000>，这样 localStorage 行为和线上一致；
3. **随便一个静态服务器**：例如 `npx serve .`，然后打开它给的地址。

改完记得**硬刷新**（`Ctrl + Shift + R`）清缓存。

### 7.4 如果要让前端真的调用后端

新版前端现在是离线演示版。想接后端，按下面来。

**第一步：同源 fetch 写法（推荐）**

页面由后端托管在 `http://localhost:3000` 时，直接写相对路径：

```js
const res = await fetch("/api/analyze", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: "期末机考好焦虑" }),
});

const payload = await res.json();
console.log(payload.data.risk.level);
```

不需要手动处理匿名 ID，浏览器会自动带 Cookie。

**第二步：⚠️ 先放开页面的 CSP**

新版页面自带这一行 CSP（写在 `seu-echo/layout.html` 的 `<head>` 里）：

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
```

`default-src 'none'` 会把 `fetch` / `XHR` / WebSocket 全拦掉。接后端前必须加上 `connect-src`：

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'">
```

> 同源就用 `'self'`；要连别的域名，把那个域名也列进去。改完记得重新 `build.py` 并覆盖 `index.html`。

**第三步：跨域场景（Vite / 5173 端口）**

1. 打开 `.env`，加上：

```dotenv
CORS_ORIGINS=http://localhost:5173
```

2. 重启后端（Ctrl+C 后重新双击启动脚本）。
3. 前端先请求：

```js
const res = await fetch("http://localhost:3000/api/session", {
  credentials: "include",
});
const payload = await res.json();
localStorage.setItem("xy_anonymous_id", payload.data.anonymousId);
```

4. 后续请求带：

```js
headers: {
  "Content-Type": "application/json",
  "X-Anonymous-Id": localStorage.getItem("xy_anonymous_id"),
}
```

> 不要把 `anonymousId` 显示在页面上，不要放进 URL，不要发到埋点。

**第四步：把「模拟」换成「真的」**

页面里写死的假数据主要在这几处：

| 位置 | 现在做的事 | 接后端时改成 |
| --- | --- | --- |
| `seu-echo/records.js` 的 `compose()` | 把心事 / 信 / 手记 push 进内存数组 | 调 `POST /api/treeholes`、`POST /api/mailbox` 等 |
| `seu-echo/records.js` 的 `readMail()` | 弹出示例信 | 调 `GET /api/mailbox` |
| `seu-echo/scene.js` 的 `launch()` | 纸船「模拟寄出」动画 | 发送成功后播放动画 |
| `seu-echo/extras.js` 的 `save()` | 写 localStorage | 需要持久化的私密内容仍可留在本地，公开内容改走后端 |

**第五步：契约在哪**

- 接口总览：浏览器打开 <http://localhost:3000/api>
- 字段契约、任务拆分、验收清单：[docs/FRONTEND-HANDOFF.md](docs/FRONTEND-HANDOFF.md)
- 完整接口说明与风控边界：[README.md](README.md)（重点看「11. 前端接入」）
- 部署方式：[docs/DEPLOY-FRONTEND.md](docs/DEPLOY-FRONTEND.md)

**统一返回格式**

成功：

```json
{ "ok": true, "data": {}, "meta": {} }
```

失败：

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "树洞内容不能为空"
  }
}
```

**必须处理的异常**

| 状态 | 含义 | 页面应该怎么做 |
| --- | --- | --- |
| 400 | 参数不对 | 提示用户，保留已输入内容 |
| 404 | 内容不存在 | 显示空状态 |
| 422 `CRISIS_SUPPORT` | 危机表达 | 显示支持卡片，不发布内容 |
| 422 `CONTENT_NEEDS_REWRITE` | 公开内容含挂人/身份信息 | 提示只写自己的感受，保留草稿 |
| 422 `MAILBOX_BOUNDARY` | 信件含联系方式 | 提示不要交换联系方式 |
| 429 | 请求太频繁 | 提示稍后再试 |

危机支持信息在：

```js
error.details.support.hotlines
error.details.support.campus
```

---

## 8. 数据存在哪里？为什么重启就没了？

数据分**两个地方**，别搞混。

### 8.1 前端数据（localStorage）

- 手记、收藏、引导标记存在浏览器 localStorage 的 `seu.aurora.1` 键；
- **未加密**，只是「你本机这个浏览器」能看到；
- 换浏览器、换电脑、清理站点数据都会丢；
- 漂流信不落盘，只在当次页面里模拟。

清空办法：浏览器开发者工具 → Application → Local Storage → 删掉 `seu.aurora.1`；或者菜单里「重新开启引导」只是重置提示，不是清数据。

### 8.2 后端数据（内存数据库）

一键模式使用**内存数据库**：

- 数据只存在运行中的进程里；
- 关闭窗口后清空；
- 每次启动都是全新环境。

这对前端联调是好事：

- 不怕弄脏数据；
- 不需要清理；
- 每个人环境一致。

但如果你需要「关掉再打开数据还在」，看第 11 节。

---

## 9. 常用操作

### 9.1 重新启动

关闭黑色窗口，重新双击启动脚本。

### 9.2 修改端口

如果 3000 被占用：

1. 用记事本打开 `.env`
2. 修改：

```dotenv
PORT=3001
```

3. 重新启动
4. 浏览器访问 `http://localhost:3001`

### 9.3 清空数据

- **后端数据**：一键模式直接关闭再启动即可。
- **前端手记**：清 localStorage 的 `seu.aurora.1`（见 8.1）。

### 9.4 查看接口列表

浏览器打开：

```text
http://localhost:3000/api
```

### 9.5 重新构建前端

```bash
cd seu-echo
python3 build.py
cp SEU-Echo.html ../index.html
```

别忘了第二步。

---

## 10. 手动启动（双击失败时再用）

如果双击脚本没有反应，可以手动打开终端。

### Windows

```powershell
cd D:\xingyu-xinsheng
npm install
npm run dev:memory
```

### macOS / Linux

```bash
cd ~/dev/xingyu-xinsheng
npm install
npm run dev:memory
```

看到“启动成功”后打开 <http://localhost:3000>。

> `npm install` 只需要第一次执行。之后直接 `npm run dev:memory`。
>
> `npm run dev:memory` 跑的是 `scripts/dev-with-memory.js`，它会拉一个临时内存数据库，所以不用装 MongoDB。

---

## 11. 可选：需要数据持久化时

如果你希望关掉再打开数据还在，三选一。

### 方式 A：Docker（推荐给不想装 MongoDB 的同学）

需要先安装 Docker Desktop。

1. 复制配置：

```powershell
Copy-Item .env.example .env
```

2. 打开 `.env`，把 `AUDIT_HMAC_SECRET` 改成长随机值，例如：

```dotenv
AUDIT_HMAC_SECRET=9f8a7c6d5e4b3a2918273645f6e7d8c9
```

3. 启动：

```powershell
docker compose up --build
```

4. 打开 <http://localhost:3000>
5. 停止：

```powershell
docker compose down
```

> 数据在 Docker volume 里。只有确认要清空时才执行 `docker compose down -v`。

### 方式 B：本机 MongoDB

安装 MongoDB 6/7，启动服务，然后：

```bash
npm ci --omit=dev
cp .env.example .env
npm run dev
```

`.env` 里的 `MONGODB_URI` 和 `AUDIT_HMAC_SECRET` 都要改成自己的值：

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/xingyu_xinsheng
AUDIT_HMAC_SECRET=换成随机长串
```

### 方式 C：团队共享开发库

找后端同学要一个**开发专用**的 MongoDB URI，写进 `.env`：

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/xingyu_xinsheng_dev
```

不要连生产库，不要把这个 URI 发到群里。

### 跑测试

```bash
npm test
```

用 Node 自带的 test runner，跑测试时会临时下载一个 MongoDB（不会碰你的本地数据库）。

---

## 12. 常见问题

### 12.1 `'node' 不是内部或外部命令`

Node.js 没装好，或者装完没有重开终端。

处理：

1. 重新安装 Node.js LTS；
2. 安装时勾选 Add to PATH；
3. 重启电脑；
4. 再执行 `node -v`。

### 12.2 `npm install` 很慢 / 卡住

第一次需要下载很多文件，3~10 分钟正常。

如果超过 15 分钟：

1. 检查网络；
2. 检查公司/学校代理；
3. 换网络重试；
4. 仍然失败就把窗口报错截图发给后端。

### 12.3 `EADDRINUSE: address already in use :3000`

3000 端口被占用了。

处理：

1. 关闭之前打开的黑色窗口；
2. 还是不行就修改 `.env`：

```dotenv
PORT=3001
```

3. 重新启动，访问 `http://localhost:3001`。

### 12.4 浏览器打不开 `localhost:3000`

按顺序检查：

1. 黑色窗口还在运行吗？
2. 窗口里有没有红色报错？
3. 访问 `http://localhost:3000/api/health` 能不能打开？
4. 是不是把端口改成了 3001？
5. 有没有开 VPN / 代理导致 localhost 被拦截？

### 12.5 页面能打开，但 `/api/*` 全是 404 或者干脆不请求

正常：**新版前端目前不调用后端接口**，页面上看到的一切都是页面内模拟数据。

真要接接口时，先看第 7.4 节，重点检查：

1. CSP 有没有放开 `connect-src`（不放开就是被浏览器静默拦掉）；
2. 跨域时 `.env` 里的 `CORS_ORIGINS` 有没有包含你的前端地址；
3. 请求的路径对不对（接口总览在 <http://localhost:3000/api>）。

### 12.6 浏览器不保存匿名 Cookie

一键模式已经设置为本地可用的 Cookie。  
如果你是生产模式（`NODE_ENV=production`）却用 HTTP 打开，需要：

```dotenv
COOKIE_SECURE=false
```

正式 HTTPS 环境必须保持 `true`。

### 12.7 重启后数据没了

- **后端数据**没了：正常，一键模式是内存数据库，需要持久化看第 11 节。
- **前端手记**没了：检查是不是清了浏览器数据、换了浏览器，或者用了 `file://` 打开导致 localStorage 不可用。

### 12.8 macOS 提示“无法打开，因为来自身份不明的开发者”

右键 `start-mac.command` → 打开 → 再点“打开”。

或者终端执行：

```bash
chmod +x start-mac.command
./start-mac.command
```

### 12.9 我不小心关了窗口，数据还能恢复吗？

一键模式的后端数据不能恢复，重新启动即可。  
前端手记存在浏览器里，不受影响。  
需要保留后端数据请使用第 11 节的持久化方式。

### 12.10 序章每次都出现 / 再也不出现

- 每次都出现：说明 `sessionStorage` 被清了，或者你开的是新标签页（序章按标签页记忆）。
- 再也不出现：正常，序章只在当前标签页首次显示；想再看一次用「菜单 → 使用说明与动效设置 → 重看序章」。

### 12.11 页面卡、动画不跟手

打开「菜单 → 使用说明与动效设置 → 减少动效」，会直接切换不做动画。  
系统里开了「减弱动态效果」的话，页面启动时就会自动按减少动效处理。

### 12.12 `python3` 不是内部或外部命令

Windows 上通常只有 `python`：

```powershell
cd seu-echo
python build.py
Copy-Item SEU-Echo.html ..\index.html -Force
```

---

## 13. 千万不要做这些事

1. **不要把 `.env` 发到群里。** 里面可能有数据库密码。
2. **不要把 `node_modules` 打包发人。** 每个人自己 `npm install`。
3. **不要把开发服务器直接暴露到公网。** 临时演示用 tunnel 也要演示完就关。
4. **不要往这个离线演示页里写真实的隐私数据。** 手记是明文存在浏览器里的，没有加密、没有上传、没有保护。
5. **不要在 `index.html` 里外链 js / css / 图片。** 页面自带 CSP（`default-src 'none'`、`img-src data:`），外链资源会被浏览器直接拦掉；图片要 base64 内联。
6. **不要以为它已经连上后端了。** 公开心事、共鸣、漂流信目前全是模拟，接接口前不要对外宣称「已上线」。
7. **不要直接双击 `src/server.js`。** 用启动脚本或 `npm run dev:memory`。
8. **不要只跑 `build.py` 就完事。** 生成的是 `seu-echo/SEU-Echo.html`，不复制成 `index.html`，线上页面不会变。

---

## 14. 遇到问题怎么求助

不要只发“跑不起来”。把下面信息一起发：

```text
系统：Windows 11 / macOS 14 / Ubuntu 22.04
Node 版本：node -v 的输出
启动方式：双击脚本 / npm run dev:memory
执行命令：...
完整报错：终端最后 20 行
健康检查：http://localhost:3000/api/health 返回什么
浏览器：Chrome / Safari / Edge + 版本
访问方式：http://localhost:3000 还是直接双击 index.html
```

如果是页面问题，**务必附上截图**，并说明：

- 当前在哪个场景（星海拾语 / 湖畔漂信 / 湖畔拾光）；
- 点了什么之后出现的；
- 浏览器控制台（F12 → Console）有没有红色报错。

最好再附一张黑色窗口的截图。

---

## 15. 启动验收清单

只看页面：

- [ ] 双击 `index.html` 能打开，标题是「星语心声 · 四时」
- [ ] 首屏出现序章：`✦`、「今晚，过得怎么样？」、落款「星语心声　·　东南大学　·　九龙湖」
- [ ] 点「跳过序章 ›」能进主页面
- [ ] 同一个标签页刷新后不再出现序章
- [ ] 顶部导航能在 **星海拾语 / 湖畔漂信 / 湖畔拾光** 三个场景之间切换
- [ ] 在星海拾语写一条心事，能看到星点，点开能读回
- [ ] 点「✧ 我也有同感」有倒影回信动画
- [ ] 在湖畔漂信轻触纸船能拆信，回过一次的信按钮变成「已回信」
- [ ] 在湖畔拾光能左右滑动换月、点日期打开日历、点本子看到当天手记
- [ ] 写一篇手记后刷新，手记还在
- [ ] 菜单里能「减少动效」，也能「重看序章」
- [ ] 知道页面里的公开心事和漂流信都是示例，不会发给真实用户

同时跑后端（可选但推荐）：

- [ ] 已安装 Node.js 18.18+，`node -v` 有输出
- [ ] 解压后能看到 `package.json` 和 `src/`
- [ ] 双击启动脚本后，窗口没有闪退，终端出现“启动成功”
- [ ] `/api/health` 返回 `db: "connected"`
- [ ] 浏览器能打开 <http://localhost:3000> 并看到新版页面
- [ ] 知道怎么停止服务（Ctrl+C）
- [ ] 知道后端数据重启会清空，前端手记存在浏览器里

---

## 16. 版本更新

拿到新版本后：

1. 关闭旧服务；
2. 解压新包到新目录（或直接拉最新代码）；
3. 把旧的 `.env` 复制到新目录（如果有）；
4. 重新双击启动脚本；
5. 如果这次更新涉及依赖变化，在文件夹里打开终端执行 `npm install`。

改了前端源码的话，提交前记得：

```bash
cd seu-echo
python3 build.py
cp SEU-Echo.html ../index.html
```

> 不要覆盖 `.env` 里的共享数据库配置。

---

## 17. 一句话记住

**双击 `index.html` 就能看到新版页面；双击启动脚本能连后端一起跑。**  
**序章点「跳过序章 ›」，三个场景是星海拾语 / 湖畔漂信 / 湖畔拾光。**  
**现在是离线演示版：示例数据别当真，真实隐私别写进去。**
