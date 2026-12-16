"""Bundle the offline experience with Python 3. No server required."""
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
    'FIT_DATA': read('records.js'),
    'SCENE_JS': read('extras.js')+'\n'+read('lake.js').replace('PLATES',str([b64encode((root/f'lake{i}.webp').read_bytes()).decode() for i in range(4)]+[b64encode((root/'desk.webp').read_bytes()).decode()]))+'\n'+read('echo.js')+'\n'+read('film.js')+'\n'+read('scene.js'),
    'NIGHT_DATA': b64encode((root/'night.webp').read_bytes()).decode()
}
for key, value in parts.items():
    assert page.count(key) == 1
    page = page.replace(key, value)
(root/'SEU-Echo.html').write_text(page, encoding='utf-8')
