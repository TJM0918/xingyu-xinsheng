"""Bundle the frontend into one HTML file with Python 3."""
from pathlib import Path
from base64 import b64encode
root = Path(__file__).resolve().parent
def read(name):
    return (root / name).read_text(encoding='utf-8')
page = read('layout.html')
parts = {
    'SKIN': read('skin.css'),
    'FIT_CSS': '<style>' + read('base.css') + '</style>',
    'MOBILE': read('mobile.html'),
    'FIT_DATA': read('api.js')+'\n'+read('records.js')+'\n'+read('vault.js'),
    'SCENE_JS': read('extras.js')+'\n'+read('lake.js').replace('PLATES',str([b64encode((root/f'lake{i}.webp').read_bytes()).decode() for i in range(4)]+[b64encode((root/'desk.webp').read_bytes()).decode()]))+'\n'+read('echo.js')+'\n'+read('film.js')+'\n'+read('scene.js'),
    'NIGHT_DATA': b64encode((root/'night.webp').read_bytes()).decode()
}
for key, value in parts.items():
    assert page.count(key) == 1
    page = page.replace(key, value)
# 固定 LF：仓库 .gitattributes 对 *.html 也是 eol=lf，避免 Windows 上写成 CRLF
(root/'SEU-Echo.html').write_text(page, encoding='utf-8', newline='\n')
# 同时更新上级目录的 index.html，省掉一次手工复制
(root.parent/'index.html').write_text(page, encoding='utf-8', newline='\n')
