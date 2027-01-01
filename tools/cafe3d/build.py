"""The café as a real 3D model, built in code and ray traced with Blender's Cycles.

  python build.py <view> <shape> <prints folder> <out folder> [scale] [samples] [layers]
  view: outside | inside      shape: wide | tall      scale: 1 is full size      layers: comma list, default all

Each view is saved as a few see-through layers with their depth, so the browser can move the camera for real.
Needs: pip install bpy numpy scipy pillow
"""
import sys, math, json, os
import bpy, numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage as nd

VIEW, SHAPE, PRINTS, OUT = sys.argv[1:5]
SCALE = float(sys.argv[5]) if len(sys.argv) > 5 else 1
SPP = int(sys.argv[6]) if len(sys.argv) > 6 else 160
ONLY = sys.argv[7].split(',') if len(sys.argv) > 7 else None
TALL = SHAPE == 'tall'
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
rng = np.random.default_rng(7)
LAYER = 'room'

# ---------- materials ----------
def rgb(h, k=1):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) * k for x in c) + (1,)

class M:
    """Small helper for wiring shader nodes."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True
        s.t = s.m.node_tree; s.t.nodes.clear()
        s.out = s.n('ShaderNodeOutputMaterial'); s.p = s.n('ShaderNodeBsdfPrincipled')
        s.l(s.p, 'BSDF', s.out, 'Surface')
    def n(s, kind, **kw):
        x = s.t.nodes.new(kind)
        for k, v in kw.items():
            if k.startswith('_'): x.inputs[k[1:].replace('_', ' ')].default_value = v
            else: setattr(x, k, v)
        return x
    def l(s, a, ao, b, bi): s.t.links.new(a.outputs[ao], b.inputs[bi])
    def set(s, **kw):
        for k, v in kw.items(): s.p.inputs[k.replace('_', ' ')].default_value = v
        return s
    def coords(s, scale=(1, 1, 1), rot=(0, 0, 0), shift=True):
        c = s.n('ShaderNodeTexCoord'); mp = s.n('ShaderNodeMapping', _Scale=scale, _Rotation=rot); s.l(c, 'Object', mp, 'Vector')
        if shift:
            o = s.n('ShaderNodeObjectInfo'); k = s.n('ShaderNodeVectorMath', operation='SCALE'); cb = s.n('ShaderNodeCombineXYZ')
            for a in 'XYZ': s.l(o, 'Random', cb, a)
            s.l(cb, 'Vector', k, 0); k.inputs['Scale'].default_value = 37; s.l(k, 'Vector', mp, 'Location')
        return mp
    def ramp(s, src, out, stops):
        r = s.n('ShaderNodeValToRGB'); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = c if len(c) == 4 else (*c, 1)
        s.l(src, out, r, 'Fac'); return r
    def bump(s, src, out, strength, dist=.01, chain=None):
        b = s.n('ShaderNodeBump', _Strength=strength, _Distance=dist); s.l(src, out, b, 'Height')
        if chain: s.l(chain, 'Normal', b, 'Normal')
        s.l(b, 'Normal', s.p, 'Normal'); return b

def wood(name, dark, mid, light, axis='X', rough=.5, coat=0., vary=.35):
    m = M(name); long = {'X': (1.2, 16, 16), 'Y': (16, 1.2, 16), 'Z': (16, 16, 1.2)}[axis]
    c = m.coords(long)
    warp = m.n('ShaderNodeTexNoise', _Scale=.8, _Detail=3.); m.l(c, 'Vector', warp, 'Vector')
    mixv = m.n('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); mixv.inputs[1].default_value = (1.6, 1.6, 1.6)
    m.l(warp, 'Color', mixv, 0); m.l(c, 'Vector', mixv, 2)
    grain = m.n('ShaderNodeTexNoise', _Scale=1.1, _Detail=8., _Roughness=.62, _Distortion=.5); m.l(mixv, 'Vector', grain, 'Vector')
    r = m.ramp(grain, 'Fac', [(.3, rgb(dark)), (.5, rgb(mid)), (.7, rgb(light))])
    c2 = m.coords(tuple(x * 9 for x in long)); pore = m.n('ShaderNodeTexNoise', _Scale=1., _Detail=4.); m.l(c2, 'Vector', pore, 'Vector')
    pr = m.ramp(pore, 'Fac', [(.33, (.55, .5, .45)), (.5, (1, 1, 1))])
    mul = m.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mul.inputs['Factor'].default_value = .65
    m.t.links.new(r.outputs['Color'], mul.inputs[6]); m.t.links.new(pr.outputs['Color'], mul.inputs[7])
    o = m.n('ShaderNodeObjectInfo'); mr = m.n('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 1 - vary; mr.inputs['To Max'].default_value = 1 + vary * .4; m.l(o, 'Random', mr, 'Value')
    hs = m.n('ShaderNodeHueSaturation'); m.t.links.new(mul.outputs[2], hs.inputs['Color']); m.l(mr, 'Result', hs, 'Value')
    m.l(hs, 'Color', m.p, 'Base Color')
    rr = m.n('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough - .12; rr.inputs['To Max'].default_value = rough + .2; m.l(grain, 'Fac', rr, 'Value'); m.l(rr, 'Result', m.p, 'Roughness')
    b = m.bump(grain, 'Fac', .25, .004); m.bump(pore, 'Fac', .25, .002, b)
    m.set(Coat_Weight=coat, Coat_Roughness=.18)
    return m.m

def stone(name, a, b, scale=3., rough=.85, bump=.35, stain=.5):
    m = M(name); c = m.coords((scale,) * 3, shift=False)
    n1 = m.n('ShaderNodeTexNoise', _Scale=.7, _Detail=9., _Roughness=.68); m.l(c, 'Vector', n1, 'Vector')
    n2 = m.n('ShaderNodeTexNoise', _Scale=30., _Detail=6., _Roughness=.7); m.l(c, 'Vector', n2, 'Vector')
    drip = m.coords((2.2, 2.2, .22), shift=False); n3 = m.n('ShaderNodeTexNoise', _Scale=1.6, _Detail=7., _Roughness=.65); m.l(drip, 'Vector', n3, 'Vector')
    r = m.ramp(n1, 'Fac', [(.32, rgb(a)), (.68, rgb(b))])
    r2 = m.ramp(n3, 'Fac', [(.36, (1 - stain,) * 3), (.58, (1, 1, 1))])
    r3 = m.ramp(n2, 'Fac', [(.3, (.72, .72, .72)), (.6, (1.0, 1.0, 1.0))])
    x = m.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); x.inputs['Factor'].default_value = 1; y = m.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); y.inputs['Factor'].default_value = .8
    L = m.t.links; L.new(r.outputs['Color'], x.inputs[6]); L.new(r2.outputs['Color'], x.inputs[7]); L.new(x.outputs[2], y.inputs[6]); L.new(r3.outputs['Color'], y.inputs[7]); L.new(y.outputs[2], m.p.inputs['Base Color'])
    b = m.bump(n1, 'Fac', bump, .02); m.bump(n2, 'Fac', bump, .004, b); m.set(Roughness=rough)
    return m.m

def tiles(name, col, grout, w=.06, h=.2, gap=.0022, rough=.22, axis='XZ', offset=0., bump=1.):
    m = M(name); c = m.n('ShaderNodeTexCoord'); sp = m.n('ShaderNodeSeparateXYZ'); cb = m.n('ShaderNodeCombineXYZ')
    m.l(c, 'Object', sp, 'Vector'); m.l(sp, axis[0], cb, 'X'); m.l(sp, axis[1], cb, 'Y')
    br = m.n('ShaderNodeTexBrick', offset=offset, _Color1=(1, 1, 1, 1), _Color2=(.86, .85, .83, 1), _Mortar=(0, 0, 0, 1), _Scale=1., _Mortar_Size=gap, _Mortar_Smooth=.3, _Brick_Width=w, _Row_Height=h, _Bias=0.)
    m.l(cb, 'Vector', br, 'Vector')
    mx = m.n('ShaderNodeMix', data_type='RGBA'); tint = m.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs['Factor'].default_value = 1
    L = m.t.links; tint.inputs[6].default_value = rgb(col); L.new(br.outputs['Color'], tint.inputs[7]); L.new(br.outputs['Fac'], mx.inputs['Factor']); L.new(tint.outputs[2], mx.inputs[6]); mx.inputs[7].default_value = rgb(grout); L.new(mx.outputs[2], m.p.inputs['Base Color'])
    nz = m.n('ShaderNodeTexNoise', _Scale=7., _Detail=3.); L.new(c.outputs['Object'], nz.inputs['Vector'])
    rr = m.n('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough; rr.inputs['To Max'].default_value = .9; L.new(br.outputs['Fac'], rr.inputs['Value']); L.new(rr.outputs['Result'], m.p.inputs['Roughness'])
    inv = m.n('ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; L.new(br.outputs['Fac'], inv.inputs[1])
    b = m.bump(nz, 'Fac', .06, .02); m.bump(inv, 'Value', .6 * bump, .003, b)
    return m.m

def plain(name, col, rough=.5, metal=0., bump=0., scale=60., coat=0., trans=0.):
    m = M(name); m.set(Base_Color=rgb(col), Roughness=rough, Metallic=metal, Coat_Weight=coat, Transmission_Weight=trans)
    if bump:
        c = m.coords((scale,) * 3); n = m.n('ShaderNodeTexNoise', _Scale=1., _Detail=5.); m.l(c, 'Vector', n, 'Vector'); m.bump(n, 'Fac', bump, .004)
    return m.m

def cloth(name, col, image=None, trans=.35):
    m = M(name); uv = m.n('ShaderNodeTexCoord')
    base = m.n('ShaderNodeRGB'); base.outputs[0].default_value = rgb(col)
    src = base.outputs[0]
    if image:
        im = m.n('ShaderNodeTexImage', image=bpy.data.images.load(image), extension='CLIP'); m.l(uv, 'UV', im, 'Vector')
        mx = m.n('ShaderNodeMix', data_type='RGBA'); al = m.n('ShaderNodeMath', operation='MULTIPLY'); al.inputs[1].default_value = .88
        m.l(im, 'Alpha', al, 0); m.t.links.new(al.outputs[0], mx.inputs['Factor']); m.t.links.new(src, mx.inputs[6]); m.t.links.new(im.outputs['Color'], mx.inputs[7]); src = mx.outputs[2]
    m.t.links.new(src, m.p.inputs['Base Color'])
    c = m.coords((1, 1, 1), shift=False); w1 = m.n('ShaderNodeTexWave', bands_direction='X', _Scale=130., _Distortion=1.5, _Detail=2.); w2 = m.n('ShaderNodeTexWave', bands_direction='Z', _Scale=130., _Distortion=1.5, _Detail=2.)
    m.l(c, 'Vector', w1, 'Vector'); m.l(c, 'Vector', w2, 'Vector'); b = m.bump(w1, 'Fac', .12, .002); b2 = m.bump(w2, 'Fac', .12, .002, b)
    big = m.n('ShaderNodeTexNoise', _Scale=7., _Detail=5.); m.l(c, 'Vector', big, 'Vector'); m.bump(big, 'Fac', .25, .02, b2)
    tr = m.n('ShaderNodeBsdfTranslucent'); m.t.links.new(src, tr.inputs['Color']); mix = m.n('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = trans
    m.l(m.p, 'BSDF', mix, 1); m.l(tr, 'BSDF', mix, 2); m.l(mix, 'Shader', m.out, 'Surface'); m.set(Roughness=.95, Sheen_Weight=.25)
    return m.m

def glass(name, tint='#ffffff', strength=1.):
    m = M(name); t = m.n('ShaderNodeBsdfTransparent', _Color=rgb(tint)); g = m.n('ShaderNodeBsdfGlossy', _Roughness=.015); f = m.n('ShaderNodeFresnel', _IOR=1.45)
    k = m.n('ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = strength; m.l(f, 'Fac', k, 0); lp = m.n('ShaderNodeLightPath'); sh = m.n('ShaderNodeMath', operation='SUBTRACT'); sh.inputs[0].default_value = 1; m.l(lp, 'Is Shadow Ray', sh, 1)
    kk = m.n('ShaderNodeMath', operation='MULTIPLY'); m.l(k, 'Value', kk, 0); m.l(sh, 'Value', kk, 1)
    mix = m.n('ShaderNodeMixShader'); m.l(kk, 'Value', mix, 'Fac'); m.l(t, 'BSDF', mix, 1); m.l(g, 'BSDF', mix, 2); m.l(mix, 'Shader', m.out, 'Surface'); return m.m

def glow(name, col, k):
    m = M(name); m.set(Emission_Color=rgb(col), Emission_Strength=k, Base_Color=rgb(col)); return m.m

def picture(name, path, rough=.8):
    m = M(name); uv = m.n('ShaderNodeTexCoord'); im = m.n('ShaderNodeTexImage', image=bpy.data.images.load(path)); m.l(uv, 'UV', im, 'Vector'); m.l(im, 'Color', m.p, 'Base Color'); m.set(Roughness=rough); return m.m

cedar = dict(dark='#6b4125', mid='#966239', light='#b98353')
W = {a: wood('cedar' + a, **cedar, axis=a) for a in 'XYZ'}
OAK = {a: wood('oak' + a, '#a8753f', '#c79457', '#dcb27a', axis=a, rough=.42, coat=.15) for a in 'XYZ'}
DARK = {a: wood('dark' + a, '#2c1a10', '#46291a', '#5f3b25', axis=a, rough=.4, coat=.1) for a in 'XYZ'}
CONC = stone('concrete', '#a9a59b', '#c8c4ba'); POTC = stone('potconcrete', '#9d9a92', '#bdb9af', 7, bump=.5)
PLASTER = stone('plaster', '#e9e1d1', '#f3ecde', 2, .9, .12, .08); FLOOR = stone('floor', '#8f8373', '#aa9d8a', 1.4, .32, .05, .25)
TILE = tiles('tile', '#efe6d4', '#b9ad98'); TILE2 = tiles('tile2', '#f1eadb', '#c6baa5', .1, .1, .0024)
TERRA = stone('terracotta', '#a9552f', '#c46f45', 9, .8, .2, .2)
CREAM = plain('ceramic', '#f3ecdd', .18, coat=.5); BLUEC = plain('indigo', '#33475c', .2, coat=.5); SAGE = plain('sageglaze', '#8a9a7c', .22, coat=.5); BROWNC = plain('browncer', '#6b4630', .25, coat=.5)
STEEL = plain('steel', '#cfcdc8', .22, 1.); BLACK = plain('blackmetal', '#1d1b19', .42, .6); BRASS = plain('brass', '#c39a52', .28, 1.)
SOIL = stone('soil', '#2a1d14', '#493425', 20, 1, .9, .3); PAPER = plain('paper', '#f6f1e4', .85, bump=.1)
GLASS = glass('glass', strength=1.); CLEAR = glass('jar', '#f4faf7', 1.4); COFFEE = plain('coffee', '#3a1f10', .12)

# ---------- shapes ----------
def put(me, mat, name='o', smooth=False, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); o.location = loc; o.rotation_euler = rot; o['L'] = LAYER
    if mat and not me.materials: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    return o
def mesh(v, f, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f]); me.update(); return me
def box(x0, x1, y0, y1, z0, z1, mat, bevel=.004, rot=(0, 0, 0)):
    c = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); a, b, d = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    v = [(sx * a, sy * b, sz * d) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    o = put(mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]), mat, 'box', loc=c, rot=rot)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = min(bevel, a * .6, b * .6, d * .6); m.segments = 2; m.harden_normals = False
    return o
def lathe(profile, mat, loc, seg=48, rot=(0, 0, 0), scale=1):
    n = len(profile); v = []; f = []
    for i in range(seg):
        t = i / seg * math.tau; v += [(r * math.cos(t) * scale, r * math.sin(t) * scale, z * scale) for r, z in profile]
    for i in range(seg):
        for j in range(n - 1): a, b = i * n + j, ((i + 1) % seg) * n + j; f.append((a, b, b + 1, a + 1))
    o = put(mesh(v, f), mat, 'lathe', True, loc, rot)
    return o
def tube(pts, r, mat, seg=8):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for b, p in zip(sp.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('tube', cu); S.collection.objects.link(o); o['L'] = LAYER; cu.materials.append(mat); return o
def rod(a, b, r, mat): return tube([a, b], r, mat)
def sheet(fn, nu, nv, mat, uv=True, thick=0):
    v = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]; f = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    me = mesh(v, f); lay = me.uv_layers.new(); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    lay.data.foreach_set('uv', np.stack([(idx % (nu + 1)) / nu, (idx // (nu + 1)) / nv], 1).astype('f').ravel()); o = put(me, mat, 'sheet', True)
    if thick: m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick
    return o

def slab(w, h, t, r, mat, loc, rot, n=10):
    """A thin plate with rounded corners, standing up and facing -Y before it is turned."""
    ring = [(sx * (w / 2 - r) + r * math.cos(q), sz * (h / 2 - r) + r * math.sin(q)) for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for q in np.linspace(k * math.pi / 2, (k + 1) * math.pi / 2, n)]
    m = len(ring); v = [(x, y, z) for y in (-t / 2, t / 2) for x, z in ring]; o = put(mesh(v, [tuple(range(m)), tuple(reversed(range(m, 2 * m)))] + [(i, i + m, (i + 1) % m + m, (i + 1) % m) for i in range(m)]), mat, 'slab', loc=loc, rot=rot)
    b = o.modifiers.new('b', 'BEVEL'); b.width = min(.0012, t * .3); b.segments = 2; return o

# ---------- plants: every leaf is real geometry, with its own veins, bend and petiole ----------
def leafpic(kind, size=256):
    """Draws one leaf's veins and blotches: a colour picture and a height picture, as image files."""
    from scipy.ndimage import gaussian_filter as blur
    r = np.random.default_rng(len(kind)); u, v = np.meshgrid(np.linspace(0, 1, size), np.linspace(-1, 1, size)); a = np.abs(v); spots = blur(r.normal(0, 1, (size, size)), 9); spots /= np.abs(spots).max(); fine = blur(r.normal(0, 1, (size, size)), 1.6); fine /= np.abs(fine).max()
    if kind == 'ivy':   # flat coordinates: stalk at the left, five main veins fanning out
        x, y = u * 1.3 - .3, v * .72; q = np.arctan2(y, x); d = np.hypot(x, y); vein = np.zeros_like(u)
        for k in (0, .85, -.85, 1.75, -1.75): vein = np.maximum(vein, np.exp(-((np.abs(np.angle(np.exp(1j * (q - k)))) * d) / (.018 * (1.15 - d))) ** 2) * (np.abs(np.angle(np.exp(1j * (q - k)))) < 1))
        side = np.exp(-((np.abs(((d * 7 + np.abs(np.sin(q * 3.4)) * 1.1) % 1) - .5) * 2 - 0) / .16) ** 2) * .35; bulge = 1 - np.maximum(vein, side); col = np.stack([1 + .75 * vein + .22 * side, 1 + .55 * vein + .18 * side, 1 + .55 * vein + .12 * side], -1)
    elif kind == 'snake':
        band = blur(r.normal(0, 1, (size, size)), (22, 3)); band /= np.abs(band).max(); edge = np.clip((a - .8) / .08, 0, 1)[..., None]; col = (1 + .75 * band[..., None]) * (1 - edge) + edge * np.array([2.6, 2.1, 1.3]); vein = np.zeros_like(u); bulge = .5 + .3 * fine
    elif kind == 'fern':
        vein = np.exp(-(a / .1) ** 2); side = np.exp(-(np.abs(((u * 12 - a * 1.5) % 1) - .5) / .12) ** 2) * .4; bulge = 1 - vein * .8 - side * .4; col = np.stack([1 + .3 * vein, 1 + .25 * vein, 1 + .1 * vein], -1)
    else:
        n, sweep, mid = {'heart': (6, 1.5, .035), 'oval': (11, 1.1, .045), 'round': (5, 1.6, .03)}[kind]; vein = np.exp(-(a / (mid * (1.25 - u))) ** 2); k = np.abs(((u * n - a ** 1.25 * sweep) % 1) - .5); side = np.exp(-(k / .07) ** 2) * (1 - a * .75) * .7; bulge = np.cos(k * np.pi) ** .5 * .0 + 1 - np.maximum(vein, side * .7)
        col = np.stack([1 + .85 * vein + .3 * side, 1 + .6 * vein + .24 * side, 1 + .45 * vein + .12 * side], -1)
        if kind == 'heart': streak = blur(r.normal(0, 1, (size, size)), (5, 26)); streak = np.clip((streak / np.abs(streak).max() - .28) * 3, 0, 1)[..., None]; col = col * (1 - .6 * streak) + .6 * streak * np.array([2.3, 1.75, 1.6])   # a little cream marbling, as pothos has
    col = col * (1 + .16 * spots + .10 * fine)[..., None]
    if kind not in ('snake', 'ivy'): col *= (1 - .18 * np.clip((a - .9) / .1, 0, 1))[..., None] * (1 + np.clip((u - .93) / .07, 0, 1)[..., None] * np.array([.25, -.05, -.2]))
    h = blur(bulge + .12 * fine, .8); h = (h - h.min()) / (h.max() - h.min()); out = []
    for n, p in (('c', np.clip(col / 2.6, 0, 1)), ('h', np.repeat(h[..., None], 3, 2))): f = f'{OUT}/leaf-{kind}-{n}.png'; Image.fromarray((p[::-1] * 255).astype('uint8')).save(f); im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; im.pack(); os.remove(f); out.append(im)
    return out
PICS = {}
def leaf(name, a, b, pic, trans=.3, rough=.4, under=.35, bump=.5, coat=0.):
    m = M(name); L = m.t.links; PICS[pic] = PICS.get(pic) or leafpic(pic); uv = m.n('ShaderNodeTexCoord'); ic, ih = (m.n('ShaderNodeTexImage', image=i) for i in PICS[pic]); m.l(uv, 'UV', ic, 'Vector'); m.l(uv, 'UV', ih, 'Vector')
    at = m.n('ShaderNodeAttribute', attribute_name='tone'); r = m.ramp(at, 'Fac', [(0, rgb(a)), (.75, rgb(b)), (1, tuple(x * y for x, y in zip(rgb(b), (1.5, 1.3, 1.0, 1))))])
    x = m.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', clamp_result=False); x.inputs['Factor'].default_value = 1; k = m.n('ShaderNodeVectorMath', operation='SCALE'); k.inputs['Scale'].default_value = 2.6; m.l(ic, 'Color', k, 0); L.new(r.outputs['Color'], x.inputs[6]); L.new(k.outputs[0], x.inputs[7])
    g = m.n('ShaderNodeNewGeometry'); pale = m.n('ShaderNodeHueSaturation', _Saturation=.7, _Value=1.45); L.new(x.outputs[2], pale.inputs['Color']); y = m.n('ShaderNodeMix', data_type='RGBA'); back = m.n('ShaderNodeMath', operation='MULTIPLY'); back.inputs[1].default_value = min(1, under * 2); m.l(g, 'Backfacing', back, 0); L.new(back.outputs[0], y.inputs['Factor']); L.new(x.outputs[2], y.inputs[6]); L.new(pale.outputs['Color'], y.inputs[7]); L.new(y.outputs[2], m.p.inputs['Base Color'])
    m.bump(ih, 'Color', bump, .0025); tr = m.n('ShaderNodeBsdfTranslucent'); hs = m.n('ShaderNodeHueSaturation', _Hue=.485, _Saturation=1.1, _Value=1.9); L.new(x.outputs[2], hs.inputs['Color']); m.l(hs, 'Color', tr, 'Color')
    mix = m.n('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = trans; m.l(m.p, 'BSDF', mix, 1); m.l(tr, 'BSDF', mix, 2); m.l(mix, 'Shader', m.out, 'Surface'); m.set(Roughness=rough, Specular_IOR_Level=.5, Coat_Weight=coat, Coat_Roughness=.25); return m.m
IVY = leaf('ivy', '#1c3a1c', '#557a3a', 'ivy', .22, .42); POTHOS = leaf('pothos', '#2b5524', '#6f9440', 'heart', .28, .33, coat=.15); BOX = leaf('box', '#1b3618', '#4d7034', 'oval', .2, .38, bump=.35)
FERN = leaf('fern', '#2b5320', '#6f9240', 'fern', .34, .5, bump=.3); FIG = leaf('fig', '#173019', '#3d6334', 'oval', .12, .24, bump=.7, coat=.35); ROUND = leaf('pilea', '#2c5a2c', '#5f8d45', 'round', .22, .3, coat=.2)
SNAKE = leaf('snake', '#2c4a33', '#5b7a55', 'snake', .04, .36, 0, .2); SUCC = leaf('succ', '#5d7d70', '#8ba899', 'fern', .05, .55, 0, .1)
STEM = plain('stem', '#5a4630', .8); GREENSTEM = plain('greenstem', '#5f7a3c', .55); BARK = stone('bark', '#4a3a2b', '#7a664f', 22, .9, .6, .3)

def outline(kind, t):
    """Half the width of a leaf at each point along it."""
    if kind == 'heart': return np.interp(t, [0, .06, .16, .28, .42, .58, .74, .88, 1], [.17, .32, .405, .42, .385, .30, .185, .075, 0])
    if kind == 'round': return .5 * np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)) ** .92
    return {'oval': lambda: .30 * np.sin(np.pi * t ** .86) ** .8, 'box': lambda: .30 * np.sin(np.pi * t ** .9) ** .8, 'narrow': lambda: np.interp(t, [0, .05, .3, .8, 1], [.075, .11, .10, .06, 0]), 'blade': lambda: np.interp(t, [0, .2, .6, .85, 1], [.06, .065, .08, .05, 0]), 'agave': lambda: np.interp(t, [0, .25, .55, .8, 1], [.09, .12, .15, .085, 0])}[kind]()
def foliage(pos, direction, size, kind, mat, face=(0, 0, 1), tone=None, droop=.2, cup=.3, wave=.05, loose=.3):
    """Many leaves at once. direction: where each tip points. face: which way the upper side looks."""
    pos = np.asarray(pos, float).reshape(-1, 3); k = len(pos); d = np.broadcast_to(np.asarray(direction, float), (k, 3)).copy(); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; size = np.broadcast_to(size, k)
    fc = np.broadcast_to(np.asarray(face, float), (k, 3)) + rng.normal(0, loose, (k, 3)); y = np.cross(fc, d); y /= np.linalg.norm(y, axis=1, keepdims=True) + 1e-9; z = np.cross(d, y); dr = droop * rng.uniform(.3, 1.7, k); cu = cup * rng.uniform(.4, 1.6, k); wv = wave * rng.uniform(.2, 1.8, k); ph = rng.uniform(0, 6.3, k); tw = rng.normal(0, .12, k)
    if kind == 'ivy':
        q = np.linspace(-2.62, 2.62, 29); R = np.interp(np.abs(q), [0, .42, .85, 1.28, 1.75, 2.2, 2.62], [1, .52, .80, .46, .56, .36, .20]); s = np.array([.0, .34, .68, 1]); gx = (s[:, None] * R * np.cos(q)).ravel(); gy = (s[:, None] * R * np.sin(q)).ravel(); nu, nv = 4, 29; U = (gx + .3) / 1.3; V = gy / .72 * .5 + .5; rim = np.repeat(s, nv)
        lx = np.tile(gx, (k, 1)); ly = np.tile(gy, (k, 1)); lz = cu[:, None] * np.abs(gy) * .5 - dr[:, None] * (gx ** 2 + gy ** 2) + wv[:, None] * np.sin(np.tile(q * 3, 4) + ph[:, None]) * rim * .9
    else:
        nu, nv = (10, 5) if kind != 'narrow' else (6, 3); t = np.linspace(0, 1, nu); c = np.linspace(-1, 1, nv); w = outline(kind, t); tt = np.repeat(t, nv); cc = np.tile(c, nu); ww = np.repeat(w, nv); U, V = tt, cc * .5 + .5
        gx = tt - (.16 * np.abs(cc) ** 2 * (1 - tt) ** 4 if kind == 'heart' else 0); lx = np.tile(gx, (k, 1)); ly = cc * ww + .05 * np.sin(tt * 2.6) * tw[:, None] * 3 * tt; lz = cu[:, None] * np.abs(cc) ** 1.4 * ww - dr[:, None] * tt ** 2 + wv[:, None] * np.sin(tt * 11 + ph[:, None] + cc) * np.abs(cc) * ww * 2.2
    n = nu * nv; P = pos[:, None] + size[:, None, None] * (lx[..., None] * d[:, None] + ly[..., None] * y[:, None] + lz[..., None] * z[:, None]); i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij'); a = (i * nv + j).ravel(); f = np.stack([a, a + nv, a + nv + 1, a + 1], 1)
    F = (f[None] + np.arange(k)[:, None, None] * n).reshape(-1, 4); me = bpy.data.meshes.new('leaves'); me.vertices.add(k * n); me.vertices.foreach_set('co', P.astype('f').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype('i')); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype='i')); me.update(calc_edges=True)
    me.uv_layers.new().data.foreach_set('uv', np.tile(np.stack([U, V], 1)[f].reshape(-1, 2), (k, 1)).astype('f').ravel()); at = me.attributes.new('tone', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.repeat(np.clip(rng.normal(.4, .2, k) if tone is None else tone, 0, 1), n).astype('f'))
    return put(me, mat, 'leaves', True)
def stems(lines, r, mat):
    """Many thin stalks as one curve."""
    cu = bpy.data.curves.new('stems', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 4
    for ln in lines:
        sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(ln) - 1)
        for b, p in zip(sp.bezier_points, ln): b.co = tuple(p); b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('stems', cu); S.collection.objects.link(o); o['L'] = LAYER; cu.materials.append(mat); return o
def along(pts, t):
    """Points and headings at t (0 to 1) along a line of points."""
    P = np.asarray(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]; f = lambda q: np.stack([np.interp(q, s, P[:, i]) for i in range(3)], -1); h = f(np.minimum(t + .03, 1)) - f(np.maximum(t - .03, 0)); return f(t), h / (np.linalg.norm(h, axis=-1, keepdims=True) + 1e-9)
def unit(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)

def bush(c, r, n, size, mat=None, kind='box', squash=.85):
    """A shrub: branches, twigs off the branches, and leaves in pairs along the twigs."""
    c = np.array(c, float); foot = c - [0, 0, r * .8]; nb = max(7, int(n ** .5 * .55)); tw = max(24, n // 13); main = []
    for i in range(nb): a = i * 2.4; e = .25 + 1.2 * ((i + .5) / nb); q = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) * squash]) * r * rng.uniform(.7, .9); main.append([foot, foot + (c + q - foot) * .5 + [0, 0, r * .1], c + q])
    stems(main, max(.0025, r * .012), BARK); P, D, N, T, L = [], [], [], [], []
    for i in range(tw):
        b = main[rng.integers(nb)]; p, h = along(b, np.array([rng.uniform(.35, 1)])); p, h = p[0], h[0]; o = unit(unit(p - c + [0, 0, r * .25]) * .9 + h * .5 + rng.normal(0, .55, 3)); ln = size * rng.uniform(1.8, 3.6); end = p + o * ln + [0, 0, ln * .12]; L.append([p, (p + end) / 2 + [0, 0, ln * .06], end])
        m = max(5, int(n / tw)); t = np.linspace(.15, 1, m); q, hd = along(L[-1], t); s = unit(np.cross(hd, rng.normal(0, 1, 3))); sg = np.where(np.arange(m) % 2, 1, -1)[:, None]; side = s * sg * (1 - t[:, None] ** 4); P.append(q); D.append(hd * .75 + side + [0, 0, .1]); N.append(np.tile(unit(p - c) * .5 + [0, 0, 1], (m, 1))); dep = np.linalg.norm((q - c) / [1, 1, squash], axis=1) / r; T.append(np.clip(.05 + .45 * (dep - .5) + .5 * t ** 5 + rng.normal(0, .08, m), 0, 1))
    stems(L, max(.0008, size * .018), GREENSTEM); P = np.concatenate(P); foliage(P, np.concatenate(D), size * rng.uniform(.6, 1.15, len(P)), kind, mat or BOX, np.concatenate(N), np.concatenate(T), .18, .35)
def vine(a, length, n, size=.075, sway=.12, mat=None, kind='ivy', out=(0, -1, 0)):
    """One hanging strand. Leaves take turns left and right, each on its own stalk, and get smaller and paler towards the tip."""
    k = 8; out = np.array(out, float); w = np.cumsum(rng.normal(0, sway / 3, (k, 2)), 0) * [1, .5]; pts = np.array([(a[0] + w[i, 0] * (i > 0), a[1] + w[i, 1] * (i > 0), a[2] - length * i / (k - 1)) for i in range(k)])
    strand(pts, max(4, int(length / (size * .5))) if n is None else n, size, mat or IVY, kind, out); return pts
def strand(pts, n, size, mat, kind='ivy', out=np.array([0, -1., 0])):
    stems([pts], size * .022, GREENSTEM if kind == 'heart' else STEM); t = np.clip(np.linspace(.03, 1, n) + rng.normal(0, .25 / n, n), 0, 1); p, h = along(pts, t); side = unit(np.cross(h, out)) * np.where(np.arange(n) % 2, 1, -1)[:, None]; sz = size * rng.uniform(.65, 1.15, n) * (1 - .5 * t ** 2)
    o = out + side * rng.uniform(.3, 1.1, (n, 1)) + rng.normal(0, .25, (n, 3)) + [0, 0, .25]; o = unit(o); e = p + o * (sz * rng.uniform(.35, .8, n))[:, None]; stems([[q, (q + r) / 2 + [0, 0, s * .1], r] for q, r, s in zip(p, e, sz)], size * .012, GREENSTEM)
    d = side * rng.uniform(.1, .7, (n, 1)) + out * .25 + [0, 0, -.95] + rng.normal(0, .15, (n, 3)); foliage(e, d, sz, kind, mat, out + side * .35 + [0, 0, .55], np.clip(.22 + .7 * t ** 4 + rng.normal(0, .12, n), 0, 1), .22, .28, .06, .22)
def pothos(c, falls, r=.06, size=.075, crown=16, front=(0, -1)):
    """A trailing pot plant. falls: how far each strand hangs."""
    c = np.array(c, float); f = np.array([front[0], front[1], 0.]); sd = np.array([-f[1], f[0], 0])
    for i, L in enumerate(falls):
        a = (i + .5) / len(falls) * 2.6 - 1.3 + rng.normal(0, .12); o = f * math.cos(a) + sd * math.sin(a); k = 9; j = np.cumsum(rng.normal(0, .016, (k, 2)), 0); pts = [c, c + o * r * .8 + [0, 0, .03], c + o * r * 1.45 + [0, 0, -.01]] + [c + o * r * (1.6 + .3 * (i % 2)) + sd * j[q, 0] + f * abs(j[q, 1]) * .5 + [0, 0, -L * (q + 1) / k] for q in range(k)]; strand(np.array(pts), max(5, int((L + .1) / (size * .62))), size, POTHOS, 'heart', unit(o + f * .5))
    i = np.arange(crown); th = i * 2.4; e = np.linspace(.3, 1.35, crown); d = np.stack([np.cos(th) * np.cos(e), np.sin(th) * np.cos(e), np.sin(e)], 1); q = c + d * (r * rng.uniform(1.1, 1.9, crown))[:, None]; stems([[c, c + (b - c) * .6 + [0, 0, r * .25], b] for b in q], size * .014, GREENSTEM); foliage(q, d * [1, 1, .1] + [0, 0, -.25], size * rng.uniform(.75, 1.15, crown), 'heart', POTHOS, d * .6 + [0, 0, .8], None, .25, .25)
def fern(c, r, fronds=30, mat=None):
    """A Boston fern: arching fronds, each with about forty pairs of leaflets."""
    c = np.array(c, float); P, D, Z, T, N, R = [], [], [], [], [], []; n = 42
    for i in range(fronds):
        th = i * 2.4 + rng.normal(0, .15); age = i / fronds; lift = 1.5 - 1.05 * age + rng.normal(0, .12); L = r * rng.uniform(.8, 1.15) * (.75 + .35 * age); s = np.linspace(0, 1, n); ax = np.array([math.cos(th), math.sin(th), 0]); bend = np.array([-math.sin(th), math.cos(th), 0]) * rng.normal(0, .12)
        el = lift - (1.25 + .55 * age) * s ** 1.25; st = np.stack([np.cos(el), np.sin(el)], 1) * L / n; q = np.cumsum(st, 0); pt = c + ax * q[:, :1] + np.array([0, 0, 1]) * q[:, 1:] + bend * (s ** 2)[:, None] * L; R.append(pt[[0, 8, 16, 25, 33, 41]]); hd = np.gradient(pt, axis=0); hd = unit(hd); side = unit(np.cross(hd, [0, 0, 1.])); up = np.cross(side, hd)
        w = np.interp(s, [0, .1, .25, .55, .85, 1], [0, .06, .145, .155, .075, .02]) * L; ok = s > .1; yl = rng.uniform(.15, .6) + (.3 if rng.random() < .12 else 0)
        for sg in (-1, 1): P.append(pt[ok]); D.append((side * sg + hd * .32 - up * .12 + rng.normal(0, .05, pt.shape))[ok]); Z.append(w[ok] * rng.uniform(.9, 1.1, ok.sum())); T.append(np.clip(yl + .25 * s[ok] + rng.normal(0, .05, ok.sum()), 0, 1)); N.append(up[ok])
    stems(R, max(.0009, r * .0035), GREENSTEM); foliage(np.concatenate(P), np.concatenate(D), np.concatenate(Z), 'narrow', mat or FERN, np.concatenate(N), np.concatenate(T), .22, .25, .08, .12)
def agave(c, r, n=24):
    i = np.arange(n); th = i * 2.4; el = np.linspace(.2, 1.4, n); d = np.stack([np.cos(th) * np.cos(el), np.sin(th) * np.cos(el), np.sin(el)], 1); o = foliage(np.array(c) + d * .02, d, r * np.linspace(1, .62, n) * rng.uniform(.92, 1.08, n), 'agave', SUCC, np.array([0, 0, 1.]) - d * .3, np.linspace(.2, .8, n), -.12, 1.3, .02, .06); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = r * .035; m.offset = -1
def rubber(c, h, n=26, size=.17, mat=None, trunks=1):
    """A rubber fig: big glossy leaves up a woody stem, the newest pointing up."""
    c = np.array(c, float)
    for q in range(trunks):
        lean = rng.normal(0, .09, 2) + ([0, 0] if trunks == 1 else [math.cos(q * 2.1) * .2, math.sin(q * 2.1) * .2]); pts = np.array([c + [lean[0] * h * s ** 1.5, lean[1] * h * s ** 1.5, h * s * (1 - .12 * q)] for s in np.linspace(0, 1, 6)]); stems([pts], max(.004, h * .011), BARK); m = n // trunks; t = np.linspace(.12, 1, m); p, _ = along(pts, t); th = np.arange(m) * 2.4 + q; e = .05 + 1.0 * t ** 3 + rng.normal(0, .12, m); o = np.stack([np.cos(th) * np.cos(e), np.sin(th) * np.cos(e), np.sin(e)], 1); sz = size * rng.uniform(.8, 1.1, m) * np.interp(t, [0, .5, .9, 1], [.85, 1, .8, .55]); b = p + o * (sz * .28)[:, None]; stems([[x, y] for x, y in zip(p, b)], size * .016, GREENSTEM); foliage(b, o, sz, 'oval', mat or FIG, [0, 0, 1.], np.clip(.25 + .6 * t ** 6 + rng.normal(0, .1, m), 0, 1), .28, .32, .05, .12)
def pilea(c, r, n=24):
    c = np.array(c, float); i = np.arange(n); th = i * 2.4; e = np.linspace(.12, 1.45, n); o = np.stack([np.cos(th) * np.cos(e), np.sin(th) * np.cos(e), np.sin(e) * 1.05], 1); q = c + o * (r * rng.uniform(.8, 1.1, n))[:, None]; sz = r * .62 * np.linspace(1.1, .6, n); stems([[c + [0, 0, .01], c + (b - c) * .55 + [0, 0, r * .12], b] for b in q], r * .013, GREENSTEM); out = unit(o * [1, 1, .15] + [0, 0, -.35]); foliage(q - out * (sz * .42)[:, None], out, sz, 'round', ROUND, o * .7 + [0, 0, .7], np.linspace(.2, .75, n), .06, -.12, .03, .1)
def snake(c, h, n=9):
    i = np.arange(n); th = i * 2.4; rr = .012 * np.sqrt(i); b = np.array(c) + np.stack([np.cos(th) * rr, np.sin(th) * rr, 0 * rr], 1) * h / .16; d = np.stack([np.cos(th) * .16, np.sin(th) * .16, np.ones(n)], 1) + rng.normal(0, .04, (n, 3)); o = foliage(b, d, h * rng.uniform(.62, 1.1, n), 'blade', SNAKE, np.stack([-np.cos(th), -np.sin(th), 0 * th], 1) + [0, -.5, 0], None, .05, .5, .12, .25); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = h * .012
def little(x, y, z, i):
    """The small pots on the shelves: four different plants in turn."""
    i %= 4; pot(x, y, z, .05, .085, [CREAM, TERRA, CREAM, POTC][i]); t = z + .077
    if i == 0: pilea((x, y, t), .095)
    elif i == 1: snake((x, y, t), .17)
    elif i == 2: pothos((x, y, t), (.1, .16, .06), .05, .05, 14)
    else: fern((x, y, t), .15, 20)
def pot(x, y, z, r, h, mat, soil=True):
    lathe([(0, 0), (r * .72, 0), (r * .76, .01), (r * .97, h * .82), (r * 1.06, h * .83), (r * 1.08, h), (r * .96, h), (r * .9, h * .86), (0, h * .86)], mat, (x, y, z)); 
    if soil: lathe([(0, h * .9), (r * .92, h * .88)], SOIL, (x, y, z))
def trough(x0, x1, y0, y1, h, z=0):
    t = .045; box(x0, x1, y0, y0 + t, z, z + h, POTC, .012); box(x0, x1, y1 - t, y1, z, z + h, POTC, .012); box(x0, x0 + t, y0, y1, z, z + h, POTC, .012); box(x1 - t, x1, y0, y1, z, z + h, POTC, .012); box(x0 + t, x1 - t, y0 + t, y1 - t, z, z + h - .05, SOIL, 0)
def cup(x, y, z, mat, r=.04, h=.075, fill=True, handle=0., saucer=True):
    if saucer: lathe([(0, .002), (.045, .002), (.075, .014), (.077, .017), (.045, .008), (0, .008)], mat, (x, y, z)); z += .008
    lathe([(0, 0), (r * .6, 0), (r * .85, h * .25), (r, h * .7), (r * 1.02, h), (r * .94, h), (r * .9, h * .7), (r * .7, h * .2), (0, h * .15)], mat, (x, y, z))
    if fill: lathe([(0, h * .82), (r * .93, h * .82)], COFFEE, (x, y, z))
    a = handle; c, s = math.cos(a), math.sin(a); tube([(x + c * r * .92, y + s * r * .92, z + h * .82), (x + c * (r + .026), y + s * (r + .026), z + h * .72), (x + c * (r + .022), y + s * (r + .022), z + h * .36), (x + c * r * .8, y + s * r * .8, z + h * .26)], .0045, mat)
def stool(x, y, z, h=.62):
    lathe([(0, h - .035), (.155, h - .035), (.165, h - .025), (.165, h - .008), (.155, h), (0, h)], OAK['X'], (x, y, z))
    for i in range(4):
        t = math.pi / 4 + i * math.pi / 2; c, s = math.cos(t), math.sin(t); rod((x + c * .1, y + s * .1, z + h - .03), (x + c * .18, y + s * .18, z), .014, OAK['Z'])
    for i in range(4):
        t = math.pi / 4 + i * math.pi / 2; u = t + math.pi / 2; rod((x + math.cos(t) * .155, y + math.sin(t) * .155, z + .2 + .03 * (i % 2)), (x + math.cos(u) * .155, y + math.sin(u) * .155, z + .2 + .03 * (i % 2)), .009, OAK['X'])
def pendant(x, y, z, top=2.85, r=.15):
    rod((x, y, z + .13), (x, y, top), .004, BLACK); lathe([(.02, .16), (.03, .13), (r * .55, .09), (r, 0), (r * .97, 0), (r * .52, .083), (.02, .12)], CREAM, (x, y, z)); lathe([(0, -.005), (.03, .01), (.036, .035), (.02, .07), (0, .08)], glow('bulb', '#ffc98a', 22), (x, y, z), 20)
    l = bpy.data.lights.new('p', 'POINT'); l.energy = 17; l.color = (1, .72, .42); l.shadow_soft_size = .05; o = bpy.data.objects.new('p', l); o.location = (x, y, z - .03); S.collection.objects.link(o)
def area(loc, look, size, watts, col):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = watts; l.color = col; o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); o.visible_camera = False; o.visible_glossy = False

# ---------- the building. The shop front is at y = F, the counter at y = 0 ----------
F = -3.6
QUADS = {}   # flat surfaces the browser writes on: name -> four corners
BOXES = {}   # what can be pressed: name -> two opposite corners
def inside():
    global LAYER
    LAYER = 'room'
    box(-2.75, 2.75, F + .1, 2, -.1, 0, FLOOR, 0); box(-2.85, -2.7, F + .1, 2, 0, 3, PLASTER, 0); box(2.7, 2.85, F + .1, 2, 0, 3, PLASTER, 0); box(-2.75, 2.75, 1.9, 2, 0, 3, PLASTER, 0); box(-2.75, 2.75, F + .1, 2, 2.95, 3.05, PLASTER, 0)
    for x in np.arange(-2.4, 2.7, .8): box(x - .05, x + .05, F + .1, 1.9, 2.8, 2.95, W['Y'])
    box(-2.7, 2.7, 1.885, 1.9, 0, 1.5, TILE2, 0); box(-2.7, 2.7, 1.86, 1.9, 1.5, 1.54, W['X'])
    # back bench
    box(-2.7, 2.7, 1.32, 1.9, .9, .945, OAK['X']); box(-2.7, 2.7, 1.4, 1.9, 0, .9, W['X'], 0)
    # espresso machine
    mx = -1.62 if not TALL else -1.15
    box(mx - .34, mx + .34, 1.42, 1.84, .99, 1.08, STEEL, .015); box(mx - .34, mx + .34, 1.62, 1.84, 1.08, 1.36, CREAM, .03); box(mx - .35, mx + .35, 1.4, 1.84, 1.33, 1.44, CREAM, .035); box(mx - .3, mx + .3, 1.43, 1.62, 1.081, 1.09, BLACK, .002)
    for dx in (-.16, .16):
        lathe([(0, 0), (.04, 0), (.04, .05), (.03, .06), (0, .06)], STEEL, (mx + dx, 1.5, 1.275)); rod((mx + dx, 1.5, 1.27), (mx + dx + .01, 1.32, 1.25), .013, BLACK); cup(mx + dx, 1.5, 1.09, CREAM, .032, .055, saucer=False)
    for dx in (-.27, .27): tube([(mx + dx, 1.45, 1.33), (mx + dx * 1.05, 1.4, 1.25), (mx + dx * 1.02, 1.42, 1.13)], .006, STEEL)
    for i in range(7): cup(mx - .27 + i * .09, 1.68, 1.44, CREAM, .036, .06, False, saucer=False)
    for i in range(3): lathe([(0, 0), (.035, 0), (.035, .012), (0, .012)], BRASS, (mx - .1 + i * .1, 1.402, 1.385), rot=(math.pi / 2, 0, 0))
    # grinder, jars
    gx = mx + .56; box(gx - .08, gx + .08, 1.55, 1.78, .945, 1.25, BLACK, .02); lathe([(.05, 0), (.095, .16), (.095, .18), (.0, .185)], CLEAR, (gx, 1.66, 1.25)); lathe([(0, .0), (.048, .01), (.075, .1), (0, .105)], plain('beans', '#3a2114', .4, bump=1, scale=90), (gx, 1.66, 1.25))
    for i, x in enumerate(np.linspace(.35, 2.35, 9) if not TALL else np.linspace(-.35, 1.9, 10)):
        if TALL and .45 < x < 1.1: continue   # the books go here
        h = [.17, .22, .15][i % 3]; lathe([(0, 0), (.055, 0), (.06, .01), (.06, h), (.045, h + .015), (.045, h + .03)], CLEAR, (x, 1.66 + .05 * (i % 2), .945), 32); lathe([(0, .006), (.054, .006), (.055, h * .72), (0, h * .74)], [COFFEE, SAGE, OAK['X'], PAPER][i % 4], (x, 1.66 + .05 * (i % 2), .945), 24); lathe([(0, h + .02), (.05, h + .02), (.05, h + .05), (0, h + .05)], OAK['X'], (x, 1.66 + .05 * (i % 2), .945), 24)
    # shelves
    LITTLE = [0, 1, 3, 2, 1, 0, 2, 3] * 3
    sh = [(-2.55, -1.12), (1.28, 2.6)] if not TALL else [(-2.4, -1.2), (1.45, 2.6)]
    for a, b in sh:
        for z in (1.78, 2.14, 2.5):
            box(a, b, 1.66, 1.9, z, z + .028, OAK['X'])
            x = a + .08; i = int(z * 10)
            while x < b - .07:
                kind = (i * 7 + int(z * 100)) % 6; i += 1
                if kind < 3: cup(x, 1.78, z + .028, [CREAM, SAGE, BLUEC, BROWNC][i % 4], .036, .068, False, saucer=False, handle=-.6); x += .105
                elif kind == 3:
                    for s in range(4): lathe([(0, .0), (.05, 0), (.085, .016), (.087, .02), (.05, .01), (0, .01)], [CREAM, SAGE][i % 2], (x + .03, 1.78, z + .028 + s * .013), 32)
                    x += .2
                elif kind == 4:
                    little(x + .04, 1.77, z + .028, LITTLE.pop(0)); x += .2
                else:
                    for s in range(5): h = rng.uniform(.15, .2); t = rng.uniform(.016, .03); box(x - .02, x - .02 + t, 1.7, 1.83, z + .028, z + .028 + h, plain('bk', ['#7a3b2a', '#e0d3b4', '#33475c', '#8a9a7c', '#c39a52'][(s + i) % 5], .8), .002); x += t + .001
                    x += .06
        for z in (1.78, 2.14, 2.5):
            for x in (a + .12, b - .12): box(x - .012, x + .012, 1.68, 1.9, z - .09, z, BLACK, .003)
    for x in ((-2.25, 1.52) if not TALL else (1.65,)): pot(x, 1.76, 2.528, .07, .11, CREAM); pothos((x, 1.76, 2.63), (.45, .8, 1.0, .62, .9, .35), .085, .078, 20)
    if TALL:   # a short shelf under the key rack, so a phone sees plants too
        box(.22, 1.12, 1.7, 1.9, 1.64, 1.664, OAK['X'])
        for x in (.32, 1.02): box(x - .01, x + .01, 1.72, 1.9, 1.565, 1.64, BLACK, .003)
        little(.33, 1.79, 1.664, 1); pot(.55, 1.79, 1.664, .055, .085, CREAM); pothos((.55, 1.79, 1.742), (.22, .36, .16, .28), .058, .058, 16); little(.79, 1.79, 1.664, 0); cup(.93, 1.79, 1.664, SAGE, .036, .068, False, saucer=False, handle=-.6); little(1.05, 1.79, 1.664, 3)
    # deadlines board
    bx, bz, bw, bh = (.08, 2.13, 1.9, .92) if not TALL else (-.27, 2.33, 1.16, .98)
    box(bx - bw / 2, bx + bw / 2, 1.855, 1.895, bz - bh / 2, bz + bh / 2, W['X'], .006)
    board = stone('board', '#232a27', '#2e3733', 3, .75, .05, .25); box(bx - bw / 2 + .05, bx + bw / 2 - .05, 1.845, 1.86, bz - bh / 2 + .05, bz + bh / 2 - .05, board, 0)
    for z in (bz - bh / 2, bz + bh / 2 - .05): box(bx - bw / 2, bx + bw / 2, 1.83, 1.86, z, z + .05, W['X'])
    for x in (bx - bw / 2, bx + bw / 2 - .05): box(x, x + .05, 1.83, 1.86, bz - bh / 2 + .05, bz + bh / 2 - .05, W['Z'])
    box(bx - bw / 2 + .1, bx + bw / 2 - .1, 1.78, 1.84, bz - bh / 2 - .002, bz - bh / 2 + .012, W['X']); 
    for i in range(3): rod((bx + .2 + i * .09, 1.805, bz - bh / 2 + .02), (bx + .26 + i * .09, 1.81, bz - bh / 2 + .02), .006, PAPER)
    i = .09; QUADS['board'] = [(bx - bw / 2 + i, 1.843, bz + bh / 2 - i), (bx + bw / 2 - i, 1.843, bz + bh / 2 - i), (bx - bw / 2 + i, 1.843, bz - bh / 2 + i), (bx + bw / 2 - i, 1.843, bz - bh / 2 + i)]
    BOXES['board'] = [(bx - bw / 2, 1.85, bz - bh / 2), (bx + bw / 2, 1.85, bz + bh / 2)]
    # key rack
    kx, kz, kw, kh = (1.92, 1.36, .84, .42) if not TALL else (.73, 2.3, .5, .66)
    yk = 1.84 if TALL else 1.84
    if not TALL: kx, kz = 1.75, 1.26
    box(kx - kw / 2, kx + kw / 2, yk, yk + .05, kz - kh / 2, kz + kh / 2, DARK['X'], .006)
    cols, rows = (5, 2) if not TALL else (3, 3)
    for r in range(rows):
        for c in range(cols):
            x = kx - kw / 2 + kw * (c + .5) / cols; z = kz + kh / 2 - kh * (r + .22) / rows; rod((x, yk, z), (x, yk - .035, z + .006), .003, BRASS)
            tx = plain('tag', ['#d9b98a', '#a8442f', '#33475c', '#8a9a7c', '#efe6d4'][(r * 3 + c) % 5], .6); tube([(x, yk - .02, z + .003), (x + .012, yk - .024, z - .03), (x, yk - .02, z - .05)], .0016, STEEL)
            box(x - .022, x + .022, yk - .027, yk - .017, z - .125, z - .048, tx, .006, rot=(0, rng.normal(0, .08), 0)); 
            if (r + c) % 2: rod((x + .018, yk - .03, z - .04), (x + .024, yk - .03, z - .12), .0035, BRASS); lathe([(.008, -.003), (.013, 0), (.008, .003)], BRASS, (x + .018, yk - .03, z - .04), 16, rot=(math.pi / 2, 0, 0))
    BOXES['links'] = [(kx - kw / 2, yk, kz - kh / 2), (kx + kw / 2, yk, kz + kh / 2)]
    LAYER = 'lamps'
    for x in ((-1.45, 1.6) if not TALL else (-.95, 1.15)): pendant(x, .5, 2.16 if not TALL else 2.02)
    pendant(-.3, -2.2, 2.3); pendant(1.5, -2.2, 2.3)
    # counter
    LAYER = 'counter'
    global COUNTER
    COUNTER = box(-2.05, 2.7, -.42, .42, .955, 1.0, wood('top', '#9a683c', '#bd8650', '#d6a872', axis='X', rough=.34, coat=.2, vary=0), .01)
    box(-1.98, 2.7, -.34, .38, 0, .955, TILE, 0); box(-2.0, 2.7, -.36, -.33, 0, .09, W['X']); box(-2.0, 2.7, -.355, -.33, .9, .955, W['X']); box(-2.0, -1.95, -.36, .38, 0, .955, W['Z'])
    LAYER = 'stools'
    for x in ((-1.1, -.2, .75, 1.7) if not TALL else (-.55, .5)): stool(x, -.85, 0, .68)
    # things on it
    LAYER = 'things'
    x, y, yaw, h = (-1.0, .04, .40, .47) if not TALL else (-.45, .17, .30, .38); w = h * .60; a = .19; k = h / .47; t = .027 * k; sn = h * math.sin(a)
    here = Matrix.Translation((x, y, 1.0)) @ Matrix.Rotation(yaw, 4, 'Z'); fr = here @ Matrix.Translation((0, -sn, 0)) @ Matrix.Rotation(-a, 4, 'X'); bk = here @ Matrix.Translation((0, sn, 0)) @ Matrix.Rotation(a, 4, 'X')
    def part(m4, x0, x1, y0, y1, z0, z1, mat, bevel=.0025): o = box(x0, x1, y0, y1, z0, z1, mat, bevel); o.matrix_world = m4 @ Matrix.Translation(o.location)
    frame = {q: wood('frame' + q, '#8f5a2c', '#b67a42', '#cd9760', axis=q, rough=.38, coat=.25, vary=.2) for q in 'XZ'}
    for m4, s in ((fr, 1), (bk, -1)):
        y0, y1 = (-t * .9, 0) if s > 0 else (0, t * .9)
        for q in (-1, 1): part(m4, q * w / 2 - t / 2, q * w / 2 + t / 2, y0, y1, 0, h, frame['Z'])
        for z in (h * .10, h - t): part(m4, -w / 2 + t / 2, w / 2 - t / 2, y0 + .002 * k, y1 - .002 * k, z, z + t, frame['X'])
    part(fr, -w / 2 + t / 2, w / 2 - t / 2, -t * .5, -t * .5 + .002, h * .10 + t, h - t, CLEAR, 0)
    px0, px1, pz0, pz1 = -w / 2 + t * .9, w / 2 - t * .9, h * .10 + t * 2.1, h - t * 1.9; part(fr, px0, px1, -t * .5 - .0022, -t * .5 - .0008, pz0, pz1, PAPER, 0)
    for q in (-1, 1): part(here, q * w * .3 - .012 * k, q * w * .3 + .012 * k, -.006 * k, .006 * k, h * math.cos(a) - .001, h * math.cos(a) + .0015, STEEL, .0005)
    at3 = lambda m4, q: tuple(m4 @ Vector(q)); el = at3(here, (-w / 2 - t * .62, 0, h * .33)); f0, b0 = at3(fr, (-w / 2 - t * .62, -t * .45, h * .30)), at3(bk, (-w / 2 - t * .62, t * .45, h * .42))
    for q0, q1 in ((f0, el), (el, b0)): rod(q0, q1, .0026 * k, STEEL)
    for q in (f0, el, b0): lathe([(0, 0), (.0062 * k, 0), (.0062 * k, .003), (0, .004)], STEEL, q, 20, rot=(0, -math.pi / 2, yaw))
    QUADS['menu'] = [at3(fr, (q, -t * .5 - .0026, z)) for z in (pz1, pz0) for q in (px0, px1)]
    ends = [Vector(at3(m4, (q, 0, z))) for m4 in (fr, bk) for q in (-w / 2, w / 2) for z in (0, h)]; BOXES['menu'] = [(min(e.x for e in ends), y, 1.0), (max(e.x for e in ends), y, max(e.z for e in ends))]
    # notebook: two curved pages, pencil
    x, y, r = (-.47, -.12, .12) if not TALL else (-.36, -.24, .1); nw, nd_ = (.19, .25) if not TALL else (.16, .21); cr, sr = math.cos(r), math.sin(r); rt = lambda p: (x + p[0] * cr - p[1] * sr, y + p[0] * sr + p[1] * cr, 1.0 + p[2])
    for s in (-1, 1):
        sheet(lambda u, v, s=s: rt((s * (u * nw * 1.04), (v - .5) * nd_ * 1.05, .004)), 2, 2, BROWNC, thick=.004)
        for k in range(5): sheet(lambda u, v, s=s, k=k: rt((s * u * (nw - k * .0008), (v - .5) * nd_, .006 + k * .002 + .014 * math.sin(min(1, u * 1.5) * math.pi) * (1 - .35 * u))), 24, 2, PAPER)
    QUADS['notepad'] = [rt((.02, nd_ * .44, .0245)), rt((nw * .95, nd_ * .44, .0185)), rt((.02, -nd_ * .44, .0245)), rt((nw * .95, -nd_ * .44, .0185))]
    a0, a1 = rt((-nw * .75, -nd_ * .3, .027)), rt((-nw * .1, nd_ * .25, .027)); rod(a0, a1, .0042, plain('pencil', '#c0562f', .4, coat=.4)); 
    BOXES['notepad'] = [rt((-nw, -nd_ / 2, 0)), rt((nw, nd_ / 2, .05))]
    # books and a cup
    x, y = (1.56, .1) if not TALL else (.74, 1.6); z = 1.0 if not TALL else .945; k = 1 if not TALL else 1.15
    for i, (c, t, w, d) in enumerate([('#33475c', .035, .25, .19), ('#e3d6b8', .028, .235, .175), ('#a8442f', .03, .22, .17), ('#8a9a7c', .024, .2, .155)]):
        w *= k; d *= k; ro = rng.uniform(-.16, .16); cv = plain('cover', c, .6, bump=.15, scale=200); m4 = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(ro, 4, 'Z')
        for zz in (z, z + t - .003): o = box(-w / 2, w / 2, -d / 2, d / 2, zz, zz + .003, cv, .001); o.matrix_world = m4 @ Matrix.Translation(o.location)
        o = box(-w / 2, w / 2, -d / 2, -d / 2 + .004, z, z + t, cv, .0015); o.matrix_world = m4 @ Matrix.Translation(o.location); o = box(-w / 2 + .004, w / 2 - .004, -d / 2 + .004, d / 2 - .005, z + .003, z + t - .003, PAPER, 0); o.matrix_world = m4 @ Matrix.Translation(o.location); z += t
    cup(x - .01, y, z, CREAM, .043, .07, handle=.3); BOXES['learn'] = [(x - .14 * k, y, 1.0 if not TALL else .945), (x + .15 * k, y, z + .09)]
    if not TALL:
        pot(2.0, .12, 1.0, .08, .14, CREAM); rubber((2.0, .12, 1.12), .42, 18, .17); pot(-1.55, .05, 1.0, .08, .13, TERRA); fern((-1.55, .05, 1.12), .27, 22)

def tablet():
    """The till: a tablet on a wood and aluminium stand, with a card reader next to it."""
    global LAYER
    LAYER = 'tablet'; x, y, w, yaw = (1.07, -.17, .375, -.2) if not TALL else (.55, -.12, .285, -.14); h = w * .735; a = .42; k = w / .375; c = Vector((x, y, 1.034 * 1 + h / 2 * math.cos(a) + .016 * k)); R = Euler((-a, 0, yaw)).to_matrix(); at = lambda px, py, pz: tuple(c + R @ Vector((px, py, pz))); E = (-a, 0, yaw)
    alu = plain('alu', '#d3d4d6', .26, 1.); walnut = wood('walnut', '#3a2417', '#573723', '#70492f', axis='X', rough=.36, coat=.3, vary=0)
    slab(w, h, .0068, .0185 * k, alu, c, E, 14); slab(w - .0026, h - .0026, .0012, .0173 * k, plain('bezel', '#050607', .06, coat=1), at(0, -.0034, 0), E, 14)
    for px, pz in ((w / 2 - .0005, h * .28), (w / 2 - .0005, h * .2)): slab(.0016, .02 * k, .0026, .0007, alu, at(px, 0, pz), E, 4)
    # stand: a wood block, a bent aluminium plate, and a small lip that holds the tablet
    Z = Matrix.Translation((x, y, 1.0)) @ Matrix.Rotation(yaw, 4, 'Z'); o = box(-.085 * k, .085 * k, -.045 * k, .085 * k, 0, .022 * k, walnut, .006 * k); o.matrix_world = Z @ Matrix.Translation(o.location); pv = lambda u, v, W=.05 * k: tuple(Z @ Vector(((u - .5) * 2 * W, np.interp(v, [0, .25, .5, 1], [.05 * k, .062 * k, .055 * k, .018 * k + .0]), np.interp(v, [0, .25, .5, 1], [.02 * k, .06 * k, .1 * k, .165 * k]))))
    sheet(pv, 2, 16, alu, thick=.005 * k); slab(.11 * k, .11 * k, .004, .02 * k, alu, at(0, .0065, 0), E); 
    for q in (-1, 1): slab(.03 * k, .006 * k, .016 * k, .002 * k, alu, at(q * w * .28, .0, -h / 2 - .003 * k), E, 4)
    if not TALL:
        rx, ry, ryaw = 1.375, -.2, -.28; E2 = (-1.18, 0, ryaw); c2 = Vector((rx, ry, 1.027)); R2 = Euler(E2).to_matrix(); at2 = lambda *q: tuple(c2 + R2 @ Vector(q)); body = plain('reader', '#eceded', .35, coat=.3); slab(.078, .15, .022, .013, body, c2, E2, 10); slab(.066, .062, .001, .006, plain('readerglass', '#0b0d0e', .07, coat=1), at2(0, -.0112, .037), E2)
        for i in range(12): slab(.016, .0095, .0012, .003, plain('key', ['#dfe1e2', '#c8503f', '#d9b544', '#4f9a6c'][0 if i < 9 else i - 8], .5), at2((i % 3 - 1) * .0205, -.0114, -.009 - (i // 3) * .0155), E2, 4)
        slab(.04, .012, .0006, .002, glow('readout', '#bfe6da', .8), at2(0, -.0119, .045), E2, 4)
    b = .0088 * k; QUADS['tablet'] = [at(sx * (w / 2 - b), -.0046, sz * (h / 2 - b)) for sz in (1, -1) for sx in (-1, 1)]; BOXES['tablet'] = [at(-w / 2, 0, -h / 2), at(w / 2, 0, h / 2)]

def front():
    global LAYER
    LAYER = 'facade'; f0, f1 = F - .05, F + .15
    L0, L1, R0, R1 = -2.2, -.86, -.62, 2.3; top = 2.5
    # concrete frame, upper floor, neighbours
    for a, b in ((-9, -2.42), (2.52, 9)): box(a, b, F - .18, f1, -.2, 9, CONC, .012)
    box(-2.42, 2.52, F - .18, f1, 3.12, 9, CONC, .012); box(-2.42, 2.52, F - .1, f1, 2.56, 3.12, TILE, .006)
    box(-2.42, -2.28, f0, f1, 0, 2.56, W['Z']); box(2.38, 2.52, f0, f1, 0, 2.56, W['Z']); box(-2.42, 2.52, f0 - .02, f1, 2.5, 2.57, W['X']); box(-.86, -.62, f0, f1, 0, 2.5, TILE, 0); box(-.9, -.84, f0 - .01, f1, 0, 2.5, W['Z']); box(-.64, -.58, f0 - .01, f1, .98, 2.5, W['Z'])
    box(-.62, 2.38, f0, f1, 0, .96, TILE, 0); box(-.62, 2.38, f0 - .012, f0, 0, .1, CONC, .004)
    # window: wide ledge, frame, a fixed pane above an open hatch
    box(-.66, 2.42, F - .34, f1 + .12, .96, 1.005, W['X'], .008)
    for x in (.82, 2.33): box(x - .03, x + .03, f0 + .02, f0 + .09, 1.0, 2.5, W['Z'])
    for a, b in ((-.58, .79), (.85, 2.3)):
        for z in (1.0, 1.78, 2.44): box(a, b, f0 + .025, f0 + .085, z, z + .055, W['X'])
        box((a + b) / 2 - .012, (a + b) / 2 + .012, f0 + .035, f0 + .075, 1.83, 2.44, W['Z']); box(a, b, f0 + .05, f0 + .055, 1.83, 2.44, GLASS, 0)
    box(.85, 2.3, f0 + .05, f0 + .055, 1.05, 1.78, GLASS, 0); box(1.57, 1.594, f0 + .035, f0 + .075, 1.05, 1.78, W['Z'])
    # doorstep, pavement, kerb
    box(-2.42, 2.52, F - .42, f1, -.14, 0, CONC, .012); pave = tiles('pave', '#b3aca0', '#77705f', .6, .3, .006, .75, 'XY', .5); box(-9, 9, F - 3.1, F - .15, -.3, -.13, pave, 0)
    for i in range(-9, 9): box(i + .005, i + .995, F - 3.25, F - 3.1, -.3, -.125, CONC, .012)
    box(-9, 9, F - 9, F - 3.25, -.35, -.25, stone('road', '#55534f', '#6d6a64', 6, .9, .6, .2), 0)
    # name board
    for i in range(3):
        x = (-1.55 if TALL else 1.0) + i * .36; box(x - .15, x + .15, F - .125, F - .1, 2.69, 2.99, OAK['X'], .005)
        m = picture('sg', f'{PRINTS}/s{i}.png'); s = sheet(lambda u, v, x=x: (x - .15 + u * .3, F - .1265, 2.69 + v * .3), 1, 1, m)
    # canopy
    box(-2.5, 2.6, F - .75, F - .1, 3.12, 3.17, DARK['X']); box(-2.5, 2.6, F - .77, F - .73, 3.08, 3.19, DARK['X'])
    for x in (-2.3, -.7, .9, 2.4): box(x - .025, x + .025, F - .72, F - .1, 3.06, 3.12, DARK['Y'])
    for a, b in ((-.9, .5), (1.2, 2.4)):    # upstairs windows
        box(a, b, F - .2, F - .15, 3.95, 5.3, DARK['X'], .01); box(a + .06, b - .06, F - .215, F - .2, 4.01, 5.24, plain('pane', '#222a2c', .05, coat=1), 0)
        for k in (1, 2): x = a + (b - a) * k / 3; box(x - .018, x + .018, F - .235, F - .2, 4.0, 5.25, DARK['Z'])
        box(a, b, F - .235, F - .2, 4.6, 4.64, DARK['X']); box(a - .08, b + .08, F - .32, F - .15, 3.88, 3.95, CONC)
    LAYER = 'door'
    dy = F + .2; box(L0 - .08, L0, dy, dy + .045, .01, top, W['Z']); box(L1, L1 + .08, dy, dy + .045, .01, top, W['Z'])
    for z, h in ((.01, .16), (.95, .09), (2.34, .16)): box(L0, L1, dy, dy + .045, z, z + h, W['X'])
    for x in np.linspace(L0, L1, 15)[1:-1]: box(x - .009, x + .009, dy - .002, dy + .028, .17, 2.35, W['Z'], .002)
    for z in (.45, 1.5, 1.95): box(L0, L1, dy + .004, dy + .034, z, z + .018, W['X'], .002)
    box(L0, L1, dy + .034, dy + .038, .1, 2.4, glass('doorglass', '#e9eee8', .8), 0); box(L1 + .025, L1 + .055, dy - .004, dy, 1.0, 1.22, BLACK, .006)
    BOXES['door'] = [(L0 - .05, F, 0), (L1 + .05, F, 2.5)]
    LAYER = 'props'
    # noren: four printed cloths on a pole
    rod((-2.34, F - .2, 2.5), (2.44, F - .2, 2.5), .014, W['X'])
    for i in range(4):
        a = -2.3 + i * 1.18; w = 1.155; ph = i * 1.7
        def cl(u, v, a=a, w=w, ph=ph):
            d = 1 - v; return (a + u * w + .006 * d * math.sin(ph), F - .2 - .016 + .02 * d * math.sin(u * 15 + ph) + .03 * d * math.sin(u * 5 + ph * 2) - .03 * d, 2.515 - d * (.6 + .006 * math.sin(u * 9 + ph)))
        sheet(cl, 60, 24, cloth(f'noren{i}', '#efe5d0', f'{PRINTS}/n{i}.png', .4), thick=.0015)
        for k in range(5): box(a + .1 + k * .235, a + .13 + k * .235, F - .222, F - .18, 2.485, 2.535, cloth('tab', '#efe5d0'), .003)
    # lights on a string under the canopy
    pts = [(-2.4 + 4.9 * t, F - .7, 3.05 - .1 * math.sin(t * math.pi * 4) ** 2) for t in np.linspace(0, 1, 17)]; tube(pts, .004, BLACK)
    for p in pts[1::2]: lathe([(0, -.1), (.02, -.09), (.027, -.065), (.014, -.03), (.013, 0), (0, 0)], glow('fairy', '#ffd49a', 5), p, 16)
    # vines over the canopy
    for x in np.concatenate([rng.uniform(-2.9, -2.1, 11), rng.uniform(1.9, 3.0, 12), rng.uniform(-2.1, 1.9, 9)]):
        edge = x < -2.1 or x > 1.9; vine((x, F - .74 - rng.uniform(0, .1), 3.28 + rng.uniform(0, .1)), rng.uniform(.7, 2.0) if edge else rng.uniform(.15, .4), 46 if edge else 12, .1, .16)
    n = 2100; x = rng.uniform(-3.0, 3.1, n); x = x[np.abs(x + .1) > 1.2 + rng.normal(0, .5, n)]; n = len(x); q = np.stack([x, F - .5 + rng.normal(0, .15, n), 3.19 + np.abs(rng.normal(0, .1, n))], 1); foliage(q, np.stack([rng.normal(0, .8, n), rng.normal(-.8, .4, n), rng.uniform(-1.1, .1, n)], 1), .1 * rng.uniform(.55, 1.15, n), 'ivy', IVY, (0, -.8, .9), np.clip((q[:, 2] - 3.2) * 2.5 + rng.normal(.25, .15, n), 0, 1))
    if TALL:
        n = 1500; x = rng.uniform(-3, 3, n); q = np.stack([x, F - .25 - np.abs(rng.normal(0, .05, n)), 3.3 + np.abs(rng.normal(0, .9, n)) * np.clip(np.abs(x + .2) - .6, .1, 1.2)], 1); foliage(q, np.stack([rng.normal(0, .55, n), rng.normal(-.25, .15, n), np.full(n, -1.)], 1), .1 * rng.uniform(.55, 1.15, n), 'ivy', IVY, (0, -1, .35))
    # on the ledge
    for x, k in ((-.4, 0), (2.1, 1)) if not TALL else ((-.45, 0), (.75, 1)): pot(x, F - .2, 1.005, .07, .11, [TERRA, CREAM][k]); (bush((x, F - .2, 1.22), .13, 420, .042) if k else snake((x, F - .2, 1.1), .26, 11))
    cup(.15, F - .18, 1.005, CREAM, handle=.4); cup(.4, F - .2, 1.005, SAGE, handle=2.6)
    g = -.13
    # planters
    trough(-3.5, -2.5, F - .95, F - .45, .5, g); bush((-3.05, F - .7, .78), .52, 5200, .075); bush((-2.68, F - .8, .58), .28, 1700, .06)
    trough(2.62, 3.6, F - 1.0, F - .45, .55, g); rubber((2.9, F - .7, .35), 1.2, 66, .25, trunks=3); rubber((3.3, F - .72, .35), .95, 44, .23, trunks=2); bush((3.0, F - .85, .58), .28, 1700, .055)
    pot(-2.42, F - 1.12, g, .17, .3, TERRA); fern((-2.42, F - 1.12, .15), .48, 34)
    pot(2.35, F - .75, g, .16, .29, TERRA); snake((2.35, F - .75, .13), .52, 14); pot(2.72, F - 1.3, g, .15, .24, POTC); fern((2.72, F - 1.3, .1), .46, 34)
    # table with a cloth, stools, sign, water bowl
    tx, ty = (.95, F - 1.15) if not TALL else (.55, F - .95)
    for s in (-1, 1):
        for q in (-1, 1): rod((tx + s * .2, ty + q * .17, g), (tx - s * .19, ty + q * .17, g + .68), .016, OAK['Z'])
    def tc(u, v):
        x, y = (u - .5) * .92, (v - .5) * .92; r = .27; ex, ey = max(0, abs(x) - r), max(0, abs(y) - r); drop = ex + ey - .28 * min(ex, ey); fl = .035 * math.sin((x - y) * 17) * min(1, drop * 6)
        cx = math.copysign(min(abs(x), r) + ex * .13 + (fl if ey > ex else 0) * .6 + min(ex, ey) * .25, x); cy = math.copysign(min(abs(y), r) + ey * .13 + min(ex, ey) * .25, y) + (fl if ex >= ey else 0) * .6; return (tx + cx, ty + cy, g + .7 - drop * .97)
    sheet(tc, 70, 70, cloth('tablecloth', '#f4efe4', trans=.25), thick=.0015); cup(tx - .08, ty - .05, g + .703, CREAM, handle=.4); pot(tx + .1, ty + .08, g + .703, .04, .07, SAGE); pilea((tx + .1, ty + .08, g + .765), .085)
    for s in ((-1, 1) if not TALL else (1,)): stool(tx + s * .55, ty + .05, g, .5)
    ax, ay = (1.9, F - 1.55) if not TALL else (-.36, F - 1.35); art = picture('aboard', f'{PRINTS}/aboard.png', .7); aw, ah, tilt = .5, .86, .2
    for s in (-1, 1):
        for q in (-1, 1): rod((ax + q * (aw / 2 - .02), ay + s * (.0 + .2), g), (ax + q * (aw / 2 - .02), ay + s * .012, g + ah + .04), .018, W['Z'])
    def ab(u, v): z = .08 + v * (ah - .1); return (ax + (u - .5) * (aw - .03), ay - .2 + .188 * z / (ah + .04) - .012, g + z)
    sheet(ab, 1, 1, art, thick=.01)
    for v in (.08, ah - .02): y = ay - .2 + .188 * v / (ah + .04) - .004; box(ax - aw / 2, ax + aw / 2, y - .022, y + .012, g + v - .018, g + v + .018, W['X'])
    bx, by = (-.35, F - .75) if not TALL else (.15, F - 1.7); lathe([(0, .004), (.1, 0), (.115, .01), (.1, .065), (.092, .068), (.085, .03), (0, .025)], BLUEC, (bx, by, g)); lathe([(0, .05), (.09, .05)], plain('water', '#8fa5a8', .02, coat=1), (bx, by, g))
    # a tree out of frame, for dappled light
    LAYER = 'hidden'
    n = 5200; c = np.array([-4.2, F - 6.2, 7.2]); p = c + rng.normal(0, 1, (n, 3)) * [1.9, 1.7, 1.2]; keep = (np.sin(p[:, 0] * 2.1) * np.sin(p[:, 1] * 2.3 + 1) * np.sin(p[:, 2] * 2.2)) > -.12; p = p[keep]; foliage(p, rng.normal(0, 1, p.shape), .2, 'oval', BOX)

def window_shadow():
    """Stands in for the shop front when looking at the counter, so the sun falls in through a window."""
    global LAYER
    LAYER = 'hidden'
    for a, b, c, d in ((-9, 9, 0, .9), (-9, 9, 2.95, 9), (-9, -2.9, 0, 9), (-1.0, -.85, 0, 9), (.35, .41, 0, 9), (1.5, 1.56, 0, 9), (2.6, 9, 0, 9), (-9, 9, 1.95, 2.0)): box(a, b, F, F + .05, c, d, W['X'], 0)
    n = 1100; p = np.stack([rng.uniform(-4, 2.6, n), F - .5 + rng.normal(0, .3, n), rng.uniform(1.2, 3.2, n)], 1); p = p[np.sin(p[:, 0] * 3.1) * np.sin(p[:, 2] * 3.7) > .1]; foliage(p, rng.normal(0, 1, p.shape), .16, 'oval', BOX)

# ---------- light and camera ----------
def light():
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputWorld'); b = t.nodes.new('ShaderNodeBackground'); g = t.nodes.new('ShaderNodeValToRGB'); c = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ')
    e = g.color_ramp.elements; e[0].position = .0; e[0].color = (.30, .27, .22, 1); e[1].position = .5; e[1].color = (.42, .6, .95, 1); m = e.new(.06); m.color = (.95, .93, .88, 1)
    t.links.new(c.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs['Z'], g.inputs['Fac']); t.links.new(g.outputs['Color'], b.inputs['Color']); b.inputs['Strength'].default_value = .85; t.links.new(b.outputs[0], o.inputs[0])
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 5.2; l.angle = .012; l.color = (1, .87, .70); o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector((.50, 1, -.92) if VIEW == 'outside' else (.62, 1, -.5)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
    if VIEW == 'inside':
        area((-1.6, -3.3, 2.5), (.1, .0, .9), 1.7, 150, (1, .94, .86)); area((1.9, -2.9, 2.2), (.4, .0, .9), 1.2, 45, (1, .88, .74)); area((0, 1.0, 2.75), (0, 1.9, 1.6), 1.4, 9, (1, .8, .58))
    else: area((0, -1.4, 2.7), (0, 0, .9), 2, 60, (1, .78, .52))

CAMS = {  # position, target, horizontal field of view in degrees
    'outside-wide': ((.1, -10.4, 1.5), (.0, F, 1.52), 54), 'outside-tall': ((-.96, -10.6, 1.5), (-.94, F, 1.72), 30),
    'inside-wide': ((.2, -2.75, 1.66), (.2, .6, 1.40), 62), 'inside-tall': ((.06, -3.3, 1.68), (.06, .6, 1.47), 29),
}
SIZE = {'wide': (2400, 1500), 'tall': (1260, 2240)}[SHAPE]

def camera():
    loc, aim, fov = CAMS[f'{VIEW}-{SHAPE}']; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o
    o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'HORIZONTAL'; c.angle = math.radians(fov); c.clip_start = .01; bpy.context.view_layer.update(); return o, math.tan(math.radians(fov) / 2)

VOL = {}; RECT = []
def dog(cam, tx, kind):
    """The real dog: a photo cut-out given depth, with each paw resting on the counter."""
    im = Image.open(f'{PRINTS}/{kind}.png'); z = np.asarray(Image.open(f'{PRINTS}/{kind}_z.png'), float) / 255; al = np.asarray(im)[..., 3] / 255; H, Wd = al.shape
    ax, ay, width = {('clean', False): (.37, -.02, .90), ('dirty', False): (.37, .0, .80), ('clean', True): (.09, .0, .66), ('dirty', True): (.1, .02, .6)}[(kind, TALL)]
    mw = cam.matrix_world; eye = mw.translation; n = mw.to_3x3() @ Vector((0, 0, 1)); right = mw.to_3x3() @ Vector((1, 0, 0)); up = mw.to_3x3() @ Vector((0, 1, 0)); base = Vector((ax, ay, 1.0)); height = width * H / Wd
    c0 = [mw.inverted() @ (base + right * s * width / 2 + up * h * height) for s, h in ((-1, 1), (1, 0))]; ty = tx * SIZE[1] / SIZE[0]; RECT[:] = [.5 + c0[0].x / -c0[0].z / tx / 2, .5 - c0[0].y / -c0[0].z / ty / 2, .5 + c0[1].x / -c0[1].z / tx / 2, .5 - c0[1].y / -c0[1].z / ty / 2]   # where the photo lands in the picture
    low = np.array([np.max(np.where(al[:, x] > .5)[0], initial=-1) for x in range(Wd)], float); ok = low > H * .72
    lo = np.interp(np.arange(Wd), np.where(ok)[0], low[ok]); dist = []
    for x in range(Wd):
        p = base + right * ((x / Wd - .5) * width) + up * ((1 - lo[x] / H) * height); d = p - eye; dist.append((1.0 - eye.z) / d.z)
    q = Wd / 650; dist = nd.gaussian_filter1d(nd.minimum_filter1d(np.array(dist), int(41 * q)), 18 * q); z = nd.gaussian_filter(z, 4 * q); nu, nv = 120, 84
    solid = nd.binary_erosion(al > .5, iterations=int(5 * q)); ix = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); z = z[ix[0], ix[1]]
    low_row = np.clip((lo[None] - np.arange(H)[:, None]) / (H * .25), 0, 1)   # no extra relief at the paws
    def at(u, v):
        x, y = min(Wd - 1, int(u * Wd)), min(H - 1, int((1 - v) * H)); p = base + right * ((u - .5) * width) + up * (v * height); k = dist[x] * (1 - .045 * (z[y, x] - .5) * low_row[y, x]); return tuple(eye + (p - eye) * k)
    m = M('dog' + kind); uv = m.n('ShaderNodeTexCoord'); t = m.n('ShaderNodeTexImage', image=bpy.data.images.load(f'{PRINTS}/{kind}.png')); m.l(uv, 'UV', t, 'Vector'); e = m.n('ShaderNodeEmission'); m.l(t, 'Color', e, 'Color'); tr = m.n('ShaderNodeBsdfTransparent'); mix = m.n('ShaderNodeMixShader'); m.l(t, 'Alpha', mix, 'Fac'); m.l(tr, 'BSDF', mix, 1); m.l(e, 'Emission', mix, 2); m.l(mix, 'Shader', m.out, 'Surface')
    o = sheet(at, nu, nv, m.m); o['L'] = kind
    # a full body behind the photo, never seen, so the shadow falls like a real dog's and not like a cardboard cut-out's
    deep = nd.distance_transform_edt(np.pad(al > .5, 1))[1:-1, 1:-1] * width / Wd; away = Vector((-n.x, -n.y, 0)).normalized(); cells = {}; v, f = [], []
    def corner(i, j, back):
        if (i, j, back) not in cells:
            p = Vector(at(i / nu, j / nv)); e = deep[min(H - 1, int((1 - j / nv) * H)), min(Wd - 1, int(i / nu * Wd))]; e = min(e, .11); th = 2 * math.sqrt(max(0, .11 ** 2 - (.11 - e) ** 2)); cells[(i, j, back)] = len(v); v.append(tuple(p + away * th * (.75 if back else -.2)))
        return cells[(i, j, back)]
    for i in range(nu):
        for j in range(nv):
            if al[min(H - 1, int((1 - (j + .5) / nv) * H)), int((i + .5) / nu * Wd)] > .5:
                for back in (0, 1): f.append([corner(i + a, j + b, back) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))])
    body = put(mesh(v, f), plain('body' + kind, '#b9905f', .9), 'body'); body['L'] = 'vol'; VOL[kind] = body
    co = [at(u, v) for u in (0, 1) for v in (0, 1)]; BOXES['pet'] = [tuple(min(c[i] for c in co) for i in range(3)), tuple(max(c[i] for c in co) for i in range(3))]
    return o

# ---------- render ----------
def main():
    global LAYER
    inside(); tablet()
    front() if VIEW == 'outside' else window_shadow()
    light(); cam, tx = camera()
    dogs = {k: dog(cam, tx, k) for k in (('clean', 'dirty') if VIEW == 'inside' else ('clean',))}
    if VIEW == 'outside': dogs['clean']['L'] = 'vol'   # pack.py lays the photo in, so it keeps its colours
    ty = tx * SIZE[1] / SIZE[0]
    r = S.render; r.engine = 'CYCLES'; cy = S.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 7; cy.diffuse_bounces = 4; cy.transparent_max_bounces = 16; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6; cy.film_transparent_glass = True
    r.resolution_x, r.resolution_y = int(SIZE[0] * SCALE), int(SIZE[1] * SCALE); r.use_persistent_data = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
    look = ('AgX', 'AgX - Medium High Contrast'); S.view_settings.view_transform = look[0]; S.view_settings.look = look[1]; S.view_settings.exposure = .35 if VIEW == 'outside' else .55
    layers = {'outside': ['room', 'lamps', 'bar', 'door', 'facade', 'props'], 'inside': ['room', 'lamps', 'counter', 'stools', 'things', 'tablet', 'clean', 'dirty']}[VIEW]
    merge = {'bar': ('counter', 'stools', 'things', 'tablet')} if VIEW == 'outside' else {}
    objs = [o for o in S.objects if 'L' in o]; dg = bpy.context.evaluated_depsgraph_get(); inv = cam.matrix_world.inverted(); rot = cam.matrix_world.to_3x3(); eye = cam.matrix_world.translation
    gw, gh = (160, 100) if not TALL else (90, 160); info = {'fov': tx, 'aspect': SIZE[0] / SIZE[1], 'grid': [gw, gh], 'layers': [], 'pet': [round(q, 5) for q in RECT], 'quads': {k: [[round(c, 4) for c in inv @ Vector(p)] for p in q] for k, q in QUADS.items()}, 'boxes': {}}
    for k, (a, b) in BOXES.items():
        p = [inv @ Vector((x, y, z)) for x in (a[0], b[0]) for y in (a[1], b[1]) for z in (a[2], b[2])]; u = [(.5 + q.x / -q.z / tx / 2, .5 - q.y / -q.z / ty / 2) for q in p]; info['boxes'][k] = [round(v, 4) for v in (min(q[0] for q in u), min(q[1] for q in u), max(q[0] for q in u), max(q[1] for q in u))]
    for name in layers:
        mine = merge.get(name, (name,)); mem = [o for o in objs if o['L'] in mine]
        # depth on a coarse grid: how far the nearest surface is along each ray
        V, Fc = [], []
        for o in mem:
            if o.name.startswith('leaves') and VIEW == 'outside' and name in ('room', 'bar'): continue
            me = o.evaluated_get(dg).to_mesh(); off = len(V); mw = o.matrix_world; V += [mw @ v.co for v in me.vertices]; Fc += [[i + off for i in p.vertices] for p in me.polygons]; o.evaluated_get(dg).to_mesh_clear()
        tree = BVHTree.FromPolygons(V, Fc); D = np.full((gh + 1, gw + 1), np.nan)
        for j in range(gh + 1):
            for i in range(gw + 1):
                d = rot @ Vector(((i / gw * 2 - 1) * tx, (1 - j / gh * 2) * ty, -1)); hit = tree.ray_cast(eye, d); 
                if hit[0]: D[j, i] = -(inv @ hit[0]).z
        ix = nd.distance_transform_edt(np.isnan(D), return_distances=False, return_indices=True); D = D[ix[0], ix[1]]
        D = nd.median_filter(D, 3); D.astype('<f4').tofile(f'{OUT}/{name}.depth'); info['layers'].append(name)
        if ONLY and name not in ONLY: continue
        isdog = name in dogs and VIEW == 'inside'; alone = name == 'tablet'
        for o in objs:
            o.visible_camera = o['L'] in mine; o.hide_render = o['L'] == 'vol' or (VIEW == 'inside' and o['L'] in dogs and o['L'] != (name if isdog else 'none'))
        if alone:
            r.filepath = f'{OUT}/{name}-photo.png'; bpy.ops.render.render(write_still=True)
            hid = {o: o.hide_render for o in objs}
            for o in objs: o.hide_render = o not in mem and o is not COUNTER; o.visible_camera = o is COUNTER
            COUNTER.is_shadow_catcher = True; r.filepath = f'{OUT}/{name}-shadow.png'; bpy.ops.render.render(write_still=True); COUNTER.is_shadow_catcher = False; COUNTER.visible_camera = False
            for o in objs: o.hide_render = hid[o]
        elif isdog:   # the photo keeps its own light and colour; only its shadow is ray traced
            d = dogs[name]; hid = {o: o.hide_render for o in objs}
            S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; ex = S.view_settings.exposure; S.view_settings.exposure = 0; sp = cy.samples; cy.samples = 64; cy.use_denoising = False
            r.filepath = f'{OUT}/{name}-photo.png'; bpy.ops.render.render(write_still=True)
            S.view_settings.view_transform = look[0]; S.view_settings.look = look[1]; S.view_settings.exposure = ex; cy.samples = sp; cy.use_denoising = True; d.visible_camera = False; VOL[name].visible_camera = False
            catch = [COUNTER]
            for o in objs: o.hide_render = o not in (VOL[name], COUNTER)
            for o in catch: o.visible_camera = True; o.is_shadow_catcher = True
            r.filepath = f'{OUT}/{name}-shadow.png'; bpy.ops.render.render(write_still=True)
            for o in catch: o.visible_camera = False; o.is_shadow_catcher = False
            for o in objs: o.hide_render = hid[o]
        else: r.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
    json.dump(info, open(f'{OUT}/view.json', 'w'))
main()
