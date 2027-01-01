"""Turns the renders into what the browser loads.  python pack.py <renders folder> <cut-outs folder> <repo>/src/scene/cafe"""
import sys, os, json, base64
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageFilter
from grade import grade
src, cuts, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); views = {}
for f in os.listdir(out): os.remove(f'{out}/{f}')
HOME = {'board': 'room', 'links': 'room', 'menu': 'things', 'notepad': 'things', 'learn': 'things', 'pet': 'clean', 'tablet': 'tablet', 'door': 'door'}
for name in ('outside-wide', 'outside-tall', 'inside-wide', 'inside-tall'):
    d = f'{src}/{name}'; v = json.load(open(f'{d}/view.json')); gw, gh = v['grid']; layers = []; deep = {}
    for l in v['layers']:
        D = np.fromfile(f'{d}/{l}.depth', '<f4').reshape(gh + 1, gw + 1); deep[l] = D
        im = Image.alpha_composite(Image.open(f'{d}/{l}-shadow.png').convert('RGBA'), Image.open(f'{d}/{l}-photo.png').convert('RGBA')) if os.path.exists(f'{d}/{l}-photo.png') else Image.open(f'{d}/{l}.png').convert('RGBA')
        pet = l in ('clean', 'dirty')
        if pet:   # darken the wood right under the paws and belly, where the two touch
            a = np.asarray(Image.open(f'{d}/{l}-photo.png').convert('RGBA'), np.float32)[..., 3] / 255; k = a.shape[1] / (2400 if "wide" in name else 1260); low = lambda s, b: nd.gaussian_filter(nd.shift(a, (s * k, 0), order=1), b * k); touch = np.clip(low(5, 2.5) * .55 + low(11, 8) * .35, 0, .8); under = np.zeros((*a.shape, 4), np.uint8); under[..., :3] = (34, 24, 18); under[..., 3] = touch * 255
            im = Image.alpha_composite(Image.alpha_composite(Image.open(f'{d}/{l}-shadow.png').convert('RGBA'), Image.fromarray(under)), Image.open(f'{d}/{l}-photo.png').convert('RGBA'))
        im = grade(im, pet)
        if l == 'bar' and v.get('pet'):   # seen from the street, the pet is laid back in with its own colours
            x0, y0, x1, y1 = (round(q * s) for q, s in zip(v['pet'], im.size * 2)); dog = Image.open(f'{cuts}/clean.png').convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS); px = np.asarray(dog).copy(); h, w = px.shape[:2]
            # the street looks along the counter almost level, so the far paws come down to the same line as the near ones
            low = np.array([max(np.where(px[:, x, 3] > 128)[0], default=0) for x in range(w)], float); ok = low > h * .72; low = nd.gaussian_filter1d(nd.maximum_filter1d(np.interp(np.arange(w), np.where(ok)[0], low[ok]), w // 9), w / 16)
            for x in range(w): px[:, x] = px[:, x] if h - 1 - low[x] < 1 else np.concatenate([np.zeros((k := int((h - 1 - low[x]) * .85), 4), np.uint8), px[:h - k, x]])
            dog = Image.fromarray(px); touch = Image.new('RGBA', im.size); touch.paste((34, 24, 18, 120), (x0, y0 + round(h * .025)), dog.getchannel('A').point(lambda a: a // 2)); im = Image.alpha_composite(im, touch.filter(ImageFilter.GaussianBlur(h * .012))); im.alpha_composite(dog, (x0, y0))
        W, H = im.size; a = np.asarray(im)[..., 3]; ys, xs = np.where(a > 6)
        if not len(xs): continue   # nothing of this layer is in view
        pad = 4; box = [max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + 1 + pad), min(H, ys.max() + 1 + pad)]
        im = im.crop(box); solid = a.min() == 255; (im.convert('RGB') if solid else im).save(f'{out}/{name}-{l}.webp', quality=92 if pet else 86, method=6, alpha_quality=95)
        g = D[::2, ::2]; lo, hi = float(g.min()), float(g.max()); q = np.round((g - lo) / max(hi - lo, 1e-6) * 65535).astype('<u2')
        layers.append({'name': l, 'box': [round(box[0] / W, 5), round(box[1] / H, 5), round(box[2] / W, 5), round(box[3] / H, 5)], 'near': round(lo, 4), 'far': round(hi, 4), 'depth': base64.b64encode(q.tobytes()).decode()})
    spots = {}
    for k, b in v['boxes'].items():
        if HOME[k] in deep and (k == 'door' or name.startswith('inside')): cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; spots[k] = {'box': b, 'z': round(float(deep[HOME[k]][int(np.clip(cy, 0, 1) * gh), int(np.clip(cx, 0, 1) * gw)]), 3)}
    views[name] = {'fov': v['fov'], 'aspect': v['aspect'], 'grid': [gw // 2, gh // 2], 'layers': layers, 'spots': spots, 'quads': {k: q for k, q in v['quads'].items() if k != 'notepad' or name.startswith('inside')}}
json.dump(views, open(f'{out}/views.json', 'w'), separators=(',', ':'))
o = None
for l in ('room', 'lamps', 'bar', 'door', 'facade', 'props'): i = Image.open(f'{src}/outside-wide/{l}.png').convert('RGBA'); i = grade(i); o = i if o is None else Image.alpha_composite(o, i)
o.convert('RGB').resize((640, 400), 1).save(f'{out}/preview.webp', quality=82)
for k in ('clean', 'dirty'): grade(Image.open(f'{cuts}/{k}.png'), True).save(f'{out}/pet-{k}.webp', quality=90, method=6)
print(sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) // 1024, 'KB')
