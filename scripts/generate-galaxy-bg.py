#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「星语心声 · 星海」的银河背景图。

做法：把前端里的内页（APP_DOC）抠出来，注入"只留背景层"的样式和时间冻结脚本，
再用无头浏览器（Chrome）渲染一帧，最后导成 PNG / JPG。

这样出来的图**就是项目自己的星空**，不是另画一张：

- 远景星云 = 前端那段 WebGL 片元着色器（fbm + 域扭曲 + 呼吸）
- 银河带   = `buildBand()`：斜穿的软光带 + 2600 颗尘埃星（种子 mulberry32(1337)）
- 行星弧   = `buildPlanet()` / `drawPlanet()`：右上角那一大颗暗行星 + 晨昏线
- 中景星云核 = `buildMidClouds()`，前景浮尘 = `buildBokeh()`
- 扫描线/网格 = `#holo`，暗角 = `.vignette`，玻璃高光 = `.glass`，颗粒 = `.grain`

用法：

    python scripts/generate-galaxy-bg.py                      # 默认 2560x1440
    python scripts/generate-galaxy-bg.py --width 1920 --height 1080 --jpeg
    python scripts/generate-galaxy-bg.py --chrome "C:/path/to/chrome.exe"

依赖：Python 3 + 本机装有 Chrome/Edge。
"""

from __future__ import annotations

import argparse
import glob
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "52-完整体-大字(1).html")

# 呼吸相位：u_btime = 4.8s 时星云最亮（前端是 12 秒一个周期）
DEFAULT_BREATH = 4.8

# 无头浏览器的窗口会比视口大一圈（这里实测 16 x 95），补上再裁回来
WIN_FRAME_W, WIN_FRAME_H = 16, 95

HIDE_UI_CSS = """
<style>
/* ---- 只保留背景层：整页藏起来，再把背景这几层放出来 ---- */
html, body { visibility: hidden !important; background: #04050c !important; }
#nebula, #fx3d, #space, .glass, .vignette, .grain, #holo {
  visibility: visible !important;
}
</style>
"""

FREEZE_JS = """
<script>
/* ---- 冻结动画时间：只渲染几帧就停，避免无头浏览器把整段动画跑一遍 ---- */
(function () {
  var MAX_FRAMES = __FRAMES__;
  var raf = window.requestAnimationFrame.bind(window);
  var n = 0;
  window.requestAnimationFrame = function (cb) {
    if (n >= MAX_FRAMES) return 0;
    n++;
    return raf(function (ts) { cb(ts); });
  };
})();
</script>
"""

# 让星云停在一个确定的状态上：呼吸最亮的那一刻（u_btime = 4.8s）
UNIFORM_PATCH_OLD = """      gl.uniform1f(uTime, t);
      gl.uniform1f(uBTime, breathClock);"""
UNIFORM_PATCH_NEW = """      gl.uniform1f(uTime, __UTIME__);
      gl.uniform1f(uBTime, __UBTIME__);"""

# 字体加载完后前端会再 resize() 一次，而 resize 会把 2D 画布清空。
# 那时候动画已经停了（我们只让它跑几帧），画布就再也画不回来 —— 星星会全部消失。
# 所以这里把那次 resize 改成"重画一帧"。
RESIZE_PATCH_OLD = "document.fonts.ready.then(() => { resize(); });"
RESIZE_PATCH_NEW = """document.fonts.ready.then(() => {
      resize();
      if (window.__redraw) window.__redraw();
    });"""

# 把重画入口暴露出来（在同一个闭包里，外部拿不到 frame）
REDRAW_PATCH_OLD = """  /* ============================================================
     7) 交互
     ============================================================ */"""
REDRAW_PATCH_NEW = """  window.__redraw = function () { try { frame(performance.now()); } catch (e) {} };

  /* ============================================================
     7) 交互
     ============================================================ */"""


def extract_app_doc() -> str:
    """从外壳页里抠出内页 APP_DOC（模板字符串），并还原其中的转义。"""
    with open(APP, "r", encoding="utf-8") as f:
        html = f.read()

    start = html.find("const APP_DOC = `")
    if start < 0:
        raise SystemExit("没找到 APP_DOC")
    start = html.index("`", start) + 1
    tail = html.index("const fade = document.getElementById", start)
    end = html.rindex("`;", start, tail)

    doc = html[start:end]
    doc = doc.replace("\\\\", "\x00BS\x00")
    doc = doc.replace("\\/", "/")
    doc = doc.replace("\\`", "`")
    doc = doc.replace("\x00BS\x00", "\\")
    return doc


def find_chrome(explicit: str | None) -> str:
    if explicit:
        return explicit
    env = os.environ.get("CHROME_PATH")
    if env and os.path.exists(env):
        return env
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "google-chrome",
        "chromium",
        "microsoft-edge",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    for name in ("chrome", "google-chrome", "chromium", "msedge", "microsoft-edge"):
        found = shutil.which(name)
        if found:
            return found
    hits = glob.glob("/Applications/*Chrome*.app/Contents/MacOS/*")
    if hits:
        return hits[0]
    raise SystemExit("找不到 Chrome/Edge，请用 --chrome 指定路径")


def render(doc_html: str, width: int, height: int, breath: float, chrome: str,
           out_png: str, frames: int = 6) -> None:
    doc = doc_html.replace(UNIFORM_PATCH_OLD,
                           UNIFORM_PATCH_NEW.replace("__UTIME__", repr(breath))
                           .replace("__UBTIME__", repr(breath)))
    if UNIFORM_PATCH_OLD not in doc_html:
        print("[提示] 没找到着色器 uniform 的位置，星云将停在动画起始状态")

    for old, new, name in ((REDRAW_PATCH_OLD, REDRAW_PATCH_NEW, "重画入口"),
                           (RESIZE_PATCH_OLD, RESIZE_PATCH_NEW, "字体后的 resize")):
        if old in doc:
            doc = doc.replace(old, new, 1)
        else:
            print(f"[提示] 没找到{name}的补丁位置，星星可能不完整")

    inject = (HIDE_UI_CSS
              + FREEZE_JS.replace("__FRAMES__", str(frames))
              + "</head>")
    page = doc.replace("</head>", inject, 1)
    if "<head>" not in page:
        page = inject + page

    tmpdir = tempfile.mkdtemp(prefix="xy-galaxy-")
    try:
        page_path = os.path.join(tmpdir, "sky.html")
        with open(page_path, "w", encoding="utf-8") as f:
            f.write(page)

        url = "file:///" + page_path.replace("\\", "/")
        cmd = [
            chrome,
            "--headless=new",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            "--window-size=%d,%d" % (width + WIN_FRAME_W, height + WIN_FRAME_H),
            "--virtual-time-budget=20000",
            "--screenshot=" + out_png,
            url,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if not os.path.exists(out_png):
            sys.stderr.write(res.stdout + "\n" + res.stderr + "\n")
            raise SystemExit("浏览器没有产出截图")

        # 裁回视口大小
        from PIL import Image
        img = Image.open(out_png)
        if img.size != (width, height):
            img = img.crop((0, 0, width, height))
            img.save(out_png)
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="生成星语心声 · 星海的银河背景图")
    ap.add_argument("--width", type=int, default=2560)
    ap.add_argument("--height", type=int, default=1440)
    ap.add_argument("--breath", type=float, default=DEFAULT_BREATH,
                    help="冻结在呼吸周期的哪一刻（4.8 = 最亮）")
    ap.add_argument("--out", default=os.path.join(ROOT, "assets", "galaxy-bg.png"))
    ap.add_argument("--chrome", default=None, help="Chrome/Edge 可执行文件路径")
    ap.add_argument("--jpeg", action="store_true", help="额外导出一份 JPG")
    ap.add_argument("--jpeg-quality", type=int, default=92)
    args = ap.parse_args(argv)

    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)

    chrome = find_chrome(args.chrome)
    print(f"[渲染] {args.width}x{args.height}  breath={args.breath}s")
    print(f"[渲染] {chrome}")

    doc = extract_app_doc()
    render(doc, args.width, args.height, args.breath, chrome, out)

    size = os.path.getsize(out) / 1024.0
    print(f"[完成] {out}  {size:.0f} KB")

    if args.jpeg:
        from PIL import Image
        jpg = os.path.splitext(out)[0] + ".jpg"
        Image.open(out).convert("RGB").save(
            jpg, quality=args.jpeg_quality, optimize=True, progressive=True)
        print(f"[完成] {jpg}  {os.path.getsize(jpg) / 1024.0:.0f} KB")

    return 0


if __name__ == "__main__":
    sys.exit(main())
