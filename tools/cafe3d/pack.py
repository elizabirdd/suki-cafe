"""Turns the renders into what the browser loads.  python pack.py <renders folder> <cut-outs folder> <repo>/src/scene/cafe"""
import sys, os, json, base64
import numpy as np
from PIL import Image
from grade import grade
src, cuts, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); views = {}
for f in os.listdir(out): os.remove(f'{out}/{f}')
HOME = {'board': 'room', 'links': 'room', 'menu': 'things', 'notepad': 'things', 'learn': 'things', 'pet': 'clean', 'tablet': 'tablet', 'door': 'door'}
for name in ('outside-wide', 'outside-tall', 'inside-wide', 'inside-tall'):
    d = f'{src}/{name}'; v = json.load(open(f'{d}/view.json')); gw, gh = v['grid']; layers = []; deep = {}
    for l in v['layers']:
        D = np.fromfile(f'{d}/{l}.depth', '<f4').reshape(gh + 1, gw + 1); deep[l] = D
        im = Image.alpha_composite(Image.open(f'{d}/{l}-shadow.png').convert('RGBA'), Image.open(f'{d}/{l}-photo.png').convert('RGBA')) if os.path.exists(f'{d}/{l}-photo.png') else Image.open(f'{d}/{l}.png').convert('RGBA')
        im = grade(im, l in ('clean', 'dirty')); W, H = im.size; a = np.asarray(im)[..., 3]; ys, xs = np.where(a > 6)
        if not len(xs): continue   # nothing of this layer is in view
        pad = 4; box = [max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + 1 + pad), min(H, ys.max() + 1 + pad)]
        im = im.crop(box); solid = a.min() == 255; (im.convert('RGB') if solid else im).save(f'{out}/{name}-{l}.webp', quality=86, method=6, alpha_quality=90)
        g = D[::2, ::2]; lo, hi = float(g.min()), float(g.max()); q = np.round((g - lo) / max(hi - lo, 1e-6) * 65535).astype('<u2')
        layers.append({'name': l, 'box': [round(box[0] / W, 5), round(box[1] / H, 5), round(box[2] / W, 5), round(box[3] / H, 5)], 'near': round(lo, 4), 'far': round(hi, 4), 'depth': base64.b64encode(q.tobytes()).decode()})
    spots = {}
    for k, b in v['boxes'].items():
        if HOME[k] in deep and (k == 'door' or name.startswith('inside')): cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; spots[k] = {'box': b, 'z': round(float(deep[HOME[k]][int(np.clip(cy, 0, 1) * gh), int(np.clip(cx, 0, 1) * gw)]), 3)}
    views[name] = {'fov': v['fov'], 'aspect': v['aspect'], 'grid': [gw // 2, gh // 2], 'layers': layers, 'spots': spots, 'quads': {k: q for k, q in v['quads'].items() if k == 'board' or name.startswith('inside')}}
json.dump(views, open(f'{out}/views.json', 'w'), separators=(',', ':'))
o = None
for l in ('room', 'lamps', 'bar', 'door', 'facade', 'props'): i = Image.open(f'{src}/outside-wide/{l}.png').convert('RGBA'); i = grade(i); o = i if o is None else Image.alpha_composite(o, i)
o.convert('RGB').resize((640, 400), 1).save(f'{out}/preview.webp', quality=82)
for k in ('clean', 'dirty'): grade(Image.open(f'{cuts}/{k}.png'), True).save(f'{out}/pet-{k}.webp', quality=90, method=6)
print(sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) // 1024, 'KB')
