# 星语心声 · 湖畔拾光

用浏览器打开 SEU-Echo.html，或由后端同源托管根目录的 index.html。三个场景：星海拾语（公开心事）、湖畔漂信（纸信漂流池）、湖畔拾光（私密手记）。校园场景为生成的艺术化原画。

星海拾语与湖畔漂信**已连接后端**：公开心事来自所有同学，纸信投进公共漂流池，任何同校同学都可能捡到并回信，回信寄回原信作者。私密手记在浏览器内用密码加密后保存到 localStorage（密文 `seu.aurora.vault.v1`，界面状态 `seu.aurora.1`），服务端不保存：首次进入要设置密码，刷新页面或手动上锁后要重新解锁；密码经 PBKDF2-SHA256 派生 AES-256-GCM 密钥，只留在页面内存，忘记密码无法找回。只有「心情色调 = 自动」时会把正文发给 `/api/analyze` 识别一次情绪（只算不存），手动选色调则完全不出网。不同文件地址和浏览器不保证共享，清理站点数据会丢失手记。书写时手部为静态素材渐入，正文预览和墨迹由界面更新。

CSP 见 layout.html 首行：`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'`。`connect-src` 是联网的前提，缺了它 fetch 会被浏览器直接拦掉。

## 开发

在源码目录运行 python3 build.py，无需依赖。它生成 SEU-Echo.html，并同时写入上级目录的 index.html（线上托管的就是这一份），不用再手工复制。

layout.html 含金色校标。lake0.webp 至 lake3.webp 按春夏秋冬排列，每张从上至下三个阶段。desk.webp 为静置与握笔状态。night.webp 为夜空图。

api.js 是与后端通信的全部逻辑：会话、发布、拉取、共鸣、信箱，以及错误码到提示或危机卡片的映射。records.js 管理文本与表单，vault.js 负责手记密码加密与解锁，extras.js 管理本地存储和星色，lake.js 管理绘制、日历、收藏和交互，scene.js 控制主画布、触摸、切换。

构建顺序由 build.py 决定：api.js → records.js → vault.js → extras.js → lake.js → echo.js → film.js → scene.js。新文件必须拼进这个序列，且放在它依赖的定义之后调用。

film.js 控制进入和离开湖畔拾光的分层动画。复用上一幕快照，用合成层移动桌面和背景。进入 1540ms，离开 1160ms。减少动效时直接切换。

echo.js 控制倒影回信与「我也有同感」。共鸣会真的记到后端，普通模式 2.16 秒，全屏观星 1.46 秒。选择减少动效会直接切换伴星。
