"""Give a video project the channel's own pair: python3 duo/install.py <project folder>
Copies duo.js in and hooks it into characters.js (CAST + drawChar) and parts/set.part.js (colour under the set lights). Safe to run twice."""
import os, shutil, sys
here, d = os.path.dirname(os.path.abspath(__file__)), sys.argv[1]
def hook(f, old, new):
    p = os.path.join(d, f); s = open(p).read()
    if new in s: return
    assert s.count(old) == 1, f'{f}: expected exactly one "{old[:50]}"'
    open(p, 'w').write(s.replace(old, new))
shutil.copy(os.path.join(here, 'duo.js'), d)
hook('characters.js', "import { hash } from './lib.js';", "import { hash } from './lib.js';\nimport { DUO, drawDuo } from './duo.js';")
hook('characters.js', 'export const CAST = {', 'export const CAST = { ...DUO,')
hook('characters.js', 'export function drawChar(c, s, p) {', 'export function drawChar(c, s, p) {\n  if (s.duo) return drawDuo(c, s, p);')
hook('characters.js', '\nfunction drawProp(', '\nexport function drawProp(')
hook('parts/set.part.js', '  const g = new THREE.Group(); g.visible = false; scene.add(g); const plane', '  if (S.duo) { m.color.setRGB(0.62, 0.47, 0.5); m.emissiveIntensity = 0.12; }      // the set lights wash the skin tones out otherwise\n  const g = new THREE.Group(); g.visible = false; scene.add(g); const plane')
print('installed in', d, '- cast ids: him, himKnit, himShirt, himSuit, himWork, himSpy, himWed, himPj, her, herKnit, herHood, herWork, herFloral, herGown, herSuit, herWed, herPj')
