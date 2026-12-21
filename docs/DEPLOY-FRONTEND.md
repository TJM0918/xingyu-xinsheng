# 星语心声 Echo 前端（湖畔拾光）部署说明

> 本文件来自 `SEU-Echo-Deploy.zip` 内的 `DEPLOY.md`，随新版前端一起入库。

首页已经接通后端：星海拾语（公开心事）与湖畔漂信（纸信）都会调用 `/api/*`，靠同源 Cookie 携带匿名身份；湖畔拾光（私密手记）存在浏览器本地、服务端不保存（只有「心情色调 = 自动」时会发一次 `POST /api/analyze` 做识别，只算不存）。所以**推荐同源部署**（页面和后端同一个域名 / 端口），否则要额外配 `CORS_ORIGINS` 和 `X-Anonymous-Id`。

使用已有 Express 服务时，将 `index.html` 放在项目根目录，设置环境变量
`FRONTEND_FILE=./index.html`，重启服务。Docker 构建需将文件包含在镜像中并重新构建。
确认访问 `/` 和 `/index.html` 均展示新版。

如果只做**纯静态托管**（只把 `index.html` 丢到站点公开目录），页面能打开，但接口调不到：星海和漂信会是空的，菜单底部提示「连接不上校园信箱 · 请检查网络后刷新」。要真正能用，得让它跟后端同源。

私密手记在浏览器内用密码加密后保存到 localStorage（密文 `seu.aurora.vault.v1`，非敏感界面状态 `seu.aurora.1`），不落库；首次进入要设置密码，刷新页面或手动上锁后要重新解锁，密码忘记无法找回。心情色调选「自动」时会把正文发给 `/api/analyze` 算一次情绪（返回 `persisted: false`，请求日志不记正文）；手动选色调则完全不出网。公开心事和纸信会真的发给同校同学看，演示时也不要写真实隐私。

开发源码见 `seu-echo/`。在该目录运行 `python3 build.py` 即可：它会生成 `seu-echo/SEU-Echo.html`，**同时**写好仓库根目录的 `index.html`，不用再手工复制。

页面自带 CSP，定义在 `seu-echo/layout.html` 里（`default-src 'none'`、`connect-src 'self'`、`img-src data:`、`script-src`/`style-src 'unsafe-inline'`），同源部署不用改。如果页面和 API 不在同一个域名 / 端口，**改 `layout.html` 后重新运行 `python3 seu-echo/build.py`**（直接改 `index.html` 会被下一次构建覆盖），把 API 地址加进 `connect-src`，否则 `fetch` 会被浏览器直接拦掉。

---

## 目录对照

| 路径 | 说明 |
|---|---|
| `index.html` | 构建产物，线上首页（服务端同源托管） |
| `seu-echo/layout.html` | 页面骨架，含金色校标 |
| `seu-echo/skin.css` `base.css` | 主题与基础样式 |
| `seu-echo/mobile.html` | 移动端片段 |
| `seu-echo/api.js` | 统一 API 客户端：匿名会话、心事 / 信箱接口、错误码 → 提示与危机卡片 |
| `seu-echo/records.js` `extras.js` | 手记表单、本地存储与星色 |
| `seu-echo/lake.js` | 绘制、日历、收藏与交互 |
| `seu-echo/film.js` | 进入/离开「湖畔拾光」的分层动画 |
| `seu-echo/echo.js` | 倒影回信 |
| `seu-echo/scene.js` | 主画布、触摸与切换 |
| `seu-echo/build.py` | 打包脚本，同时输出 `SEU-Echo.html` 与根目录 `index.html` |
| `seu-echo/lake0~3.webp` | 春夏秋冬背景，每张三个阶段 |
| `seu-echo/desk.webp` | 桌面（静置与握笔状态） |
| `seu-echo/night.webp` | 夜空图 |
