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

def leaf(name, a, b, trans=.35, rough=.42):
    m = M(name); at = m.n('ShaderNodeAttribute', attribute_name='tone'); r = m.ramp(at, 'Fac', [(0, rgb(a)), (1, rgb(b))]); m.l(r, 'Color', m.p, 'Base Color')
    tr = m.n('ShaderNodeBsdfTranslucent'); hs = m.n('ShaderNodeHueSaturation', _Saturation=1.15, _Value=1.5); m.l(r, 'Color', hs, 'Color'); m.l(hs, 'Color', tr, 'Color')
    mix = m.n('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = trans; m.l(m.p, 'BSDF', mix, 1); m.l(tr, 'BSDF', mix, 2); m.l(mix, 'Shader', m.out, 'Surface')
    m.set(Roughness=rough, Specular_IOR_Level=.45); return m.m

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
LEAVES = [leaf('ivy', '#3c6a1e', '#7fa83a'), leaf('box', '#27491a', '#5d8a30'), leaf('agave', '#4f7a68', '#86ab92', .08, .5), leaf('fern', '#3a7a1d', '#8dbb3c'), leaf('deep', '#1d3d1c', '#3f6e33', .2, .3)]
STEM = plain('stem', '#5a4630', .8)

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

# ---------- plants: every leaf is real geometry ----------
def leafshape(kind, n=5):
    """Vertices of one leaf along +X, 1 long, cupped and drooping."""
    t = np.linspace(0, 1, n + 1)
    w = {'oval': np.sin(np.pi * t ** .8) * .27, 'heart': np.array([.16, .46, .44, .30, .15, 0])[:n + 1] if n == 5 else None, 'blade': np.sin(np.pi * np.clip(t * .85 + .12, 0, 1)) * .13, 'narrow': np.sin(np.pi * t ** .9) * .12}[kind]
    v = []; f = []
    for i in range(n + 1): v += [(t[i], -w[i], w[i] * .35 - .22 * t[i] ** 2), (t[i], 0, -.22 * t[i] ** 2), (t[i], w[i], w[i] * .35 - .22 * t[i] ** 2)]
    for i in range(n): a = i * 3; f += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
    return np.array(v), np.array(f)
def foliage(pos, direction, size, kind, mat, roll=None, tone=None):
    pos = np.asarray(pos, float); d = np.asarray(direction, float); k = len(pos); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    size = np.broadcast_to(size, k); v, f = leafshape(kind)
    up = np.tile([0., 0., 1.], (k, 1)) + rng.normal(0, .35, (k, 3)); y = np.cross(up, d); y /= np.linalg.norm(y, axis=1, keepdims=True) + 1e-9; z = np.cross(d, y)
    P = pos[:, None] + size[:, None, None] * (v[None, :, :1] * d[:, None] + v[None, :, 1:2] * y[:, None] + v[None, :, 2:] * z[:, None])
    F = (f[None] + np.arange(k)[:, None, None] * len(v)).reshape(-1, 4)
    me = bpy.data.meshes.new('leaves'); me.vertices.add(k * len(v)); me.vertices.foreach_set('co', P.astype('f').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype('i')); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype='i')); me.update(calc_edges=True)
    at = me.attributes.new('tone', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.repeat(np.clip(rng.normal(.45, .25, k) if tone is None else tone, 0, 1), len(v)).astype('f'))
    return put(me, mat, 'leaves', True)
def bush(c, r, n, size, mat, kind='oval', squash=.85):
    d = rng.normal(0, 1, (n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); d[:, 2] = np.abs(d[:, 2]) * 1.15 - .28
    lump = 1 + .22 * np.sin(d[:, 0] * 5 + c[0]) * np.sin(d[:, 1] * 4 + 2) + .18 * np.sin(d[:, 2] * 7 + c[1]); rad = r * lump * rng.uniform(.55, 1., n) ** .5
    p = np.array(c) + d * rad[:, None] * [1, 1, squash]; out = d + rng.normal(0, .55, (n, 3)) + [0, 0, .25]
    foliage(p, out, size * rng.uniform(.65, 1.2, n), kind, mat, tone=np.clip(.15 + .6 * (rad / r - .5) + .25 * d[:, 2] + rng.normal(0, .12, n), 0, 1))
    for i in range(9): q = d[i * 7] * r * .8; tube([(c[0], c[1], c[2] - r * .6), tuple(np.array(c) + q * .4), tuple(np.array(c) + q)], .005, STEM)
def vine(a, length, n, size=.075, sway=.12, mat=None):
    k = 9; x = np.cumsum(rng.normal(0, sway / 3, k)); y = np.cumsum(rng.normal(0, sway / 4, k)); pts = [(a[0] + x[i] * (i > 0), a[1] + y[i] * (i > 0), a[2] - length * i / (k - 1)) for i in range(k)]
    tube(pts, .003, STEM); P = np.array(pts); t = rng.uniform(0, k - 1.001, n); i = t.astype(int); p = P[i] + (P[i + 1] - P[i]) * (t - i)[:, None]
    th = rng.uniform(0, math.tau, n); d = np.stack([np.cos(th), np.sin(th) - .5, rng.uniform(-.9, .1, n)], 1); foliage(p + d * .03, d, size * rng.uniform(.55, 1.25, n) * (1 - .45 * t / k), 'heart', mat or LEAVES[0])
def fern(c, r, fronds=26, mat=None):
    P, D, Z, T = [], [], [], []
    for i in range(fronds):
        th = i * 2.4; lift = rng.uniform(.45, 1.25); L = r * rng.uniform(.75, 1.15); s = np.linspace(.08, 1, 26); ax = np.array([math.cos(th), math.sin(th), 0])
        pt = np.array(c) + ax * (s * L * .95)[:, None] + np.array([0, 0, 1]) * ((lift * s - (.55 + .55 * lift) * s ** 2.1) * L)[:, None]
        tube([tuple(pt[j]) for j in (0, 8, 16, 25)], .0022, LEAVES[3]); side = np.cross(ax, [0, 0, 1]); w = np.sin(np.pi * np.clip(s * .9 + .08, 0, 1)) * L * .24
        for sg in (-1, 1): P.append(pt); D.append(np.tile(side * sg + ax * .35 + np.array([0, 0, -.12]), (26, 1))); Z.append(w); T.append(np.full(26, rng.uniform(.25, .85)))
    foliage(np.concatenate(P), np.concatenate(D), np.concatenate(Z), 'narrow', mat or LEAVES[3], tone=np.concatenate(T))
def agave(c, r, n=24):
    i = np.arange(n); th = i * 2.4; el = np.linspace(.15, 1.35, n); d = np.stack([np.cos(th) * np.cos(el), np.sin(th) * np.cos(el), np.sin(el)], 1); foliage(np.array(c) + d * .02, d, r * np.linspace(1, .72, n), 'blade', LEAVES[2])
def rubber(c, h, n=26, size=.17, mat=None):
    tube([c, (c[0] + .02, c[1], c[2] + h * .5), (c[0] - .01, c[1] + .01, c[2] + h)], .008, STEM); z = np.linspace(.12, 1, n); th = np.arange(n) * 2.4; d = np.stack([np.cos(th), np.sin(th), rng.uniform(.15, .7, n) + z * .5], 1)
    foliage(np.array(c) + np.stack([0 * z, 0 * z, z * h], 1), d, size * rng.uniform(.75, 1.1, n), 'oval', mat or LEAVES[4])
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
                    pot(x + .03, 1.77, z + .028, .05, .085, [TERRA, CREAM][i % 2]); bush((x + .03, 1.77, z + .17), .075, 90, .05, LEAVES[i % 2]); x += .19
                else:
                    for s in range(5): h = rng.uniform(.15, .2); t = rng.uniform(.016, .03); box(x - .02, x - .02 + t, 1.7, 1.83, z + .028, z + .028 + h, plain('bk', ['#7a3b2a', '#e0d3b4', '#33475c', '#8a9a7c', '#c39a52'][(s + i) % 5], .8), .002); x += t + .001
                    x += .06
        for z in (1.78, 2.14, 2.5):
            for x in (a + .12, b - .12): box(x - .012, x + .012, 1.68, 1.9, z - .09, z, BLACK, .003)
    for x in ((-2.35, 1.45) if not TALL else (1.55,)):
        for k in range(5): vine((x + k * .05, 1.7, 2.6), rng.uniform(.5, 1.0), 42, .06, .1)
    pot((-2.3 if not TALL else 1.65), 1.76, 2.53, .07, .11, CREAM)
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
    x, y = (-.98, .02) if not TALL else (-.46, .2); a = .22; h = .36 if not TALL else .31; w = h * .76; ca, sa = math.cos(a), math.sin(a)
    box(x - w / 2 - .02, x + w / 2 + .02, y - .05, y + .07, 1.0, 1.028, W['X'])
    c = (x, y + .02 + sa * h / 2, 1.025 + ca * h / 2); o = box(c[0] - w / 2 - .012, c[0] + w / 2 + .012, c[1] - .008, c[1] + .008, c[2] - h / 2 - .01, c[2] + h / 2 + .012, W['Z'], .004, rot=(-a, 0, 0))
    o = box(c[0] - w / 2, c[0] + w / 2, c[1] - .0105, c[1] - .0085, c[2] - h / 2, c[2] + h / 2, PAPER, 0, rot=(-a, 0, 0)); o.location.y -= 0
    R = Euler((-a, 0, 0)).to_matrix(); QUADS['menu'] = [tuple(Vector(c) + R @ Vector(((sx * w / 2) * .94, -.012, sz * h / 2 * .94))) for sz in (1, -1) for sx in (-1, 1)]
    BOXES['menu'] = [(x - w / 2 - .02, y, 1.0), (x + w / 2 + .02, y + .05, 1.03 + h)]
    # notebook: two curved pages, pencil
    x, y, r = (-.47, -.12, .12) if not TALL else (-.36, -.24, .1); nw, nd_ = (.19, .25) if not TALL else (.16, .21); cr, sr = math.cos(r), math.sin(r); rt = lambda p: (x + p[0] * cr - p[1] * sr, y + p[0] * sr + p[1] * cr, 1.0 + p[2])
    for s in (-1, 1):
        sheet(lambda u, v, s=s: rt((s * (u * nw * 1.04), (v - .5) * nd_ * 1.05, .004)), 2, 2, BROWNC, thick=.004)
        for k in range(5): sheet(lambda u, v, s=s, k=k: rt((s * u * (nw - k * .0008), (v - .5) * nd_, .006 + k * .002 + .014 * math.sin(min(1, u * 1.5) * math.pi) * (1 - .35 * u))), 24, 2, PAPER)
    QUADS['notepad'] = [rt((.02, nd_ * .44, .0245)), rt((nw * .95, nd_ * .44, .0185)), rt((.02, -nd_ * .44, .0245)), rt((nw * .95, -nd_ * .44, .0185))]
    a0, a1 = rt((-nw * .75, -nd_ * .3, .027)), rt((-nw * .1, nd_ * .25, .027)); rod(a0, a1, .0042, plain('pencil', '#c0562f', .4, coat=.4)); 
    BOXES['notepad'] = [rt((-nw, -nd_ / 2, 0)), rt((nw, nd_ / 2, .05))]
    # books and a cup
    x, y = (1.45, .03) if not TALL else (.74, 1.6); z = 1.0 if not TALL else .945; k = 1 if not TALL else 1.15
    for i, (c, t, w, d) in enumerate([('#33475c', .035, .25, .19), ('#e3d6b8', .028, .235, .175), ('#a8442f', .03, .22, .17), ('#8a9a7c', .024, .2, .155)]):
        w *= k; d *= k; ro = rng.uniform(-.16, .16); cv = plain('cover', c, .6, bump=.15, scale=200); m4 = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(ro, 4, 'Z')
        for zz in (z, z + t - .003): o = box(-w / 2, w / 2, -d / 2, d / 2, zz, zz + .003, cv, .001); o.matrix_world = m4 @ Matrix.Translation(o.location)
        o = box(-w / 2, w / 2, -d / 2, -d / 2 + .004, z, z + t, cv, .0015); o.matrix_world = m4 @ Matrix.Translation(o.location); o = box(-w / 2 + .004, w / 2 - .004, -d / 2 + .004, d / 2 - .005, z + .003, z + t - .003, PAPER, 0); o.matrix_world = m4 @ Matrix.Translation(o.location); z += t
    cup(x - .01, y, z, CREAM, .043, .07, handle=.3); BOXES['learn'] = [(x - .14 * k, y, 1.0 if not TALL else .945), (x + .15 * k, y, z + .09)]
    if not TALL:
        pot(2.0, .1, 1.0, .075, .13, CREAM); rubber((2.0, .1, 1.11), .34, 20, .15); pot(-1.55, .05, 1.0, .08, .13, TERRA); fern((-1.55, .05, 1.12), .27, 22)

def tablet():
    """The tablet that takes orders, on an aluminium stand."""
    global LAYER
    LAYER = 'tablet'; x, y, w = (1.05, -.2, .30) if not TALL else (.55, -.12, .255); h = w * .72; a = .5; c = Vector((x, y, 1.022 + h / 2 * math.cos(a) + .012)); R = Euler((-a, 0, .0)).to_matrix(); at = lambda px, py, pz: tuple(c + R @ Vector((px, py, pz)))
    alu = plain('alu', '#c9c8c6', .3, 1.)
    slab(w, h, .0075, .014, alu, c, (-a, 0, 0)); slab(w - .004, h - .004, .001, .0125, plain('bezel', '#08090a', .08, coat=1), at(0, -.0042, 0), (-a, 0, 0))
    lathe([(0, 0), (.062, 0), (.065, .003), (.065, .007), (.062, .009), (0, .009)], alu, (x, y + .05, 1.0), 64, scale=w / .29); tube([(x, y + .06, 1.006), (x, y + .085, 1.0 + h * .35), at(0, .006, .01)], .008, alu); box(x - w * .3, x + w * .3, c.y - .5 * h * math.sin(a) - .016, c.y - .5 * h * math.sin(a) + .006, c.z - h / 2 * math.cos(a) - .011, c.z - h / 2 * math.cos(a) - .004, alu, .002)
    b = .0095; QUADS['tablet'] = [at(sx * (w / 2 - b), -.0055, sz * (h / 2 - b)) for sz in (1, -1) for sx in (-1, 1)]; BOXES['tablet'] = [at(-w / 2, 0, -h / 2), at(w / 2, 0, h / 2)]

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
        edge = x < -2.1 or x > 1.9; vine((x, F - .74 - rng.uniform(0, .1), 3.28 + rng.uniform(0, .1)), rng.uniform(.7, 2.0) if edge else rng.uniform(.15, .4), 70 if edge else 26, .1, .16)
    n = 1500; x = rng.uniform(-3.0, 3.1, n); keep = (np.abs(x + .1) > 1.2 + rng.normal(0, .5, n)); x = x[keep]; n = len(x); foliage(np.stack([x, F - .45 + rng.normal(0, .17, n), 3.2 + np.abs(rng.normal(0, .1, n))], 1), np.stack([rng.normal(0, 1, n), rng.normal(-.7, .7, n), rng.uniform(-.2, .9, n)], 1), .1 * rng.uniform(.6, 1.2, n), 'heart', LEAVES[0])
    if TALL:
        n = 900; x = rng.uniform(-3, 3, n); foliage(np.stack([x, F - .28 + rng.normal(0, .04, n), 3.3 + np.abs(rng.normal(0, .9, n)) * np.clip(np.abs(x + .2) - .6, .1, 1.2)], 1), np.stack([rng.normal(0, 1, n), rng.normal(-.9, .4, n), rng.uniform(-1, .2, n)], 1), .1 * rng.uniform(.6, 1.2, n), 'heart', LEAVES[0])
    # on the ledge
    for x, k in ((-.4, 0), (2.1, 1)) if not TALL else ((-.45, 0), (.75, 1)): pot(x, F - .2, 1.005, .07, .11, [TERRA, CREAM][k]); (bush((x, F - .2, 1.2), .12, 260, .06, LEAVES[1]) if k else agave((x, F - .2, 1.1), .2))
    cup(.15, F - .18, 1.005, CREAM, handle=.4); cup(.4, F - .2, 1.005, SAGE, handle=2.6)
    g = -.13
    # planters
    trough(-3.5, -2.5, F - .95, F - .45, .5, g); bush((-3.05, F - .7, .72), .52, 2600, .085, LEAVES[1]); bush((-2.7, F - .78, .62), .3, 900, .075, LEAVES[0])
    trough(2.62, 3.6, F - 1.0, F - .45, .55, g); rubber((2.9, F - .7, .35), 1.15, 60, .24); rubber((3.3, F - .72, .35), .9, 46, .22, LEAVES[1]); bush((3.05, F - .8, .6), .32, 900, .08, LEAVES[0])
    pot(-2.42, F - 1.12, g, .17, .3, TERRA); fern((-2.42, F - 1.12, .15), .48, 34)
    pot(2.35, F - .75, g, .16, .29, TERRA); agave((2.35, F - .75, .14), .42, 30); pot(2.72, F - 1.3, g, .15, .24, POTC); fern((2.72, F - 1.3, .1), .46, 34)
    # table with a cloth, stools, sign, water bowl
    tx, ty = (.95, F - 1.15) if not TALL else (.55, F - .95)
    for s in (-1, 1):
        for q in (-1, 1): rod((tx + s * .2, ty + q * .17, g), (tx - s * .19, ty + q * .17, g + .68), .016, OAK['Z'])
    def tc(u, v):
        x, y = (u - .5) * .92, (v - .5) * .92; r = .27; ex, ey = max(0, abs(x) - r), max(0, abs(y) - r); drop = ex + ey - .28 * min(ex, ey); fl = .035 * math.sin((x - y) * 17) * min(1, drop * 6)
        cx = math.copysign(min(abs(x), r) + ex * .13 + (fl if ey > ex else 0) * .6 + min(ex, ey) * .25, x); cy = math.copysign(min(abs(y), r) + ey * .13 + min(ex, ey) * .25, y) + (fl if ex >= ey else 0) * .6; return (tx + cx, ty + cy, g + .7 - drop * .97)
    sheet(tc, 70, 70, cloth('tablecloth', '#f4efe4', trans=.25), thick=.0015); cup(tx - .08, ty - .05, g + .703, CREAM, handle=.4); pot(tx + .1, ty + .08, g + .703, .04, .07, SAGE); bush((tx + .1, ty + .08, g + .83), .07, 90, .045, LEAVES[1])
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
    n = 5200; c = np.array([-4.2, F - 6.2, 7.2]); p = c + rng.normal(0, 1, (n, 3)) * [1.9, 1.7, 1.2]; keep = (np.sin(p[:, 0] * 2.1) * np.sin(p[:, 1] * 2.3 + 1) * np.sin(p[:, 2] * 2.2)) > -.12; p = p[keep]; foliage(p, rng.normal(0, 1, p.shape), .2, 'oval', LEAVES[1])

def window_shadow():
    """Stands in for the shop front when looking at the counter, so the sun falls in through a window."""
    global LAYER
    LAYER = 'hidden'
    for a, b, c, d in ((-9, 9, 0, .9), (-9, 9, 2.95, 9), (-9, -2.9, 0, 9), (-1.0, -.85, 0, 9), (.35, .41, 0, 9), (1.5, 1.56, 0, 9), (2.6, 9, 0, 9), (-9, 9, 1.95, 2.0)): box(a, b, F, F + .05, c, d, W['X'], 0)
    n = 1100; p = np.stack([rng.uniform(-4, 2.6, n), F - .5 + rng.normal(0, .3, n), rng.uniform(1.2, 3.2, n)], 1); p = p[np.sin(p[:, 0] * 3.1) * np.sin(p[:, 2] * 3.7) > .1]; foliage(p, rng.normal(0, 1, p.shape), .16, 'oval', LEAVES[1])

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

def dog(cam, tx, kind):
    """The real dog: a photo cut-out given depth, with each paw resting on the counter."""
    im = Image.open(f'{PRINTS}/{kind}.png'); z = np.asarray(Image.open(f'{PRINTS}/{kind}_z.png'), float) / 255; al = np.asarray(im)[..., 3] / 255; H, Wd = al.shape
    ax, ay, width = {('clean', False): (.44, -.03, .92), ('dirty', False): (.44, .0, .82), ('clean', True): (.12, .0, .68), ('dirty', True): (.13, .02, .62)}[(kind, TALL)]
    mw = cam.matrix_world; eye = mw.translation; n = mw.to_3x3() @ Vector((0, 0, 1)); right = mw.to_3x3() @ Vector((1, 0, 0)); up = mw.to_3x3() @ Vector((0, 1, 0)); base = Vector((ax, ay, 1.0)); height = width * H / Wd
    low = np.array([np.max(np.where(al[:, x] > .5)[0], initial=-1) for x in range(Wd)], float); ok = low > H * .72
    lo = np.interp(np.arange(Wd), np.where(ok)[0], low[ok]); dist = []
    for x in range(Wd):
        p = base + right * ((x / Wd - .5) * width) + up * ((1 - lo[x] / H) * height); d = p - eye; dist.append((1.0 - eye.z) / d.z)
    dist = nd.gaussian_filter1d(nd.minimum_filter1d(np.array(dist), 41), 18); z = nd.gaussian_filter(z, 4); nu, nv = 120, 84
    solid = nd.binary_erosion(al > .5, iterations=5); ix = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); z = z[ix[0], ix[1]]
    low_row = np.clip((lo[None] - np.arange(H)[:, None]) / (H * .25), 0, 1)   # no extra relief at the paws
    def at(u, v):
        x, y = min(Wd - 1, int(u * Wd)), min(H - 1, int((1 - v) * H)); p = base + right * ((u - .5) * width) + up * (v * height); k = dist[x] * (1 - .045 * (z[y, x] - .5) * low_row[y, x]); return tuple(eye + (p - eye) * k)
    m = M('dog' + kind); uv = m.n('ShaderNodeTexCoord'); t = m.n('ShaderNodeTexImage', image=bpy.data.images.load(f'{PRINTS}/{kind}.png')); m.l(uv, 'UV', t, 'Vector'); e = m.n('ShaderNodeEmission'); m.l(t, 'Color', e, 'Color'); tr = m.n('ShaderNodeBsdfTransparent'); mix = m.n('ShaderNodeMixShader'); m.l(t, 'Alpha', mix, 'Fac'); m.l(tr, 'BSDF', mix, 1); m.l(e, 'Emission', mix, 2); m.l(mix, 'Shader', m.out, 'Surface')
    o = sheet(at, nu, nv, m.m); o['L'] = kind; co = [at(u, v) for u in (0, 1) for v in (0, 1)]; BOXES['pet'] = [tuple(min(c[i] for c in co) for i in range(3)), tuple(max(c[i] for c in co) for i in range(3))]
    return o

# ---------- render ----------
def main():
    global LAYER
    inside(); tablet()
    front() if VIEW == 'outside' else window_shadow()
    light(); cam, tx = camera()
    dogs = {k: dog(cam, tx, k) for k in (('clean', 'dirty') if VIEW == 'inside' else ('clean',))}
    if VIEW == 'outside': dogs['clean']['L'] = 'things'
    ty = tx * SIZE[1] / SIZE[0]
    r = S.render; r.engine = 'CYCLES'; cy = S.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 7; cy.diffuse_bounces = 4; cy.transparent_max_bounces = 16; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6; cy.film_transparent_glass = True
    r.resolution_x, r.resolution_y = int(SIZE[0] * SCALE), int(SIZE[1] * SCALE); r.use_persistent_data = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
    look = ('AgX', 'AgX - Medium High Contrast'); S.view_settings.view_transform = look[0]; S.view_settings.look = look[1]; S.view_settings.exposure = .35 if VIEW == 'outside' else .55
    layers = {'outside': ['room', 'lamps', 'bar', 'door', 'facade', 'props'], 'inside': ['room', 'lamps', 'counter', 'stools', 'things', 'tablet', 'clean', 'dirty']}[VIEW]
    merge = {'bar': ('counter', 'stools', 'things', 'tablet')} if VIEW == 'outside' else {}
    objs = [o for o in S.objects if 'L' in o]; dg = bpy.context.evaluated_depsgraph_get(); inv = cam.matrix_world.inverted(); rot = cam.matrix_world.to_3x3(); eye = cam.matrix_world.translation
    gw, gh = (160, 100) if not TALL else (90, 160); info = {'fov': tx, 'aspect': SIZE[0] / SIZE[1], 'grid': [gw, gh], 'layers': [], 'quads': {k: [[round(c, 4) for c in inv @ Vector(p)] for p in q] for k, q in QUADS.items()}, 'boxes': {}}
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
            o.visible_camera = o['L'] in mine; o.hide_render = (VIEW == 'inside' and o['L'] in dogs and o['L'] != (name if isdog else 'none'))
        if alone:
            r.filepath = f'{OUT}/{name}-photo.png'; bpy.ops.render.render(write_still=True)
            hid = {o: o.hide_render for o in objs}
            for o in objs: o.hide_render = o not in mem and o is not COUNTER; o.visible_camera = o is COUNTER
            COUNTER.is_shadow_catcher = True; r.filepath = f'{OUT}/{name}-shadow.png'; bpy.ops.render.render(write_still=True); COUNTER.is_shadow_catcher = False; COUNTER.visible_camera = False
            for o in objs: o.hide_render = hid[o]
        elif isdog:   # the photo keeps its own light and colour; only its shadow is ray traced
            d = dogs[name]; hid = {o: o.hide_render for o in objs}
            S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; ex = S.view_settings.exposure; S.view_settings.exposure = 0; sp = cy.samples; cy.samples = 24
            r.filepath = f'{OUT}/{name}-photo.png'; bpy.ops.render.render(write_still=True)
            S.view_settings.view_transform = look[0]; S.view_settings.look = look[1]; S.view_settings.exposure = ex; cy.samples = sp; d.visible_camera = False
            catch = [COUNTER]
            for o in objs: o.hide_render = o not in (d, COUNTER)
            for o in catch: o.visible_camera = True; o.is_shadow_catcher = True
            r.filepath = f'{OUT}/{name}-shadow.png'; bpy.ops.render.render(write_still=True)
            for o in catch: o.visible_camera = False; o.is_shadow_catcher = False
            for o in objs: o.hide_render = hid[o]
        else: r.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
    json.dump(info, open(f'{OUT}/view.json', 'w'))
main()
