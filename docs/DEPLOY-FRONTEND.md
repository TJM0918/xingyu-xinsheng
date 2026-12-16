# 星语心声 Echo 前端（湖畔拾光）部署说明

> 本文件来自 `SEU-Echo-Deploy.zip` 内的 `DEPLOY.md`，随新版前端一起入库。

静态托管时，只将 `index.html` 放入站点的公开目录。不需要 npm 或 Python。

使用已有 Express 服务时，将 `index.html` 放在项目根目录，设置环境变量
`FRONTEND_FILE=./index.html`，重启服务。Docker 构建需将文件包含在镜像中并重新构建。
确认访问 `/` 和 `/index.html` 均展示新版，保留旧文件以便切回。

本版为前端演示，公开内容、共鸣及漂流信未连接后端。私人手记保存在浏览器本地，未加密。
请使用测试内容。

开发源码见 `seu-echo/`。在该目录运行 `python3 build.py` 后，将 `SEU-Echo.html`
复制为上级目录的 `index.html`。

---

## 回滚旧版星空页

旧版前端仍保留在仓库根目录：`52-完整体-大字(1).html`。把 `FRONTEND_FILE`
改回 `./52-完整体-大字(1).html` 并重新部署即可切回，无需改代码。

## 目录对照

| 路径 | 说明 |
|---|---|
| `index.html` | 构建产物，线上首页（服务端同源托管） |
| `seu-echo/layout.html` | 页面骨架，含金色校标 |
| `seu-echo/skin.css` `base.css` | 主题与基础样式 |
| `seu-echo/mobile.html` | 移动端片段 |
| `seu-echo/records.js` `extras.js` | 手记表单、本地存储与星色 |
| `seu-echo/lake.js` | 绘制、日历、收藏与交互 |
| `seu-echo/film.js` | 进入/离开「湖畔拾光」的分层动画 |
| `seu-echo/echo.js` | 倒影回信 |
| `seu-echo/scene.js` | 主画布、触摸与切换 |
| `seu-echo/lake0~3.webp` | 春夏秋冬背景，每张三个阶段 |
| `seu-echo/desk.webp` | 桌面（静置与握笔状态） |
| `seu-echo/night.webp` | 夜空图 |
