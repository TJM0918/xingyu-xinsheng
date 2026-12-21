# 星语心声 · 组员使用与协作教程

> 团队：**桃源餐厅结义**  
> 作品：**星语心声**（东南大学同校情绪共鸣空间）  
> 仓库：<https://github.com/TJM0918/xingyu-xinsheng>
>
> 这份教程面向第一次参与项目的组员。你不需要理解全部后端代码，按步骤完成环境、启动、使用和提交即可。

---

## 0. 先记住三件事

1. **作品名是“星语心声”，团队名是“桃源餐厅结义”。**
2. 不要再用旧压缩包，统一从 GitHub 仓库拉取最新代码。
3. 不要提交 `node_modules`、`.env`、日志、本地数据库或别人的电脑上的工具目录。

---

## 1. 你需要安装什么

### 必须安装

| 软件 | 版本 | 用途 |
| --- | --- | --- |
| Node.js | **20.19+**，推荐 22 LTS | 运行后端和前端 |
| Git | 最新版 | 拉取/提交代码 |

### 推荐安装

| 软件 | 用途 |
| --- | --- |
| GitHub Desktop | 不熟悉命令行时，用它克隆、提交、推送 |
| VS Code | 编辑代码 |
| Docker Desktop（可选） | 需要持久化数据库时使用 |

> 只跑“一键演示模式”不需要安装 MongoDB，也不需要 Docker。

### 检查 Node

打开终端：

```bash
node -v
npm -v
```

应看到 `v20.x` 或更高。  
如果提示“不是内部或外部命令”，重新安装 Node.js LTS，安装时勾选 **Add to PATH**，然后重启终端。

---

## 2. 第一次获取项目

### 方式 A：GitHub Desktop（推荐给不熟命令行的组员）

1. 打开 <https://desktop.github.com/> 安装 GitHub Desktop。
2. 登录 GitHub 账号。
3. 点击 **File → Clone repository**。
4. 选择 **URL**，粘贴：

```text
https://github.com/TJM0918/xingyu-xinsheng.git
```

5. 选择本地目录，例如：

```text
D:\dev\xingyu-xinsheng
```

6. 点击 **Clone**。

> 仓库目前是 Public，只克隆不需要被邀请。  
> 如果要推送代码，仓库所有者需要在 GitHub 的 **Settings → Collaborators → Add people** 里邀请你。

### 方式 B：命令行

```bash
git clone https://github.com/TJM0918/xingyu-xinsheng.git
cd xingyu-xinsheng
```

如果 `git` 命令不可用，先安装 Git for Windows，或者使用 GitHub Desktop。

### 不要用旧压缩包

旧压缩包不会自动更新。  
统一使用 GitHub 仓库，后续 `git pull` 才能拿到最新代码。

---

## 3. 第一次启动

### 3.1 进入项目目录

```powershell
cd D:\dev\xingyu-xinsheng
```

路径换成你自己的。

### 3.2 安装依赖

```bash
npm ci
```

如果 `npm ci` 报找不到 `package-lock.json`，说明仓库没克隆完整，重新克隆。

### 3.3 创建本地配置

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

macOS / Linux：

```bash
cp .env.example .env
```

本地演示模式不需要修改 `.env`。

### 3.4 启动

推荐的一键演示模式：

```bash
npm run dev:memory
```

Windows 也可以直接双击：

```text
start-windows.bat
```

macOS：

```bash
chmod +x start-mac.command
./start-mac.command
```

看到：

```text
启动成功！
浏览器打开：http://localhost:3000
```

即成功。

### 3.5 打开页面

```text
http://localhost:3000
```

首屏是一段序章，点 **「跳过序章 ›」** 直接进入；顶部导航可在 **星海拾语 / 湖畔漂信 / 湖畔拾光** 三个场景之间切换。

### 3.6 停止

在终端按：

```text
Ctrl + C
```

一键演示模式使用临时内存数据库，关闭后数据会清空。

---

## 4. 页面怎么用

新版首页是「星语心声 · 四时」，进去后顶部是三个场景：

```text
星海拾语 / 湖畔漂信 / 湖畔拾光
```

### 4.1 星海拾语（匿名分享）

- 点星星可以翻看同学公开的心事（从后端实时拉取的，不是写死的示例），弹层里可以前后翻
- 可以写一条心事并公开点亮
- 公开星星只显示 10 天（从实际公开时间算起），超过期限会从星海消失并清理；尚未到时间的定时星星和私密手记不受影响
- 写的时候先由后端做情绪判定：危机表达会弹求助卡片、不会发出去；带手机号/挂人的内容会被拦下
- 鼠标向下滚进入观星、向上滚回湖畔；手机上滑或双击空白天空进入观星，双指或滚轮放大，放大后双击空白复位

### 4.2 湖畔漂信（寄信收信）

- 轻触纸船拆开的是**公共漂流池**里别的同学投的信，任何同校同学都可能捡到你投的纸船
- 每封信只能回一次，回过之后按钮变成「已回信」；回信会寄回原信作者
- 别人回信后，右上角「菜单」按钮上会出现**未读角标**，菜单里的「收到的信」能看到并标记已读
- 「寄出的信」是发件箱，能看到自己投出去的信

### 4.3 湖畔拾光（私密记录）

- 左右滑动切换月份，点日期打开日历
- 点长椅上的本子查看当天记录，空白日可以直接写
- 右页可以涂鸦收藏
- 光影随手记色调变化，天气是艺术效果

### 4.4 数据存在哪里

- 公开心事和纸信存在**服务端**，走 `/api/*`；换浏览器会变成新的匿名身份，看不到原来那些
- 手记正文在本机用密码加密后存入 localStorage 的 `seu.aurora.vault.v1`（PBKDF2-SHA256 + AES-256-GCM），服务端不保存；收藏、引导标记等仍存在 `seu.aurora.1`。首次进入要设密码，刷新或手动上锁后要解锁；密码忘记无法找回
- 唯一例外：心情色调留在「自动」时，正文会发给 `POST /api/analyze` 算一次情绪（只算不存）；不想发就手动选一个色调
- 不同文件地址和浏览器不保证共享；清理站点数据、换浏览器，手记就没了
- 心情色调来自后端识别或手选，以当天最后一篇记录为准

### 4.5 菜单

- 「减少动效 / 恢复动效」：关掉动效后直接切换画面
- 「重看序章」：重新播放开场那段序章
- 菜单底部会显示连接状态：「已连接校园信箱」表示后端通了；「连接不上校园信箱」就要去看后端有没有起
- 湖畔漂信场景里菜单多一个「收到的信」，带未读数

> 当前前端**已经接通后端**：星海拾语（公开心事 + 共鸣）和湖畔漂信（纸信 + 回信）都真的走 `/api/*`；
> 湖畔拾光（私密手记）只存在本机，只有当心情色调留在「自动」时会把正文发一次 `/api/analyze`（只算不存）。
> 公开内容别的同学真的看得到，**别写真实姓名、联系方式、具体的人**；手记虽然加密且不上传，但解锁后仍会显示在屏幕上，也一样不要写真实隐私。
> 接口契约见 [docs/FRONTEND-HANDOFF.md](docs/FRONTEND-HANDOFF.md)。


### 4.6 产品边界

- 公开池没有评论区
- 没有热度榜、点赞排名
- 只保留「我也有同感」
- 不做心理诊断
- 危机表达只展示支持卡片，不发布
- 不做匿名 ID 公开交换

---

## 5. 日常开发流程

### 5.1 开始前先拉最新代码

```bash
git switch main
git pull
```

如果依赖有变化：

```bash
npm ci
```

然后启动：

```bash
npm run dev:memory
```

### 5.2 建自己的分支

不要直接在 `main` 上改。

```bash
git switch -c feature/你的名字-功能
```

例如：

```bash
git switch -c feature/zhangsan-treehole-ui
```

### 5.3 修改并自测

至少跑：

```bash
npm run check
npm test
```

再打开页面走一遍相关功能。

### 5.4 提交

先看改了什么：

```bash
git status
git diff
```

再提交：

```bash
git add .
git commit -m "feat: 描述这次改动"
git push -u origin feature/你的名字-功能
```

### 5.5 发起 Pull Request

在 GitHub 页面点击 **Compare & pull request**，填写：

- 改了什么
- 怎么测试
- 截图（如果涉及 UI）

让仓库所有者合并到 `main`。

### 5.6 合并后更新本地

```bash
git switch main
git pull
```

---

## 6. Git 提交规范

推荐格式：

```text
feat: 新功能
fix: 修复问题
docs: 文档
test: 测试
chore: 配置/依赖
refactor: 重构
```

示例：

```text
feat: 增加预计时间发布
fix: 发布后回到天空视图
docs: 补充组员使用教程
```

### 设置提交身份

第一次使用 Git 时：

```bash
git config user.name "桃源餐厅结义 · 你的名字"
git config user.email "你的邮箱@example.com"
```

如果老师要求统一团队署名，可以统一写：

```bash
git config user.name "桃源餐厅结义"
git config user.email "2759914731@qq.com"
```

> 不要使用别人的姓名和邮箱。

---

## 7. 绝对不要提交

以下内容已在 `.gitignore` 中，但不要手动强加：

```text
node_modules/
.env
*.log
*.zip
tools/
coverage/
```

另外不要提交：

- 本地 MongoDB 数据
- 个人隐私、真实学生姓名、学号、手机号
- 大体积截图/视频
- 别人的 token、密码、代理配置
- `dist` 之外的构建产物

---

## 8. 常见问题

### 8.1 `node` 不是内部或外部命令

Node.js 没装好，或安装后没重启终端。安装 LTS，勾选 Add to PATH，重启终端。

### 8.2 `npm ci` 很慢

第一次安装依赖需要时间。  
如果网络慢，可以临时：

```bash
npm config set registry https://registry.npmmirror.com
npm ci
```

### 8.3 `EADDRINUSE :3000`

3000 端口被占用。修改 `.env`：

```dotenv
PORT=3001
```

重新启动，打开 `http://localhost:3001`。

### 8.4 页面能打开，但星海 / 漂信是空的、菜单说「连接不上校园信箱」

前端现在已经真的在调 `/api/*`，所以这多半是地址不对。确认访问的是：

```text
http://localhost:3000
```

不是前端的 5173 端口。前端独立运行时需要配置 CORS。

再看一眼 <http://localhost:3000/api/health>：返回 `db: "connected"` 就说明后端没问题。

### 8.5 浏览器不保存匿名 Cookie

本地 HTTP 调试时确认 `.env`：

```dotenv
COOKIE_SECURE=false
NODE_ENV=development
```

生产 HTTPS 才设 `true`。

### 8.6 `git pull` 冲突

不要直接 `git push -f`。  
先：

```bash
git status
```

把自己未提交的改动 `git stash` 或先提交，再拉取；解决不了就把冲突文件发群里。

### 8.7 GitHub 推送失败

- 确认自己已被仓库所有者邀请为 Collaborator
- 确认 GitHub 账号已登录
- 公司/学校网络可能需要代理
- 不要在教程里复制别人的 `127.0.0.1:10809` 代理配置，每台机器不同

### 8.8 关闭后数据没了

一键演示模式是内存数据库，正常。需要持久化时使用 Docker 或本机 MongoDB，见 `FRONTEND-SETUP.md` 第 11 节。

### 8.9 页面没有最新改动

- 确认 `git pull` 成功
- 重启 `npm run dev:memory`
- 浏览器 `Ctrl + F5` 强制刷新

---

## 9. 求助时发什么

不要只发“跑不起来”。把下面信息一起发：

```text
系统：Windows 11 / macOS 14 / Ubuntu 22.04
Node 版本：node -v
启动方式：npm run dev:memory / start-windows.bat
执行命令：...
完整报错：终端最后 20 行
git 状态：git status --short
页面地址：http://localhost:3000
```

最好附一张终端或页面截图。

---

## 10. 快速命令

```bash
# 第一次
git clone https://github.com/TJM0918/xingyu-xinsheng.git
cd xingyu-xinsheng
npm ci
cp .env.example .env
npm run dev:memory

# 日常
git switch main
git pull
npm ci
npm run dev:memory

# 开分支
git switch -c feature/你的名字-功能

# 提交
git add .
git commit -m "feat: 描述改动"
git push -u origin feature/你的名字-功能
```

Windows 如果使用仓库里的 PortableGit：

```powershell
tools\PortableGit\cmd\git.exe clone https://github.com/TJM0918/xingyu-xinsheng.git
```

> `tools/` 不会提交到仓库，只是本机的便携 Git；其他组员克隆后没有这个目录，需要自己安装 Git 或 GitHub Desktop。

---

## 11. 第一次启动验收清单

- [ ] `node -v` 有输出，版本 20.19+
- [ ] 已从 GitHub 克隆最新仓库
- [ ] `npm ci` 成功
- [ ] 已创建 `.env`
- [ ] `npm run dev:memory` 显示启动成功
- [ ] 浏览器能打开 <http://localhost:3000>
- [ ] 首屏点「跳过序章 ›」能进入
- [ ] 星海拾语 / 湖畔漂信 / 湖畔拾光 三个场景都能切换
- [ ] 菜单底部显示「已连接校园信箱」（说明前端真的连上了后端）
- [ ] 星海拾语里能看到同学公开的心事，能点开阅读；点「我也有同感」数字会变，再点一次收回
- [ ] 用两个浏览器（或一个无痕窗口）能互相看到对方发的心事
- [ ] 在湖畔漂信寄一封纸船，另一个浏览器能捡到并回信，你的菜单出现未读角标
- [ ] 能写一篇手记并保存，刷新页面后还在
- [ ] 换一个浏览器，手记就没了（因为它只在本机）
- [ ] 手记的「心情色调」留在「自动」，提交后详情里有「心情 · 焦虑」这类标签；手动选色调时不发请求
- [ ] 菜单里能切换「减少动效」
- [ ] 知道公开心事和纸信会真的发给同学，手记加密后只在本机且忘记密码无法找回，两处都不要写真实隐私
- [ ] 知道怎么停止（Ctrl+C）
- [ ] 知道一键模式是内存数据库，重启后心事和信会清空

---

## 12. 相关文档

- [README.md](README.md)：完整 API 与部署说明
- [FRONTEND-SETUP.md](FRONTEND-SETUP.md)：小白启动手册
- [docs/FRONTEND-HANDOFF.md](docs/FRONTEND-HANDOFF.md)：接口字段、任务拆分与验收
- [GIT-LOG.txt](GIT-LOG.txt)：提交记录索引

---

**最后一句：先 `git pull`，再启动；不要用旧压缩包，不要提交 `.env` 和 `node_modules`。**
