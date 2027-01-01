"""Photographs the café's drinks and sweets for the till and the menu.  python food.py <work folder> <repo>/src/scene/food.webp"""
import sys, os
WORK, DEST = sys.argv[1:3]; sys.argv = ['food', 'inside', 'wide', WORK, WORK + '/food']
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')).read(); exec(src[:src.index('# ---------- the building.')])
NAMES = ['latte', 'matcha', 'hojicha', 'strawberry', 'coldbrew', 'yuzu', 'croissant', 'pudding', 'dango', 'onigiri']; CELL = 300
def milk(name, stops, rough=.25, sub=.15):
    m = M(name); c = m.n('ShaderNodeTexCoord'); s = m.n('ShaderNodeSeparateXYZ'); m.l(c, 'Object', s, 'Vector'); n = m.n('ShaderNodeTexNoise', _Scale=26., _Detail=4., _Distortion=1.2); m.l(c, 'Object', n, 'Vector'); k = m.n('ShaderNodeMath', operation='MULTIPLY_ADD'); k.inputs[1].default_value = .022; m.l(n, 'Fac', k, 0); m.l(s, 'Z', k, 2); r = m.n('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .011; r.inputs['From Max'].default_value = .131; m.l(k, 'Value', r, 'Value'); q = m.ramp(r, 'Result', [(p, rgb(h)) for p, h in stops]); m.l(q, 'Color', m.p, 'Base Color'); m.set(Roughness=rough, Subsurface_Weight=sub, Subsurface_Scale=.01); return m.m
ICE = plain('ice', '#eef4f4', .08, trans=.75); 
def rim(name):   # clear in the middle, bright at the edges, from either side
    m = M(name); t = m.n('ShaderNodeBsdfTransparent'); g = m.n('ShaderNodeBsdfGlossy', _Roughness=.03); w = m.n('ShaderNodeLayerWeight', _Blend=.12); k = m.n('ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = .4; m.l(w, 'Facing', k, 0); x = m.n('ShaderNodeMixShader'); m.l(k, 'Value', x, 'Fac'); m.l(t, 'BSDF', x, 1); m.l(g, 'BSDF', x, 2); m.l(x, 'Shader', m.out, 'Surface'); return m.m
GLS = rim('tumbler')
def tumbler(stops, ice=True, top=None):
    H = .125; lathe([(0, 0), (.031, 0), (.034, .003), (.041, H + .012), (.0395, H + .012), (.0328, .006), (0, .006)], GLS, (0, 0, 0), 64); lathe([(0, .007), (.0322, .007), (.0385, H - .006), (0, H - .006)], milk('fill', stops), (0, 0, 0), 64)
    if ice:
        for i in range(7): a = i * 2.4; q = .018 * math.sqrt(i / 7) + .004; box(-.0105, .0105, -.0105, .0105, -.009, .009, ICE, .003, rot=(rng.uniform(-.5, .5), rng.uniform(-.5, .5), a)).location = (math.cos(a) * q * 1.15, math.sin(a) * q * 1.15, H - .004 + .004 * (i % 3))
def art(path, base, cream, n=400):
    y, x = np.mgrid[:n, :n] / n * 2 - 1; y = -y; d = np.hypot(x, y); w = np.zeros((n, n))
    for i in range(6): w = np.maximum(w, np.exp(-((d * 0 + np.abs(y - .42 + i * .19 + .55 * x ** 2 * 1.6) - .0) / .034) ** 2) * (np.abs(x) < .58 - .07 * i))
    w = np.maximum(w, (np.hypot(x * 1.1 - np.sign(x) * .12, y - .48) < .17) * 1.); w = np.maximum(w, np.exp(-(x / .03) ** 2) * (y < .5) * (y > -.66)); w = nd.gaussian_filter(w * (d < .84), 3.5)[..., None]; edge = np.clip((d - .78) / .2, 0, 1)[..., None]
    c = np.array(base) * (1 - w) + np.array(cream) * w; c = c * (1 - .35 * edge); Image.fromarray((np.clip(c + rng.normal(0, .012, (n, n, 1)), 0, 1) * 255).astype('uint8')).save(path)
def mug(mat, base, cream, name):
    lathe([(0, .002), (.05, .002), (.079, .013), (.081, .016), (.048, .007), (0, .007)], mat, (0, 0, 0), 64); z = .007; r, h = .046, .058; lathe([(0, 0), (.026, 0), (.029, .004), (.042, .03), (r, h), (r - .0025, h + .001), (.0395, .031), (.026, .007), (0, .006)], mat, (0, 0, z), 64)
    f = f'{WORK}/{name}.png'; art(f, base, cream); q = .0425; sheet(lambda u, v: ((lambda a, d: (math.cos(a) * d * q, math.sin(a) * d * q, z + h - .006))(u * math.tau, v)), 48, 10, None); o = S.objects[-1]; lay = o.data.uv_layers[0]; co = [o.data.vertices[l.vertex_index].co for l in o.data.loops]
    for l, p in zip(lay.data, co): l.uv = (p.x / q * .5 + .5, p.y / q * .5 + .5)
    o.data.materials.append(picture('art', f, .3)); a = -.5; c_, s_ = math.cos(a), math.sin(a); tube([(c_ * .043, s_ * .043, z + .05), (c_ * .066, s_ * .066, z + .047), (c_ * .067, s_ * .067, z + .026), (c_ * .037, s_ * .037, z + .018)], .0042, mat)
def plate(r=.085, mat=None): lathe([(0, .002), (r * .6, .002), (r * .95, .01), (r, .0125), (r * .94, .0135), (r * .58, .006), (0, .006)], mat or CREAM, (0, 0, 0), 72)
def croissant():
    plate(); n, m = 110, 30; v = []; f = []
    for i in range(n + 1):
        t = i / n * 2 - 1; a = t * 1.18; ry = .062; c = np.array([math.sin(a) * ry * 1.15, -(math.cos(a) - 1) * ry * -1 + .012, 0]); k = (t * 4.6 + .5); step = abs((abs(t) * 5.2) % 1); rad = .030 * (1 - abs(t) ** 2.1) ** .72 * (1 + .16 * (1 - step) ** 1.5) + .0006; tx = np.array([math.cos(a), -math.sin(a), 0]); nx = np.array([tx[1], -tx[0], 0])
        for j in range(m): q = j / m * math.tau; p = c + nx * math.cos(q) * rad + np.array([0, 0, 1]) * (math.sin(q) * rad * .84 + .026 - .010 * abs(t)); v.append(p)
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n) for j in range(m)]; w = M('crust'); g = w.coords((34, 34, 90), shift=False); ns = w.n('ShaderNodeTexNoise', _Scale=1.2, _Detail=6., _Distortion=1.); w.l(g, 'Vector', ns, 'Vector'); q = w.ramp(ns, 'Fac', [(.28, rgb('#8a4716')), (.5, rgb('#c27a2c')), (.74, rgb('#e9b866'))]); w.l(q, 'Color', w.p, 'Base Color'); w.bump(ns, 'Fac', .5, .002); w.set(Roughness=.34, Coat_Weight=.35, Coat_Roughness=.3, Subsurface_Weight=.1, Subsurface_Scale=.01)
    o = put(mesh(v, f), w.m, 'croissant', True, rot=(0, 0, .3))
def pudding():
    plate(); cu = plain('custard', '#f0cf7c', .3, coat=.2); lathe([(0, .006), (.044, .006), (.045, .009), (.036, .05), (.033, .053), (0, .054)], cu, (0, 0, 0), 72); ca = plain('caramel', '#5d2708', .08, coat=1); lathe([(0, .0575), (.031, .0565), (.0355, .052), (.0372, .046), (.036, .046), (0, .05)], ca, (0, 0, 0), 72); lathe([(.03, .0066), (.058, .0075), (.06, .0068), (.06, .006)], ca, (0, 0, 0), 72)
    for i in range(7): a = i * .9 + .2; tube([(math.cos(a) * .0365, math.sin(a) * .0365, .049), (math.cos(a) * .0395, math.sin(a) * .0395, .05 - .012 - .006 * (i % 3))], .0028, ca)
    cr = plain('cream', '#fbf6ec', .5); [lathe([(.0115 - .0022 * i, 0), (.0125 - .0024 * i, .003), (.009 - .002 * i, .006), (0, .0065)], cr, (0, 0, .057 + .0045 * i), 32) for i in range(4)]; lathe([(0, 0), (.005, .001), (.007, .006), (.005, .011), (0, .012)], plain('cherry', '#a5121f', .12, coat=1), (0, 0, .073), 32); tube([(0, 0, .084), (.003, 0, .096), (.011, 0, .104)], .0006, plain('stalk', '#5b6b2a', .5))
def dango():
    plate(.095)
    for s, y in ((0, -.018), (1, .026)):
        rod((-.085, y, .024), (.09, y, .024), .0016, OAK['X'])
        for i, c in enumerate(('#eda5b4', '#f7f1e6', '#a5bd78')):
            o = lathe([(.0205 * math.sin(a), -.0195 * math.cos(a)) for a in np.linspace(0, math.pi, 20)], milk(c, [(0, c), (1, c)], .3, .3), (-.042 + i * .039, y, .026), 40)
def onigiri():
    plate(mat=SAGE); rice = plain('rice', '#f8f5ec', .45, bump=1., scale=420); n = 60
    for k, (x, y, a) in enumerate(((-.022, -.022, .12), (.026, .024, -.25))):
        ring = []
        for t in np.linspace(0, math.tau, n, endpoint=False): rr = .041 * (1 - .17 * math.cos(3 * (t - math.pi / 2)) * -1) / 1.1; ring.append((math.cos(t) * rr, math.sin(t) * rr))
        v = [(px * s, d, pz * s + .034) for d, s in ((-.0165, .80), (-.0145, .93), (-.009, 1), (.009, 1), (.0145, .93), (.0165, .80)) for px, pz in ring]; f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(5) for j in range(n)] + [tuple(range(n))[::-1], tuple(range(5 * n, 6 * n))]
        o = put(mesh(v, f), rice, 'rice', True, (x, y, .006), (-.25, 0, a)); g = box(-.0155, .0155, -.0176, .0176, -.0015, .034, plain('nori', '#12190f', .5, bump=.6, scale=160), .0015); g.matrix_world = Matrix.Translation((x, y, .006)) @ Euler((-.25, 0, a)).to_matrix().to_4x4() @ Matrix.Translation(g.location)
def yuzu():
    tumbler([(0, '#f3d55c'), (.5, '#f5e492'), (1, '#f8f0c4')]); w = plain('rind', '#eec02f', .35); fl = plain('flesh', '#f8e58c', .2, trans=.2); R = Euler((1.15, .25, .3)).to_matrix().to_4x4(); o = lathe([(0, -.0022), (.0215, -.0022), (.024, 0), (.0215, .0022), (0, .0022)], w, (0, 0, 0), 48); o.matrix_world = Matrix.Translation((.012, -.008, .139)) @ R
    for s in (-1, 1): q = lathe([(0, 0), (.0195, 0)], fl, (0, 0, 0), 40); q.matrix_world = o.matrix_world @ Matrix.Translation((0, 0, .0025 * s))
MAKE = {'latte': lambda: mug(CREAM, (.60, .34, .17), (.97, .92, .83), 'a1'), 'hojicha': lambda: mug(BROWNC, (.66, .45, .32), (.96, .90, .82), 'a2'), 'matcha': lambda: tumbler([(0, '#f7f3e8'), (.42, '#eef0d8'), (.56, '#9db35e'), (1, '#5f7d2c')]), 'strawberry': lambda: tumbler([(0, '#cf4257'), (.2, '#e88a98'), (.38, '#f8eee6'), (.58, '#eff0da'), (.7, '#8ea752'), (1, '#64822f')]), 'coldbrew': lambda: tumbler([(0, '#f3e6d4'), (.25, '#c99c70'), (.5, '#6f3f20'), (1, '#341a0c')]), 'yuzu': yuzu, 'croissant': croissant, 'pudding': pudding, 'dango': dango, 'onigiri': onigiri}
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .98, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .45
area((-.5, -.25, .6), (0, 0, .04), .35, 9, (1, .97, .92)); area((.5, .35, .35), (0, 0, .05), .3, 4, (.95, .97, 1)); lights = {o.name for o in S.objects}
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); S.collection.objects.link(cam); S.camera = cam; c.clip_start = .01; r = S.render; r.engine = 'CYCLES'; cy = S.cycles; cy.device = 'CPU'; cy.samples = 48; cy.use_denoising = True; r.film_transparent = True; cy.film_transparent_glass = True; r.resolution_x = r.resolution_y = CELL; r.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .55
sheet_ = Image.new('RGBA', (CELL * 5, CELL * 2))
for i, n in enumerate(NAMES):
    for o in [o for o in S.objects if o.name not in lights and o is not cam]: bpy.data.objects.remove(o)
    MAKE[n](); tall = n in ('matcha', 'strawberry', 'coldbrew', 'yuzu'); aim = Vector((0, 0, .066 if tall else .024)); pitch = .42 if tall else .78; cam.location = aim + Vector((0, -math.cos(pitch), math.sin(pitch))) * .62; cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler(); c.angle = .285 if tall else .32
    S.view_settings.view_transform = 'Standard' if tall else 'AgX'; S.view_settings.look = 'None' if tall else 'AgX - Medium High Contrast'; S.view_settings.exposure = .1 if tall else .55
    r.filepath = f'{WORK}/food-{n}.png'; bpy.ops.render.render(write_still=True); sheet_.paste(Image.open(r.filepath).convert('RGBA'), (i % 5 * CELL, i // 5 * CELL))
sheet_.save(DEST, quality=88, method=6); print(os.path.getsize(DEST) // 1024, 'KB')
