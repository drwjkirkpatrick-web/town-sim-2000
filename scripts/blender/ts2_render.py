#!/usr/bin/env python3
"""town-sim-2000 — Blender sprite renderer (headless, one item per invocation).

Usage:
  env -u PYTHONPATH -u PYTHONHOME blender --background \
      --python ts2_render.py -- --item tile-grass --out /path/to/dir

Item ids, palettes and proportions come straight from the game source
(src/render/palette.js, sprites.js TREE_SPECIES, buildingSprites.js styles).
One world unit = one game tile. TILE_PX sets the tile diamond's final width
(96x48 at the high-detail default; the game's iso.js uses the same 96/48).
All geometry is centered at the origin.

Projection mapping (verified): camera at world azimuth +45 deg elevation
26.565 deg gives world +X -> screen left-down (game +v) and world +Y ->
screen right-down (game +u). Visible walls: world +X face = the game's LEFT
wall (lit, st.left), world +Y face = the game's RIGHT wall (dark, st.right).
Sun from world +X azimuth lights the left wall, matching the game.
"""
import bpy, sys, math, os, json
import mathutils
from bpy_extras.object_utils import world_to_camera_view

# ---------------------------------------------------------------- palette ---
def hx(hexs):
    h = hexs.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

def srgb_to_linear(c):
    def f(x):
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return mathutils.Vector((f(c[0]), f(c[1]), f(c[2])))

def lin(hexs):
    return srgb_to_linear(hx(hexs))

PAL = {
    'grass': ['#7aa44e', '#6f9f48', '#689843', '#5f903e'],
    'grassTuft': ['#8fb85c', '#4d7d34', '#a4c86a'],
    'beach': ['#d8c37c', '#cbb46c', '#c2aa63'],
    'beachSpeck': ['#f0dfa0', '#a8904f'],
    'cliffLeft': '#9a7648', 'cliffRight': '#6f5234',
    'cliffStrataLeft': '#85643c', 'cliffStrataRight': '#5c432a',
    'cliffRim': '#c39a5f',
    'water': ['#1743b8', '#1a49c2', '#143ba6', '#1c50cd'],
    'waterGlint': ['#4f8df2', '#80b4ff', '#a8d0ff'],
    'waterFoam': '#bfe0ff',
    'road': '#666966', 'roadDark': '#50534f', 'sidewalk': '#b9b6a4',
    'roadLine': '#f2c14e',
    'railTie': '#5b3d29', 'railSteel': '#9aa1a6',
    'wire': '#2a2520', 'pylon': '#7a6b58',
    'plinth': '#a5a294',
}

TREES = [
    ('valley-oak', 'round', '#5a3c27', '#7a5436', ['#173d25', '#22562f', '#2f6f39', '#428a46', '#63ad57']),
    ('sugar-maple', 'round', '#5e3f2b', '#7f5a3c', ['#1f4627', '#2c6333', '#3b7d3d', '#559a4c', '#7ebf62']),
    ('shade-elm', 'round', '#4e3524', '#6f4f34', ['#153a26', '#1f5232', '#2a6b3d', '#3c8449', '#5ca35c']),
    ('silver-birch', 'birch', '#e6e2d4', '#fbf8ee', ['#3b6b2e', '#5b8f3c', '#7cae4b', '#a3c95f', '#cde182']),
    ('copper-beech', 'round', '#594233', '#775b47', ['#3a4a1f', '#526326', '#6d7c2f', '#8e9a3e', '#b5bd57']),
    ('ponderosa-pine', 'conifer', '#5b402d', '#7c5a3f', ['#143a2a', '#1d4f37', '#296545', '#397c54', '#579a6c']),
    ('blue-spruce', 'conifer', '#584538', '#79604e', ['#1a3f47', '#24535c', '#326a72', '#4a858b', '#6fa8aa']),
    ('balsam-fir', 'conifer', '#4d3829', '#6f523c', ['#103526', '#184532', '#22583d', '#306f4b', '#4b8f63']),
    ('red-cedar', 'conifer', '#5c3d2d', '#7c5842', ['#1c3d2c', '#2a5238', '#3b6a45', '#518454', '#76a56e']),
    ('lombardy-poplar', 'columnar', '#5a4330', '#7a5e43', ['#1f4b28', '#2e6433', '#3f803c', '#5b9d48', '#80bd60']),
    ('italian-cypress', 'columnar', '#4e3a2c', '#6e5541', ['#122f26', '#1b4231', '#25573c', '#347049', '#4d8c5e']),
    ('quaking-aspen', 'birch', '#ddd9c8', '#f4f0df', ['#47702c', '#69913a', '#8fb34c', '#b6d062', '#dbe98a']),
    ('autumn-maple', 'round', '#57392a', '#79523b', ['#7a2418', '#a4361e', '#c74e25', '#e06e2d', '#f09a45']),
    ('scarlet-oak', 'round', '#513a2d', '#715240', ['#6d1b1b', '#912820', '#b53a25', '#d45a2c', '#ec8441']),
    ('golden-ginkgo', 'round', '#5f4934', '#816549', ['#7d641c', '#a08222', '#c2a12b', '#ddbd3a', '#f3d85c']),
    ('wild-cherry', 'round', '#5a3a33', '#7d5449', ['#8d3f5a', '#b45773', '#d27b92', '#e8a3b4', '#f7c9d3'], 'blossom'),
    ('flowering-dogwood', 'round', '#584335', '#7a5f4a', ['#b98a8e', '#d5a8a9', '#e8c5c1', '#f4dfd7', '#fff4ec'], 'blossom'),
    ('weeping-willow', 'willow', '#5b4632', '#7c6347', ['#38512a', '#4f6c32', '#68853b', '#849e48', '#a6bb5e']),
    ('weeping-birch', 'willow', '#d9d4c1', '#f2edda', ['#55752f', '#77943c', '#9bb34b', '#bfd160', '#dde98a']),
    ('hawthorn', 'round', '#4f382c', '#70523f', ['#1d4428', '#2a5d33', '#397a3d', '#50964a', '#74b45d'], 'berries:#c0392b'),
    ('juniper-bush', 'bush', '#534434', '#715e49', ['#1b4342', '#275b59', '#367472', '#4a8f8b', '#70aeaa']),
    ('berry-thicket', 'bush', '#4f3d2d', '#6e5842', ['#1c4528', '#295e33', '#3a7b3d', '#52974a', '#76b65e'], 'berries:#d23b4a'),
    ('flowering-shrub', 'bush', '#554332', '#755e46', ['#24512d', '#346b37', '#498540', '#66a14c', '#8dbf63'], 'flowers'),
    ('ancient-snag', 'dead', '#634b37', '#84664c', ['#3b3027', '#4c3d31', '#5e4c3c', '#735f4b', '#88735a']),
]

HOUSE = dict(roof='#b04834', left='#e2cfa4', right='#b89e74', door='#5a3520', trim='#6e4a2e', win='#c9e9ff')
APT = dict(left='#d2b98e', right='#a98f68', roof='#6f5d45', trim='#8c6a48', win='#c9e9ff')
SHOP = dict(left='#e0c9a0', right='#b59e76', roof='#6d4a32', awn='#c0392b', awn2='#f3ead2', sign='#f2c14e', win='#c9e9ff')
OFFICE = dict(left='#6b8ea8', right='#48687e', roof='#2e4658', pier='#d9d6c8', win='#9fd6f2', accent='#e8c55a')
FACTORY = dict(left='#9a6a4f', right='#744b37', roof='#5c4a3f', win='#ffe1a1', door='#3c2a20', stack='#8c8981', band='#9d3528')

# ------------------------------------------------------------- materials ---
def mat_flat(name, hexs, rough=0.82, spec=0.12):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*lin(hexs), 1.0)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular'].default_value = spec
    return m

def mat_glass(name, hexs):
    return mat_flat(name, hexs, rough=0.15, spec=0.4)

def mat_emit(name, hexs, strength=1.0):
    m = mat_flat(name, hexs)
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Emission'].default_value = (*lin(hexs), 1.0)
    p.inputs['Emission Strength'].default_value = strength
    return m

def mat_shadow_plane(name, alpha=0.30):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.blend_method = 'BLEND'
    tree = m.node_tree
    for n in list(tree.nodes):
        tree.nodes.remove(n)
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    mix = tree.nodes.new('ShaderNodeMixShader')
    trans = tree.nodes.new('ShaderNodeBsdfTransparent')
    diff = tree.nodes.new('ShaderNodeBsdfDiffuse')
    diff.inputs['Color'].default_value = (0.008, 0.02, 0.015, 1.0)
    mix.inputs['Fac'].default_value = alpha
    tree.links.new(diff.outputs['BSDF'], mix.inputs[1])
    tree.links.new(trans.outputs['BSDF'], mix.inputs[2])
    tree.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

def mat_alpha(name, hexs, alpha=0.45):
    m = mat_flat(name, hexs)
    m.blend_method = 'BLEND'
    m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = alpha
    return m

# ------------------------------------------------------------- primitives ---
def _mesh(name, verts, faces, material=None):
    import bmesh
    bm = bmesh.new()
    for v in verts:
        bm.verts.new(v)
    bm.verts.ensure_lookup_table()
    for f in faces:
        bm.faces.new([bm.verts[i] for i in f])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material:
        ob.data.materials.append(material)
    return ob

def diamond(name, cx, cy, z0, w, d, material, h=0.0):
    """Axis-aligned ground slab — the game's screen 'diamond' comes from the
    45-deg yaw of the dimetric camera; the world footprint is a plain square."""
    hw, hd = w / 2.0, d / 2.0
    top = [(cx - hw, cy - hd, 0.0), (cx + hw, cy - hd, 0.0), (cx + hw, cy + hd, 0.0), (cx - hw, cy + hd, 0.0)]
    if h <= 0:
        ob = _mesh(name, top, [(0, 1, 2, 3)], material)
    else:
        bot = [(x, y, -h) for (x, y, _) in top]
        faces = [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3), (7, 6, 5, 4)]
        ob = _mesh(name, top + bot, faces, material)
    ob.location.z = z0
    return ob

def box(name, cx, cy, z0, sx, sy, sz, material, rot=0.0):
    bpy.ops.mesh.primitive_cube_add(location=(cx, cy, z0 + sz / 2.0), rotation=(0, 0, rot))
    ob = bpy.context.active_object
    ob.scale = (sx / 2.0, sy / 2.0, sz / 2.0)
    bpy.ops.object.transform_apply(scale=True)
    ob.name = name
    ob.data.materials.append(material)
    return ob

def cyl(name, cx, cy, z0, r, h, material, verts=16, r2=None, euler=None):
    if r2 is not None:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h,
                                         location=(cx, cy, z0 + h / 2.0))
    else:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h,
                                            location=(cx, cy, z0 + h / 2.0))
    ob = bpy.context.active_object
    if euler:
        ob.rotation_euler = euler
    ob.name = name
    ob.data.materials.append(material)
    return ob

def cone(name, cx, cy, z0, r, h, material, verts=16, r2=0.0):
    return cyl(name, cx, cy, z0, r, h, material, verts=verts, r2=r2 if r2 > 0 else 0.0001)

def ball(name, cx, cy, cz, r, material, sx=1.0, sy=1.0, sz=1.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(cx, cy, cz))
    ob = bpy.context.active_object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.name = name
    ob.data.materials.append(material)
    return ob

def strut(name, p0, p1, r, material, verts=8):
    p0, p1 = mathutils.Vector(p0), mathutils.Vector(p1)
    d = p1 - p0
    length = d.length
    mid = (p0 + p1) / 2
    ob = cyl(name, mid.x, mid.y, mid.z - length / 2.0, r, length, material, verts=verts)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return ob

def shadow_disc(r, alpha=0.30):
    return ball('shadow', 0.01, -0.02, 0.004, r, mat_shadow_plane('shadow_m', alpha), 1.0, 1.0, 0.05)

# ---------------------------------------------------------- detail helpers ---
# Small shared parts so every model can carry trim, frames, rooftop clutter,
# entrances and landscaping without duplicating material/box bookkeeping.
_MAT_CACHE = {}

def detail_mat(key, hexs, rough=0.8, spec=0.12):
    m = _MAT_CACHE.get(key)
    if m is None:
        m = mat_flat('det_' + key, hexs, rough=rough, spec=spec)
        _MAT_CACHE[key] = m
    return m

def frame_mat(): return detail_mat('frame', '#5c4835', rough=0.72)
def sill_mat(): return detail_mat('sill', '#d8d0bd', rough=0.82)
def gold_mat(): return detail_mat('gold', '#e4b03a', rough=0.30, spec=0.55)
def metal_mat(): return detail_mat('metal', '#7b8085', rough=0.42, spec=0.45)
def dark_trim(): return detail_mat('darktrim', '#2c2823', rough=0.9)
def glass_dark(): return detail_mat('glassdark', '#274a63', rough=0.12, spec=0.5)
def step_mat(): return detail_mat('step', '#b9b3a3', rough=0.88)

def roof_parapet(prefix, w, d, z, mat=None, h=None, t=None):
    m = mat or detail_mat('parapet', '#8d8778', rough=0.9)
    th = t or U(2.0)
    hh = h or U(2.6)
    box(prefix + '_pn', 0, -d / 2 + th / 2, z, w, th, hh, m)
    box(prefix + '_ps', 0, d / 2 - th / 2, z, w, th, hh, m)
    box(prefix + '_pe', w / 2 - th / 2, 0, z, th, d - th * 2, hh, m)
    box(prefix + '_pw', -w / 2 + th / 2, 0, z, th, d - th * 2, hh, m)

def roof_clutter(prefix, w, d, z, antenna=True, tank=False):
    # AC condenser with louver slats
    ax, ay = w * 0.20, -d * 0.16
    box(prefix + '_ac', ax, ay, z, U(9), U(6), U(3.6), metal_mat())
    box(prefix + '_acf', ax, ay, z + U(3.6), U(9.4), U(6.4), U(0.8), dark_trim())
    for k in range(3):
        box(prefix + '_acl%d' % k, ax, ay + U(4), z + U(0.8 + k * 0.9), U(7), U(0.4), U(0.5), dark_trim())
    # twin mushroom vents
    for k, (vx, vy) in enumerate(((-w * 0.16, d * 0.18), (w * 0.04, d * 0.30))):
        cyl(prefix + '_v%d' % k, vx, vy, z, U(1.7), U(4.2), metal_mat(), verts=10)
        cyl(prefix + '_vc%d' % k, vx, vy, z + U(4.2), U(2.4), U(0.9), dark_trim(), verts=10)
    # skylight with gold frame
    sx, sy = -w * 0.14, -d * 0.18
    box(prefix + '_skyf', sx, sy, z, U(11), U(7.4), U(1.4), gold_mat())
    box(prefix + '_skyg', sx, sy, z + U(1.4), U(9.2), U(5.8), U(0.9), mat_glass('skyg_%s' % prefix, '#9fd6f2'))
    if tank:
        cyl(prefix + '_wt', -w * 0.28, d * 0.22, z, U(6), U(8), detail_mat('wtank', '#c9b28c', rough=0.6), verts=12)
        cone(prefix + '_wtc', -w * 0.28, d * 0.22, z + U(8), U(6.4), U(3), detail_mat('wtankc', '#8c6a48'), verts=12)
    if antenna:
        px, py = -w * 0.34, -d * 0.32
        cyl(prefix + '_ant', px, py, z, U(0.55), U(20), dark_trim(), verts=6)
        box(prefix + '_ant1', px, py, z + U(13), U(9), U(0.5), U(0.5), dark_trim())
        box(prefix + '_ant2', px, py, z + U(16), U(6), U(0.5), U(0.5), dark_trim())
        ball(prefix + '_antb', px, py, z + U(20.5), U(1.1), mat_emit('antb_%s' % prefix, '#e04030', 1.2))

def door_steps(prefix, axis, wall_c, u, width=None, mat=None):
    m = mat or step_mat()
    wd = width or U(6)
    if axis == 'x':
        box(prefix + '_st1', wall_c + U(3.4), u, 0, U(3.4), wd + U(2.2), U(1.9), m)
        box(prefix + '_st2', wall_c + U(1.5), u, 0, U(2.4), wd + U(0.6), U(3.0), m)
    else:
        box(prefix + '_st1', u, wall_c + U(3.4), 0, wd + U(2.2), U(3.4), U(1.9), m)
        box(prefix + '_st2', u, wall_c + U(1.5), 0, wd + U(0.6), U(2.4), U(3.0), m)

def door_frame(prefix, axis, wall_c, u, z0, width=None, height=None, trim=None):
    wd = width or U(6.4)
    ht = height or U(8.6)
    tm = trim or frame_mat()
    if axis == 'x':
        box(prefix + '_fL', wall_c + U(0.6), u - wd / 2 - U(0.7), z0, U(1.6), U(1.4), ht + U(1.6), tm)
        box(prefix + '_fR', wall_c + U(0.6), u + wd / 2 + U(0.7), z0, U(1.6), U(1.4), ht + U(1.6), tm)
        box(prefix + '_fT', wall_c + U(0.6), u, z0 + ht, U(1.7), wd + U(2.8), U(1.4), tm)
    else:
        box(prefix + '_fL', u - wd / 2 - U(0.7), wall_c + U(0.6), z0, U(1.4), U(1.6), ht + U(1.6), tm)
        box(prefix + '_fR', u + wd / 2 + U(0.7), wall_c + U(0.6), z0, U(1.4), U(1.6), ht + U(1.6), tm)
        box(prefix + '_fT', u, wall_c + U(0.6), z0 + ht, wd + U(2.8), U(1.7), U(1.4), tm)

def door_canopy(prefix, axis, wall_c, u, z, width=None, depth=None, mat=None, fascia=None):
    wd = width or U(10)
    dp = depth or U(5.4)
    m = mat or detail_mat('canopy', '#3f5464', rough=0.8)
    fm = fascia or gold_mat()
    if axis == 'x':
        box(prefix + '_cp', wall_c + dp / 2, u, z, dp, wd, U(1.5), m)
        box(prefix + '_cf', wall_c + dp - U(0.5), u, z - U(0.7), U(1.1), wd + U(0.6), U(1.5), fm)
        box(prefix + '_cb', wall_c + dp - U(0.8), u - wd / 2 + U(0.6), z - U(8), U(0.9), U(0.9), U(8), m)
        box(prefix + '_cb2', wall_c + dp - U(0.8), u + wd / 2 - U(0.6), z - U(8), U(0.9), U(0.9), U(8), m)
    else:
        box(prefix + '_cp', u, wall_c + dp / 2, z, wd, dp, U(1.5), m)
        box(prefix + '_cf', u, wall_c + dp - U(0.5), z - U(0.7), wd + U(0.6), U(1.1), U(1.5), fm)
        box(prefix + '_cb', u - wd / 2 + U(0.6), wall_c + dp - U(0.8), z - U(8), U(0.9), U(0.9), U(8), m)
        box(prefix + '_cb2', u + wd / 2 - U(0.6), wall_c + dp - U(0.8), z - U(8), U(0.9), U(0.9), U(8), m)

def belt_courses(prefix, w, d, z0, H, count=2, mat=None):
    m = mat or sill_mat()
    for k in range(count):
        z = z0 + H * (k + 1) / (count + 1)
        box(prefix + '_belt%d' % k, 0, 0, z, w + U(1.2), d + U(1.2), U(1.5), m)

def corner_pilasters(prefix, w, d, z0, H, mat=None):
    m = mat or sill_mat()
    t = U(2.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(prefix + '_pil%d%d' % (sx, sy), sx * (w / 2 - t / 2), sy * (d / 2 - t / 2), z0, t, t, H, m)

def planter(prefix, x, y, z=0.0, c='#3d7a43', c2='#63a45c', scale=1.0):
    s = scale
    box(prefix + '_pbox', x, y, z, U(7) * s, U(4.6) * s, U(2.6) * s, detail_mat('planterbox', '#9c7f5d', rough=0.92))
    box(prefix + '_prm', x, y, z + U(2.6) * s, U(7.6) * s, U(5.2) * s, U(0.7) * s, sill_mat())
    ball(prefix + '_pb1', x - U(1.4) * s, y, z + U(4.2) * s, U(2.5) * s, detail_mat('plantA', c, rough=0.92), 1.25, 1.0, 0.85)
    ball(prefix + '_pb2', x + U(1.4) * s, y + U(0.3), z + U(5.0) * s, U(2.1) * s, detail_mat('plantB', c2, rough=0.92), 1.2, 1.0, 0.9)
    for k, (fx, fy, fc) in enumerate(((-1.8, 1.2, '#f2c14e'), (0.6, 1.5, '#e58aa5'), (2.1, 0.4, '#fff2d8'))):
        ball(prefix + '_pf%d' % k, x + U(fx) * s, y + U(fy) * s, z + U(7.0) * s, U(0.9) * s,
             detail_mat('flower' + str(k), fc, rough=0.6))

def lamp_post(prefix, x, y, z=0.0, h=None, arm_dir=1):
    hh = h or U(27)
    cyl(prefix + '_pole', x, y, z, U(0.8), hh, dark_trim(), verts=8)
    cyl(prefix + '_base', x, y, z, U(1.6), U(2.4), dark_trim(), verts=10)
    box(prefix + '_arm', x, y + arm_dir * U(3.2), z + hh - U(1.5), U(1.0), U(7.0), U(1.0), dark_trim())
    ball(prefix + '_lamp', x, y + arm_dir * U(6.4), z + hh - U(2.6), U(2.0),
         mat_emit('lampe_%s' % prefix, '#fff1c2', 1.4), 1.0, 1.2, 0.75)
    box(prefix + '_cap', x, y + arm_dir * U(6.4), z + hh - U(0.6), U(4.4), U(4.4), U(0.8), dark_trim())

def small_tree(prefix, x, y, z=0.0, r=None, c1='#2c6333', c2='#5b9d48', trunk_h=None):
    rr = r or U(9)
    th = trunk_h or U(10)
    cyl(prefix + '_tr', x, y, z, rr * 0.13, th, detail_mat('sttrunk', '#5a3c27', rough=0.92), verts=8)
    ball(prefix + '_c1', x, y, z + th + rr * 0.55, rr, detail_mat('stleafA' + c1, c1, rough=0.9), 1.0, 1.0, 0.9)
    ball(prefix + '_c2', x - rr * 0.35, y + rr * 0.2, z + th + rr * 0.95, rr * 0.72,
         detail_mat('stleafB' + c2, c2, rough=0.9), 1.0, 1.0, 0.9)

def bench(prefix, x, y, z=0.0, length=None, rot=0.0):
    ln = length or U(14)
    box(prefix + '_seat', x, y, z + U(3.4), ln, U(3.4), U(1.0), detail_mat('bench', '#8a5a34', rough=0.85), rot=rot)
    box(prefix + '_back', x, y - U(1.6), z + U(5.2), ln, U(0.9), U(5.0), detail_mat('bench', '#8a5a34', rough=0.85), rot=rot)
    for s in (-1, 1):
        box(prefix + '_leg%d' % s, x + s * (ln / 2 - U(1.5)), y, z, U(1.0), U(3.0), U(3.4), dark_trim())

def dormer(prefix, x, y, z, wall_hex='#e2cfa4', roof_hex='#b04834', w=None):
    ww = w or U(8)
    box(prefix + '_dw', x, y, z, ww, ww * 0.7, U(7), mat_flat(prefix + '_dwall', wall_hex))
    r = cone(prefix + '_dr', x, y, z + U(7), ww * 0.78, U(4.5), mat_flat(prefix + '_droof', roof_hex, rough=0.75), verts=4, r2=U(0.3))
    r.rotation_euler = (0, 0, math.radians(45))
    box(prefix + '_dwin', x, y - ww * 0.35 + U(0.2), z + U(2.2), ww * 0.42, U(0.7), U(3.4),
        mat_glass(prefix + '_dwgl', '#c9e9ff'))

def roof_finial(prefix, x, y, z, h=None):
    hh = h or U(14)
    cyl(prefix + '_fp', x, y, z, U(0.6), hh, gold_mat(), verts=8)
    ball(prefix + '_fb', x, y, z + hh, U(1.6), gold_mat())
    box(prefix + '_ff', x + U(3.0), y, z + hh - U(5.2), U(6), 0.02, U(3.8), detail_mat('flagcloth', '#b63a2c', rough=0.8))
    box(prefix + '_ff2', x + U(3.0), y, z + hh - U(4.1), U(6), 0.03, U(1.0), detail_mat('flagstripe', '#f6efd9', rough=0.8))

def upgrade_dressing(span, eave_z, roof_z, slope=False, bw=None, bd=None):
    """Gold trim, lit entrance, planters and a summit lantern/flag for upgraded models.
    span places planters/flags on the lot; bw/bd are the building body width/depth."""
    ww = bw if bw is not None else span * 0.72
    dd = bd if bd is not None else ww
    # gilded belt course hugging the body and corner finials on the roof
    box('upg_beltx', 0, 0, eave_z * 0.55, ww + U(2.0), dd + U(2.0), U(1.8), gold_mat())
    box('upg_belty', 0, 0, eave_z * 0.55 + U(1.8), ww + U(1.2), dd + U(1.2), U(0.9), gold_mat())
    for i, (sx, sy) in enumerate(((1, -1), (-1, -1), (-1, 1))):
        ball('upg_fin%d' % i, sx * ww * 0.44, sy * dd * 0.44, roof_z + U(1.6), U(2.0), gold_mat(), 1.0, 1.0, 1.2)
    roof_finial('upg_flag', -ww * 0.44, -dd * 0.44, roof_z, h=U(18))
    if not slope:
        box('upg_lant', 0.04 * ww, -0.04 * dd, roof_z, ww * 0.32, dd * 0.32, U(10),
            mat_glass('upg_lantg', '#bfe4ff'))
        box('upg_lantt', 0.04 * ww, -0.04 * dd, roof_z + U(10), ww * 0.38, dd * 0.38, U(1.8), gold_mat())
        for i, (dx, dy) in enumerate(((0.20, 0), (-0.20, 0), (0, 0.20), (0, -0.20))):
            box('upg_lantc%d' % i, 0.04 * ww + dx * ww, -0.04 * dd + dy * dd, roof_z, U(1.6), U(1.6), U(10), gold_mat())
    # lit gilded cornice/awning on the left wall
    az = eave_z * 0.84
    box('upg_awning', ww / 2 + U(2.4), 0, az, U(5.0), max(dd * 0.6, U(14)), U(1.8), gold_mat())
    for k in range(3):
        box('upg_awnst%d' % k, ww / 2 + U(4.6), (k - 1) * dd * 0.18, az - U(0.5),
            U(0.7), dd * 0.11, U(1.4), detail_mat('awnred', '#a83a2c', rough=0.75))
    # planters flanking the entrance at ground level
    px = min(span / 2 + U(5.2), ww / 2 + U(6.2))
    py = max(dd * 0.42, span * 0.24)
    planter('upg_plL', px, py, 0, '#356f3c', '#63a45c', scale=0.78)
    planter('upg_plR', px, -py, 0, '#356f3c', '#63a45c', scale=0.78)
    # warm wall sconces
    for k, uu in enumerate((-dd * 0.30, dd * 0.30)):
        ball('upg_sconce%d' % k, ww / 2 + U(1.2), uu, eave_z * 0.68, U(1.2),
             mat_emit('upgsconce_%d' % k, '#ffe6a8', 1.3), 0.8, 0.8, 1.1)

def cleared_mats():
    _MAT_CACHE.clear()

# ---------------------------------------------------------------- camera ---
TILE_PX = 96  # FINAL-scale pixels per unit tile (width); game iso.js TILE_W
PXZ = 60.75   # FINAL-scale pixels per world Z unit (probe-calibrated per run)

def clear_scene():
    _MAT_CACHE.clear()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for blk in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(blk):
            if x.users == 0:
                blk.remove(x)

def setup_world():
    w = bpy.data.worlds.new('ts2_world')
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (*lin('#a8c0cc'), 1.0)
    bg.inputs['Strength'].default_value = 0.32
    bpy.context.scene.world = w

def setup_cam_sun(content_h, canvas_w, canvas_h, scale=2.0):
    """Dimetric camera: unit tile diamond == TILE_PX*scale render px, centered on origin.
    Camera at world (+,+) azimuth: +X -> screen left-down (game v), +Y -> right-down (game u).
    Sun from world +X azimuth lights the game's LEFT wall (+X face)."""
    global PXZ
    scene = bpy.context.scene
    D = 40.0
    elev = math.atan(0.5)
    cam_data = bpy.data.cameras.new('ts2_cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 1.0
    cam = bpy.data.objects.new('ts2_cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    target = bpy.data.objects.new('cam_target', None)
    scene.collection.objects.link(target)
    target.location = (0, 0, content_h / 2.0)

    cam.location = (D, D, D * math.tan(elev) * math.sqrt(2.0))
    # Explicit rotation: constraints (TRACK_TO) are NOT evaluated for cameras/lights
    # by the background render pipeline on this build — the render would fall back
    # to the identity rotation (plan view). Aim with to_track_quat instead.
    dirv = target.location - cam.location
    cam.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    p0 = world_to_camera_view(scene, cam, mathutils.Vector((0, 0, 0)))
    pX = world_to_camera_view(scene, cam, mathutils.Vector((1, 0, 0)))
    pY = world_to_camera_view(scene, cam, mathutils.Vector((0, 1, 0)))
    pZ = world_to_camera_view(scene, cam, mathutils.Vector((0, 0, 1)))
    ax = (pX.x - p0.x, p0.y - pX.y)    # world +X on screen: expect (left, down)
    ay = (pY.x - p0.x, p0.y - pY.y)    # world +Y on screen: expect (right, down)
    assert ax[0] < 0 and ax[1] > 0 and ay[0] > 0 and ay[1] > 0, \
        'dimetric projection mismatch: ax=%s ay=%s' % (ax, ay)
    ndc_w = abs(ax[0]) + abs(ay[0])
    S = ndc_w * canvas_w / (float(TILE_PX) * scale)   # first guess; probe_scale() corrects empirically
    cam_data.ortho_scale = S
    # sun: from the world +X side (between camera azimuth and screen-left) + high
    sun_data = bpy.data.lights.new('ts2_sun', 'SUN')
    sun_data.energy = 3.0
    sun_data.angle = 0.035
    sun = bpy.data.objects.new('ts2_sun', sun_data)
    scene.collection.objects.link(sun)
    sun.location = target.location + mathutils.Vector((30, 0, 55))
    sdir = target.location - sun.location
    sun.rotation_euler = sdir.to_track_quat('-Z', 'Y').to_euler()
    return cam

def U(px):
    """game pixel height -> world units."""
    return px / PXZ

# ------------------------------------------------------------------ tiles ---
def build_tile_grass():
    diamond('g0', 0, 0, 0, 1.0, 1.0, mat_flat('grass0', PAL['grass'][0]), h=U(8))
    for i, (dx, dy, g) in enumerate([(-0.16, 0.10, 1), (0.20, -0.06, 2), (-0.05, -0.16, 3)]):
        diamond('g%d' % i, dx, dy, 0.001, 0.44 - i * 0.06, 0.44 - i * 0.06, mat_flat('grass%d' % i, PAL['grass'][g]))
    # fine mottling patches and clover
    for i, (dx, dy, s, g) in enumerate([(0.30, -0.24, 0.2, 2), (-0.32, -0.20, 0.17, 3), (0.02, 0.30, 0.22, 1), (0.26, 0.22, 0.14, 3)]):
        diamond('gm%d' % i, dx, dy, 0.0012, s, s, mat_flat('gm_%d' % i, PAL['grass'][g]))
    for i, (dx, dy, c) in enumerate([(-0.22, -0.02, 0), (0.12, 0.16, 1), (0.05, -0.12, 0), (-0.10, 0.14, 2), (0.24, 0.03, 1),
                                     (-0.30, -0.26, 2), (0.31, 0.22, 0), (0.17, -0.30, 1), (-0.16, 0.33, 0), (0.36, -0.12, 2)]):
        cone('tuft%d' % i, dx, dy, U(3), U(1.1), U(5), mat_flat('tuftc%d' % i, PAL['grassTuft'][c]), verts=6, r2=U(0.4))
    # tiny wildflowers + a pale fieldstone
    for i, (dx, dy, c) in enumerate([(-0.28, 0.16, '#f4e07a'), (0.09, 0.26, '#f7f2e4'), (0.29, -0.21, '#e8a5b8')]):
        ball('gflow%d' % i, dx, dy, U(4.2), U(1.25), mat_flat('gflowm%d' % i, c, rough=0.6), 1.0, 1.0, 0.5)
        ball('gflowc%d' % i, dx, dy, U(4.5), U(0.45), mat_flat('gflowcm%d' % i, '#b87a28', rough=0.6), 1.0, 1.0, 0.5)
    ball('gstone', 0.22, 0.09, U(3.2), U(2.6), mat_flat('gstonem', '#9d9b8f', rough=0.95), 1.25, 0.95, 0.6)

def build_tile_water():
    diamond('w0', 0, 0, 0, 1.0, 1.0, mat_flat('water0', PAL['water'][1], rough=0.25, spec=0.3), h=U(8))
    diamond('w1', -0.06, 0.04, 0.001, 0.62, 0.62, mat_flat('water1', PAL['water'][2], rough=0.25, spec=0.3))
    diamond('w2', 0.10, -0.08, 0.0015, 0.3, 0.3, mat_flat('water2', PAL['water'][0], rough=0.25, spec=0.3))
    for i, (dx, dy, c) in enumerate([(-0.18, 0.10, 1), (0.08, -0.16, 2), (0.14, 0.12, 0), (0.28, -0.04, 1), (-0.10, 0.32, 2)]):
        ball('glint%d' % i, dx, dy, 0.004, U(2.2), mat_emit('glintm%d' % i, PAL['waterGlint'][c], 0.9), 1.8, 0.45, 0.12)
    for i, (dx, dy, sx) in enumerate([(-0.30, -0.08, 1.8), (0.02, 0.30, 1.8), (0.32, 0.02, 1.6), (-0.16, -0.34, 1.4), (0.20, 0.30, 1.5)]):
        ball('foam%d' % i, dx, dy, 0.004, U(1.5), mat_flat('foamm%d' % i, PAL['waterFoam']), sx, 0.5, 0.1)
    # darker ripple rings and a pair of tiny wave crests
    for i, (dx, dy, r) in enumerate([(0.02, -0.06, 0.12), (-0.24, 0.20, 0.09), (0.26, -0.26, 0.08)]):
        box('rip%d' % i, dx, dy, 0.0018, r * 2.4, U(1.1), U(0.7), mat_flat('ripm%d' % i, PAL['water'][3], rough=0.3, spec=0.2))
    for i, (dx, dy) in enumerate([(-0.34, 0.28), (0.34, -0.28)]):
        cone('crest%d' % i, dx, dy, U(8) - U(1.2), U(1.8), U(2.4), mat_flat('crestm%d' % i, PAL['waterGlint'][2], rough=0.2), verts=5, r2=U(0.3))

def build_tile_beach():
    diamond('s0', 0, 0, 0, 1.0, 1.0, mat_flat('sand0', PAL['beach'][0]), h=U(8))
    diamond('s1', 0.08, -0.05, 0.001, 0.5, 0.5, mat_flat('sand1', PAL['beach'][1]))
    diamond('s2', -0.22, 0.18, 0.0012, 0.32, 0.32, mat_flat('sand2', PAL['beach'][2]))
    for i, (dx, dy, c) in enumerate([(-0.24, 0.10, 0), (0.18, 0.16, 1), (0.05, -0.22, 0), (-0.12, -0.18, 1), (0.26, -0.02, 0), (-0.02, 0.05, 1),
                                     (0.32, 0.24, 0), (-0.30, -0.06, 1), (0.10, 0.36, 0), (-0.20, -0.34, 1)]):
        ball('sp%d' % i, dx, dy, 0.003, U(1.0), mat_flat('spm%d' % i, PAL['beachSpeck'][c]), 1.4, 1.0, 0.25)
    # shells, pebbles and dune grass
    for i, (dx, dy) in enumerate([(0.24, -0.28), (-0.34, 0.30)]):
        ball('shell%d' % i, dx, dy, U(3.2), U(2.0), mat_flat('shellm%d' % i, '#f7efe0', rough=0.5), 1.2, 0.85, 0.45)
        ball('shellc%d' % i, dx, dy, U(3.6), U(0.7), mat_flat('shellcm%d' % i, '#d5a78f', rough=0.5), 1.0, 0.8, 0.4)
    for i, (dx, dy) in enumerate([(-0.18, -0.05), (0.13, 0.1)]):
        ball('peb%d' % i, dx, dy, U(3.2), U(1.7), mat_flat('pebm%d' % i, '#8f8a7e', rough=0.95), 1.1, 0.8, 0.55)
    for i, (dx, dy, c) in enumerate([(-0.26, -0.26, 2), (0.30, 0.12, 1), (-0.02, -0.36, 0), (0.34, -0.12, 2)]):
        cone('dune%d' % i, dx, dy, U(3), U(1.0), U(6.5), mat_flat('dunem%d' % i, PAL['grassTuft'][c]), verts=5, r2=U(0.35))

def build_tile_cliff():
    h = U(16)
    diamond('cliff_top', 0, 0, h, 1.0, 1.0, mat_flat('ctop', PAL['grass'][0]))
    # left face (screen-left) = world +X side (lit); right face = world +Y side (dark)
    _mesh('cliffL', [(0.5, -0.5, h), (0.5, 0.5, h), (0.5, 0.5, 0), (0.5, -0.5, 0)],
          [(0, 1, 2, 3)], mat_flat('cliffL_m', PAL['cliffLeft'], rough=0.95))
    _mesh('cliffR', [(0.5, 0.5, h), (-0.5, 0.5, h), (-0.5, 0.5, 0), (0.5, 0.5, 0)],
          [(0, 1, 2, 3)], mat_flat('cliffR_m', PAL['cliffRight'], rough=0.95))
    o = 0.004
    _mesh('strL', [(0.5 + o, -0.31, h * 0.62), (0.5 + o, 0.31, h * 0.62),
                   (0.5 + o, 0.31, h * 0.38), (0.5 + o, -0.31, h * 0.38)],
          [(0, 1, 2, 3)], mat_flat('strL_m', PAL['cliffStrataLeft'], rough=0.95))
    _mesh('strR', [(-0.31, 0.5 + o, h * 0.62), (0.31, 0.5 + o, h * 0.62),
                   (0.31, 0.5 + o, h * 0.38), (-0.31, 0.5 + o, h * 0.38)],
          [(0, 1, 2, 3)], mat_flat('strR_m', PAL['cliffStrataRight'], rough=0.95))
    diamond('rim', 0, 0, h + 0.002, 1.0, 1.0, mat_flat('rim_m', PAL['cliffRim'], rough=0.9))
    diamond('rim_in', 0, 0, h + 0.004, 0.82, 0.82, mat_flat('rim_in_m', PAL['grass'][1]))
    # extra strata bands, boulders and cliff-top scrub
    for k, (zb, hx) in enumerate(((0.82, 0.30), (0.20, 0.34))):
        box('stratL%d' % k, 0.504, 0, h * zb, U(0.8), hx * 2, U(1.4), mat_flat('strlm%d' % k, PAL['cliffStrataLeft'], rough=0.95))
        box('stratR%d' % k, 0, 0.504, h * zb, hx * 2, U(0.8), U(1.4), mat_flat('strrm%d' % k, PAL['cliffStrataRight'], rough=0.95))
    for i, (dx, dy, r) in enumerate([(0.20, -0.26, U(2.8)), (-0.28, 0.22, U(2.3)), (0.32, 0.10, U(1.8))]):
        ball('rock%d' % i, dx, dy, h + U(2.2), r, mat_flat('rockm%d' % i, '#8d8474', rough=0.95), 1.15, 0.95, 0.7)
    for i, (dx, dy) in enumerate([(-0.20, -0.16), (0.16, 0.24)]):
        ball('scrub%d' % i, dx, dy, h + U(5.5), U(3.4), mat_flat('scrubm%d' % i, '#3e7a43', rough=0.92), 1.25, 1.0, 0.8)

def build_tile_road():
    diamond('road_top', 0, 0, 0, 1.0, 1.0, mat_flat('asphalt', PAL['road'], rough=0.95), h=U(8))
    diamond('walk', 0, 0, 0.002, 0.86, 0.86, mat_flat('walkm', PAL['sidewalk'], rough=0.95))
    diamond('asph2', 0, 0, 0.004, 0.56, 0.56, mat_flat('asph2m', PAL['road'], rough=0.95))
    for i, t in enumerate((-0.15, 0.0, 0.15)):
        box('line%d' % i, t, 0, 0.005, U(9), U(2.4), U(1.2), mat_emit('linem', PAL['roadLine'], 0.35))
    for i, (dx, dy) in enumerate([(-0.10, 0.18), (0.16, -0.08)]):
        diamond('patch%d' % i, dx, dy, 0.0035, 0.16, 0.16, mat_flat('patchm', PAL['roadDark'], rough=1.0))
    # curbs, crosswalk, drain grate and manhole cover
    for s in (-1, 1):
        box('curb%d' % s, 0, s * 0.43, U(8), 0.96, U(2.6), U(1.8), sill_mat())
    for i in range(4):
        box('xwalk%d' % i, 0.40, -0.24 + i * 0.16, U(8.1), U(9), U(5.2), U(0.6), mat_flat('xwalkm', '#e8e4d6', rough=0.9))
    cyl('manhole', -0.30, 0.16, U(8.1), U(5.2), U(0.7), mat_flat('manm', '#4a4d4b', rough=0.6), verts=18)
    cyl('manhole2', -0.30, 0.16, U(8.8), U(3.2), U(0.4), mat_flat('manm2', '#5c5f5d', rough=0.6), verts=14)
    box('drain', 0.36, 0.40, U(8.1), U(10), U(3.2), U(0.6), dark_trim())
    for k in range(3):
        box('drainb%d' % k, 0.36 - U(3) + k * U(3), 0.40, U(8.7), U(0.9), U(3.0), U(0.3), metal_mat())

def build_tile_rail():
    diamond('railbase', 0, 0, 0, 1.0, 1.0, mat_flat('gravel', '#8a8478', rough=1.0), h=U(8))
    for i, t in enumerate((-0.21, -0.07, 0.07, 0.21)):
        box('tie%d' % i, t, 0, 0.004, U(5), U(26), U(2.4), mat_flat('tiem', PAL['railTie'], rough=0.95))
    for s in (-1, 1):
        box('rail%d' % s, 0, s * U(3.5), U(2.4), U(60), U(1.8), U(1.6), mat_glass('railm', PAL['railSteel']))
    # ballast stones, spikes, a signal mast and a small switch stand
    for i, (dx, dy, r) in enumerate([(-0.32, -0.30, U(2.0)), (0.30, 0.28, U(1.8)), (-0.28, 0.26, U(1.6)), (0.34, -0.24, U(1.7)), (0.06, 0.34, U(1.4))]):
        ball('bal%d' % i, dx, dy, U(8.4), r, mat_flat('balm%d' % i, '#6f6a5e', rough=0.98), 1.2, 1.0, 0.5)
    for k in range(8):
        box('spike%d' % k, -0.26 + k * 0.074, 0, U(10.3), U(1.2), U(2.4), U(0.5), dark_trim())
    cyl('signal_pole', 0.39, -0.36, U(8), U(0.9), U(28), dark_trim(), verts=8)
    box('signal_box', 0.39, -0.36, U(34), U(4.2), U(2.6), U(7.5), dark_trim())
    ball('signal_r', 0.39, -0.375, U(38.5), U(1.4), mat_emit('sigr', '#e03c2c', 1.3), 1.0, 0.6, 1.0)
    ball('signal_g', 0.39, -0.375, U(35.8), U(1.4), mat_flat('sigg', '#3a6b45', rough=0.4), 1.0, 0.6, 1.0)
    box('switch', -0.34, 0.30, U(8), U(5), U(5), U(3), metal_mat())

def build_tile_power():
    build_tile_grass()
    pm = mat_flat('pylonm', PAL['pylon'], rough=0.7)
    wm = mat_flat('wirem', PAL['wire'], rough=0.6)
    peak = U(34)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        strut('leg%d' % i, (0.14 * sx, 0.14 * sy, U(2)), (0, 0, peak), U(1.3), pm)
    # cross-bracing between the legs
    for k, zz in enumerate((U(10), U(20))):
        for s in (-1, 1):
            strut('brace_a%d%d' % (k, s), (0.12 * s, 0.12 * s, zz), (0.06 * s, -0.06 * s, zz + U(8)), U(0.55), pm, verts=6)
            strut('brace_b%d%d' % (k, s), (0.12 * s, -0.12 * s, zz), (0.06 * s, 0.06 * s, zz + U(8)), U(0.55), pm, verts=6)
    box('cross', 0, 0, peak - U(5), U(2.4), U(24), U(1.8), pm)
    box('cross2', 0, 0, peak - U(13), U(2.0), U(18), U(1.5), pm)
    for s in (-1, 1):
        strut('arm%d' % s, (0, 0, peak - U(2.5)), (0, s * U(9), peak - U(2.5)), U(1.2), pm)
        strut('ins%d' % s, (0, s * U(8.5), peak - U(2.5)), (0, s * U(8.5), peak - U(8)), U(1.0), mat_glass('insm', '#d8d4c4'))
        strut('ins2_%d' % s, (0, s * U(6.5), peak - U(11.5)), (0, s * U(6.5), peak - U(15.5)), U(0.8), mat_glass('insm2', '#d8d4c4'))
        for k in range(3):
            cyl('disc%d_%d' % (s, k), 0, s * U(8.5), peak - U(8) + k * U(1.4), U(2.2), U(0.7), mat_flat('discm%d' % k, '#b9b4a2', rough=0.6), verts=10)
    # transformer box + warning sign at the foot
    box('xform', 0.24, 0.24, U(3), U(8), U(6), U(9), metal_mat())
    box('xformcap', 0.24, 0.24, U(12), U(9), U(7), U(1.2), dark_trim())
    for k in range(2):
        cyl('xfbush%d' % k, 0.16 + k * U(4), 0.24, U(13.2), U(1.0), U(3.2), mat_glass('xfins%d' % k, '#d8d4c4'), verts=8)
    box('wsign', -0.26, 0.26, U(6), U(7), U(5), U(0.5), mat_flat('wsignm', '#f2c14e', rough=0.6))
    # wires run along the world X axis (a screen diagonal, like the game's lines)
    p0 = mathutils.Vector((-0.78, 0, U(24)))
    p1 = mathutils.Vector((0.78, 0, U(24)))
    sag = U(5)
    for seg in range(6):
        t0, t1 = seg / 6.0, (seg + 1) / 6.0
        def pt_at(t):
            return (p0.x + (p1.x - p0.x) * t, 0, p0.z - math.sin(t * math.pi) * sag)
        strut('wire_%d' % seg, pt_at(t0), pt_at(t1), U(0.45), wm, verts=6)
    p2 = mathutils.Vector((-0.78, 0, U(20)))
    p3 = mathutils.Vector((0.78, 0, U(20)))
    for seg in range(6):
        def pt_at2(t):
            return (p2.x + (p3.x - p2.x) * t, 0, p2.z - math.sin(t * math.pi) * U(4))
        strut('wire2_%d' % seg, pt_at2(seg / 6.0), pt_at2((seg + 1) / 6.0), U(0.38), wm, verts=6)

def build_tile_zone(zone):
    build_tile_grass()
    color = {'R': '#3a9b48', 'C': '#3f6fd4', 'I': '#d5a52e'}[zone]
    diamond('zone_ov', 0, 0, 0.006, 0.94, 0.94, mat_alpha('zone_m', color, 0.40))
    # hatched inner border
    for k in range(4):
        a = k * math.pi / 2
        dx, dy = math.cos(a), math.sin(a)
        box('zborder%d' % k, dx * 0.42, dy * 0.42, 0.0065, 0.08 if dx == 0 else 0.30, 0.08 if dy == 0 else 0.30,
            U(0.5), mat_alpha('zborderm', color, 0.8))
    dotm = mat_alpha('dotm', color, 0.9)
    for i, (dx, dy) in enumerate([(-0.28, 0.06), (-0.10, 0.24), (0.10, 0.10), (0.26, -0.10), (-0.06, -0.26), (0.24, 0.20), (-0.30, -0.14),
                                   (0.02, -0.08), (0.32, 0.06), (-0.20, 0.32)]):
        ball('zdot%d' % i, dx, dy, 0.007, U(1.6), dotm, 1.0, 1.0, 0.4)
    # surveyor stakes and a tiny corner pennant
    for i, (dx, dy) in enumerate(((0.46, 0.46), (-0.46, -0.46))):
        cyl('stake%d' % i, dx, dy, U(6), U(0.8), U(20), dark_trim(), verts=6)
        box('stakeflag%d' % i, dx + U(3), dy, U(21), U(6), U(0.4), U(4), mat_flat('stakeflagm', color, rough=0.7))
    font_path = '/usr/share/blender/datafiles/fonts/droidsans.ttf'  # bfont.ttf does not exist in this package
    if os.path.exists(font_path):
        try:
            curve = bpy.data.curves.new('zletter', 'FONT')
            curve.body = zone
            curve.size = U(22)
            curve.extrude = U(2)
            curve.align_x = 'CENTER'
            curve.align_y = 'CENTER'
            curve.font = bpy.data.fonts.load(font_path)
            ob = bpy.data.objects.new('zletter_ob', curve)
            bpy.context.scene.collection.objects.link(ob)
            # rotate so the glyph reads upright on screen (screen-right = world -X+Y)
            ob.rotation_euler = (0, 0, math.radians(135))
            ob.location = (0, 0, 0.012)
            ob.data.materials.append(mat_flat('letterm', '#ffffff', rough=0.6))
        except Exception:
            pass

# ------------------------------------------------------------------ trees ---
def build_tree(spec):
    name, kind, trunk, trunk_l, leaf, *extra = spec
    extra = extra[0] if extra else None
    tm = mat_flat('trunk', trunk, rough=0.9)
    tlm = mat_flat('trunkl', trunk_l, rough=0.9)
    leafm = [mat_flat('leaf%d' % i, c, rough=0.85) for i, c in enumerate(leaf)]
    # root flare, pebbles and bark striations shared by every species
    cone('rootflare', 0, 0, 0, U(4.2), U(3.4), tm, verts=8, r2=U(2.2))
    for i, (dx, dy, rr) in enumerate(((-0.11, 0.07, U(1.7)), (0.12, 0.02, U(1.4)), (0.01, -0.13, U(1.2)))):
        ball('trock%d' % i, dx, dy, rr * 0.4, rr, mat_flat('trockm', '#8a8478', rough=0.96), 1.25, 1.0, 0.55)
    if kind == 'conifer':
        cyl('tr', 0, 0, 0, U(2.6), U(12), tm, verts=8)
        for L in range(5):
            t = L / 4.0
            cone('cone%d' % L, 0, 0, U(8 + t * 32), U(6 + t * 13), U(13), leafm[1 + L % 2], verts=10, r2=U(1.2))
            # staggered side boughs break the perfect cone silhouette
            for b in range(2):
                ang = L * 1.9 + b * 2.6
                rr = U(4.5 + L * 1.8)
                cone('bough%d_%d' % (L, b), math.cos(ang) * rr * 0.55, math.sin(ang) * rr * 0.55,
                     U(9 + t * 32), U(3.6 + t * 1.6), U(7.5), leafm[2 + (L + b) % 2], verts=7, r2=U(0.5))
        for k in range(4):
            ball('fcone%d' % k, (k - 1.5) * U(2.3), U(1.4), U(13 + k * 8), U(1.2),
                 mat_flat('fconem', '#7a5a35', rough=0.85), 0.8, 0.8, 1.5)
        ball('tip', 0, 0, U(43), U(2.6), leafm[3], 1.0, 1.0, 1.3)
    elif kind in ('round', 'birch'):
        cyl('tr', 0, 0, 0, U(3), U(18), tm, verts=10)
        if kind == 'birch':
            for i, zz in enumerate((U(4), U(9), U(14))):
                box('bd%d' % i, 0, 0, zz, U(4.2), U(1), U(1), mat_flat('bdm', '#3a352e'))
        # visible limbs reaching into the crown
        for i, (dx, dy, dz) in enumerate(((-0.10, 0.02, U(24)), (0.10, -0.02, U(25)), (0, 0, U(32)))):
            strut('limb%d' % i, (0, 0, U(10)), (dx, dy, dz), U(1.25), tm, verts=7)
        for i, (dx, dy, dz, r) in enumerate([(-0.10, 0.02, U(30), U(13)), (0.10, -0.02, U(31), U(13)),
                                             (0, 0, U(41), U(16)), (0, -0.02, U(29), U(13)), (-0.08, -0.06, U(33), U(10))]):
            ball('can%d' % i, dx, dy, dz, r, leafm[i % 5])
        # extra crown clusters for a fuller, irregular outline
        for i, (dx, dy, dz, r, ci) in enumerate([(-0.18, 0.04, U(33), U(8), 2), (0.18, -0.04, U(34), U(8), 3),
                                                  (0.02, 0.14, U(27), U(8), 1), (-0.02, -0.14, U(37), U(7), 4),
                                                  (0.05, 0.03, U(47), U(7), 4), (0.16, 0.10, U(26), U(6.5), 0)]):
            ball('xc%d' % i, dx, dy, dz, r, leafm[ci])
        for i, (dx, dy, dz) in enumerate([(-0.08, 0.02, U(38)), (0.03, -0.01, U(40)), (-0.14, -0.02, U(35)), (0.10, 0.02, U(37))]):
            ball('hi%d' % i, dx, dy, dz, U(2.2), leafm[4], 1.2, 1.0, 0.7)
        # dangling twigs + a few sparse lower leaves
        for i, (dx, dy) in enumerate([(-0.16, 0.10), (0.15, 0.08), (0.02, -0.17)]):
            ball('lt%d' % i, dx, dy, U(20), U(4.8), leafm[0], 1.1, 1.0, 0.85)
        if kind == 'birch':
            for i, (dx, dy) in enumerate([(-0.10, 0.06), (0.09, -0.04), (0.0, 0.10)]):
                ball('catkin%d' % i, dx, dy, U(22), U(1.5), mat_flat('catkinm', '#b9a255', rough=0.8), 0.7, 0.7, 1.9)
    elif kind == 'columnar':
        cyl('tr', 0, 0, 0, U(2.4), U(12), tm, verts=8)
        for i, (z0, r, hh) in enumerate(((U(10), U(6), U(28)), (U(32), U(4.4), U(18)))):
            cyl('col%d' % i, 0, 0, z0, r, hh, leafm[1 + i], verts=12)
        for i, (z0, dx, r) in enumerate(((U(15), U(4.2), U(4.6)), (U(22), -U(4.0), U(4.4)), (U(35), U(3.4), U(4.0)), (U(43), -U(2.6), U(3.4)))):
            ball('colx%d' % i, dx, -dx * 0.35, z0, r, leafm[2 + i % 2], 0.9, 0.9, 1.15)
        ball('ctip', 0, 0, U(48), U(3), leafm[3], 1.0, 1.0, 1.4)
    elif kind == 'willow':
        cyl('tr', 0, 0, 0, U(3.2), U(20), tm, verts=10)
        for i, (dx, dy) in enumerate(((0, 0), (-0.09, 0.05), (0.09, -0.05))):
            ball('wc%d' % i, dx, dy, U(34), U(12), leafm[1 + i % 3], 1.2, 1.0, 0.8)
        for i, (dx, dy, dz, r) in enumerate([(-0.18, 0.02, U(31), U(8)), (0.18, -0.03, U(32), U(8)), (0.02, 0.12, U(39), U(7.5))]):
            ball('wcx%d' % i, dx, dy, dz, r, leafm[2 + i % 2], 1.15, 1.0, 0.85)
        for i in range(7):
            ang = i / 7.0 * 2 * math.pi
            rr = U(9)
            bx, by = math.cos(ang) * rr, math.sin(ang) * rr * 0.6
            cyl('strand%d' % i, bx, by, U(17), U(0.9), U(15), leafm[2 + i % 2], verts=5)
        # second layer of shorter hanging strands
        for i in range(6):
            ang = (i + 0.5) / 6.0 * 2 * math.pi
            bx, by = math.cos(ang) * U(7), math.sin(ang) * U(7) * 0.55
            cyl('strand2_%d' % i, bx, by, U(20), U(0.7), U(11), leafm[1 + i % 2], verts=5)
    elif kind == 'bush':
        cyl('tr', 0, 0, 0, U(2), U(6), tm, verts=8)
        ball('b0', 0, 0, U(11), U(10), leafm[1], 1.3, 1.0, 0.75)
        ball('b1', -0.07, 0.04, U(14), U(6), leafm[2], 1.0, 1.0, 0.8)
        ball('b2', 0.06, -0.03, U(15), U(4.5), leafm[3])
        for i, (dx, dy, dz, r) in enumerate([(-0.14, -0.04, U(11), U(5.2)), (0.15, 0.05, U(11), U(5.0)),
                                              (0.02, -0.12, U(12), U(4.6)), (-0.03, 0.12, U(15), U(4.2))]):
            ball('bx%d' % i, dx, dy, dz, r, leafm[1 + i % 2], 1.15, 1.0, 0.8)
        for i, (dx, dy) in enumerate(((-0.10, 0.10), (0.12, 0.11))):
            strut('bstem%d' % i, (0, 0, U(2)), (dx * 0.6, dy * 0.6, U(9)), U(0.7), tm, verts=6)
    elif kind == 'dead':
        cyl('tr', 0, 0, 0, U(2.8), U(26), tm, verts=8)
        for i, (ang, z0, ln) in enumerate(((0.5, U(18), U(11)), (2.6, U(14), U(9)), (4.4, U(21), U(8)))):
            strut('br%d' % i, (0, 0, z0), (math.cos(ang) * ln, math.sin(ang) * ln, z0 + ln * 0.55), U(1.0), tlm)
        for i, (ang, z0, ln) in enumerate(((1.4, U(24), U(7)), (5.3, U(10), U(6)), (3.5, U(26), U(5)))):
            strut('br2_%d' % i, (0, 0, z0), (math.cos(ang) * ln, math.sin(ang) * ln, z0 + ln * 0.7), U(0.75), tlm, verts=6)
        for i, (dx, dy, dz) in enumerate([(0.03, 0.03, U(17)), (-0.02, -0.01, U(22))]):
            ball('hol%d' % i, dx, dy, dz, U(1.3), mat_flat('holm', '#1c1612', rough=1.0), 0.5, 1.0, 1.4)
        ball('moss', 0.06, 0.05, U(2.2), U(2.6), mat_flat('mossm', '#5c7a3c', rough=0.95), 1.0, 0.8, 0.6)
    if extra:
        if extra.startswith('berries'):
            bc = extra.split(':')[1]
            for i, (dx, dy, dz) in enumerate([(-0.09, 0.02, U(30)), (0.07, -0.03, U(26)), (0.0, 0.05, U(34)), (-0.03, -0.05, U(28)),
                                              (0.13, 0.04, U(30)), (-0.14, -0.03, U(27)), (0.03, 0.02, U(22))]):
                ball('berry%d' % i, dx, dy, dz, U(1.6), mat_flat('berrym', bc, rough=0.5))
        elif extra.startswith('flowers'):
            for i, (dx, dy, dz, c) in enumerate([(-0.05, 0.03, U(16), '#e58aa5'), (0.04, -0.02, U(17), '#f2c14e'), (0.0, 0.0, U(14), '#fff2d8'),
                                                  (-0.12, 0.06, U(12), '#e58aa5'), (0.12, -0.03, U(13), '#f2c14e'), (0.02, 0.10, U(11), '#fff2d8')]):
                ball('fl%d' % i, dx, dy, dz, U(1.5), mat_flat('flm%d' % i, c, rough=0.6))
        elif extra == 'blossom':
            for i, (dx, dy, dz) in enumerate([(-0.13, 0.02, U(34)), (0.12, -0.03, U(30)), (0.02, 0.06, U(26)), (0.15, 0.04, U(33)),
                                              (-0.18, -0.03, U(30)), (0.02, -0.14, U(35)), (-0.04, 0.12, U(38))]):
                ball('bl%d' % i, dx, dy, dz, U(2.0), leafm[4], 1.1, 1.1, 0.6)
    # grass and tiny flowers at the base
    for i, (dx, dy, c) in enumerate([(-0.16, -0.08, 1), (0.14, 0.10, 0), (0.05, 0.17, 2), (-0.14, 0.14, 0)]):
        cone('tgrass%d' % i, dx, dy, 0, U(1.1), U(4.8), mat_flat('tgrassm%d' % i, PAL['grassTuft'][c]), verts=5, r2=U(0.3))
    shadow_disc(U(9))

# -------------------------------------------------------------- buildings ---
def win_grid(face_c, normal, wall_len, z0, rows, cols, pane_h, row_gap, wm, frame=None, sill=True):
    """Windows slightly proud of a wall, each with a raised frame, sill and mullion.
    face_c=(x,y) of the wall face, normal outward."""
    n = mathutils.Vector(normal)
    t = mathutils.Vector((-n.y, n.x, 0))
    cell = wall_len / cols
    fm = frame or frame_mat()
    sm = sill_mat()
    for r in range(rows):
        for c in range(cols):
            u = -wall_len / 2 + (c + 0.5) * cell
            px = face_c[0] + n.x * 0.006 + t.x * u
            py = face_c[1] + n.y * 0.006 + t.y * u
            sx = abs(n.x) * 0.012 + abs(t.x) * (cell * 0.55)
            sy = abs(n.y) * 0.012 + abs(t.y) * (cell * 0.55)
            zb = z0 + r * row_gap
            # frame sits just behind the glass, wider and taller in-plane
            fw = cell * 0.68
            fx = abs(n.x) * 0.008 + abs(t.x) * fw
            fy = abs(n.y) * 0.008 + abs(t.y) * fw
            box('wfr_%d_%d' % (r, c), px, py, zb - U(1.2), fx, fy, pane_h + U(2.4), fm)
            box('win_%d_%d' % (r, c), px + n.x * 0.004, py + n.y * 0.004, zb, sx, sy, pane_h, wm)
            if cell > U(7.5):
                mw = cell * 0.045
                mx = abs(n.x) * 0.013 + abs(t.x) * mw
                my = abs(n.y) * 0.013 + abs(t.y) * mw
                box('wmv_%d_%d' % (r, c), px + n.x * 0.005, py + n.y * 0.005, zb, mx, my, pane_h, fm)
                mh_x = abs(n.x) * 0.013 + abs(t.x) * (cell * 0.58)
                mh_y = abs(n.y) * 0.013 + abs(t.y) * (cell * 0.58)
                box('wmh_%d_%d' % (r, c), px + n.x * 0.005, py + n.y * 0.005, zb + pane_h * 0.48, mh_x, mh_y, U(0.9), fm)
            if sill:
                swx = abs(n.x) * 0.016 + abs(t.x) * (cell * 0.74)
                swy = abs(n.y) * 0.016 + abs(t.y) * (cell * 0.74)
                box('wsl_%d_%d' % (r, c), px + n.x * 0.004, py + n.y * 0.004, zb - U(2.0), swx, swy, U(1.3), sm)

def flower_box(prefix, face_c, normal, wall_len, z, idx=0, count=3):
    """Small window box with a pressing of flowers on the left wall."""
    n = mathutils.Vector(normal)
    t = mathutils.Vector((-n.y, n.x, 0))
    u = -wall_len / 2 + (idx + 0.5) * wall_len / count
    px = face_c[0] + n.x * 0.06 + t.x * u
    py = face_c[1] + n.y * 0.06 + t.y * u
    sx = abs(n.x) * U(3.0) + abs(t.x) * U(7.5)
    sy = abs(n.y) * U(3.0) + abs(t.y) * U(7.5)
    box(prefix + '_fbx', px, py, z, sx, sy, U(2.2), detail_mat('fbox', '#7a5a3c', rough=0.9))
    for k, c in enumerate(('#e8849b', '#f2c14e', '#fff2d8')):
        ball(prefix + '_fbf%d' % k, px + t.x * (k - 1) * U(2.2) + n.x * U(0.8),
             py + t.y * (k - 1) * U(2.2) + n.y * U(0.8), z + U(3.4), U(1.35),
             detail_mat('ffl' + c, c, rough=0.68))
    ball(prefix + '_fbg', px, py, z + U(2.8), U(2.6), detail_mat('fleaf', '#3e7a43', rough=0.92), 1.2, 1.2, 0.7)

def build_house():
    st = HOUSE
    shadow_disc(0.30)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.58
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, U(12), mat_flat('wallL', st['left']))
    cone('roof', 0, 0, z0 + U(12), w * 0.76, U(9), mat_flat('roofm', st['roof'], rough=0.75), verts=4, r2=U(0.5))
    bpy.data.objects['roof'].rotation_euler = (0, 0, math.radians(45))
    # brick foundation skirt, corner boards and eave fascia
    box('found', 0, 0, z0 - U(0.2), w + U(2.2), d + U(2.2), U(3.2), mat_flat('foundm', '#8d8172', rough=0.95))
    box('eaves', 0, 0, z0 + U(11.2), w + U(1.8), d + U(1.8), U(1.4), mat_flat('eavesm', st['trim'], rough=0.8))
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        box('corner%d' % i, sx * (w / 2 - U(0.6)), sy * (d / 2 - U(0.6)), z0, U(1.4), U(1.4), U(12), mat_flat('cornerm', st['trim']))
    # door + trim on the LEFT wall (world +X face)
    box('door', w / 2, 0.16, z0, 0.014, U(5.5), U(8), mat_flat('doorm', st['door']))
    box('trim', w / 2 + 0.006, 0.16, z0, 0.008, U(6.5), U(8.6), mat_flat('trimm', st['trim']))
    door_frame('hdoor', 'x', w / 2, 0.16, z0, width=U(5.5), height=U(8), trim=mat_flat('htrimm', st['trim']))
    door_steps('hstep', 'x', w / 2, 0.16, width=U(5.5))
    door_canopy('hcan', 'x', w / 2, 0.16, z0 + U(9.4), width=U(8.4), depth=U(4.4),
                mat=mat_flat('hcanm', st['roof'], rough=0.8))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.5), 1, 2, U(4.4), U(5.2), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4.5), 1, 2, U(4.4), U(5.2), mat_glass('winm', st['win']))
    flower_box('hfb0', (w / 2, 0), (1, 0, 0), d, z0 + U(4.0), idx=1, count=2)
    flower_box('hfb1', (0, d / 2), (0, 1, 0), w, z0 + U(4.0), idx=0, count=2)
    # roof dormer + skylight on the visible right slope
    dormer('hdorm', 0.02, 0.15, z0 + U(13.6), st['left'], st['roof'], w=U(8))
    box('hskyf', -0.14, 0.12, z0 + U(13.4), U(8.5), U(6.2), U(1.1), frame_mat())
    box('hskyg', -0.14, 0.12, z0 + U(14.4), U(7.0), U(4.8), U(0.7), mat_glass('hskygm', st['win']))
    # chimney with cap, terracotta pots and flashing
    box('chim', -0.10, -0.10, z0 + U(16), U(4), U(4), U(9), mat_flat('chimm', '#7b5a45'))
    box('chimcap', -0.10, -0.10, z0 + U(25), U(5), U(5), U(2), mat_flat('chimcapm', '#4a3426'))
    for k in range(2):
        cyl('chimpot%d' % k, -0.10 + (k - 0.5) * U(2.0), -0.10, z0 + U(27), U(1.0), U(2.6),
            mat_flat('chimpotm', '#b55a36', rough=0.8), verts=8)
    box('chimflash', -0.10, -0.10, z0 + U(15.4), U(6), U(6), U(1.0), mat_flat('flashm', '#60605a', rough=0.6))
    # porch planter, lamp, mailbox and front path
    planter('hplanter', w / 2 + U(7), 0.34, 0, '#356f3c', '#63a45c', scale=0.85)
    lamp_post('hlamp', w / 2 + U(4.2), -0.32, 0, h=U(22), arm_dir=-1)
    cyl('hmail', 0.48, -0.22, 0, U(0.7), U(14), dark_trim(), verts=6)
    box('hmailbox', 0.48, -0.22, U(13), U(4.2), U(3.0), U(3.0), mat_flat('hmailm', '#3f6da8', rough=0.6))
    box('hpath0', w / 2 + U(8.2), 0.16, 0, U(5.0), U(7.5), U(1.0), step_mat())
    box('hpath1', w / 2 + U(12.0), 0.16, 0, U(4.5), U(7.5), U(0.8), detail_mat('pathd', '#cdbf9f', rough=0.95))

def build_apartment(floors=4):
    st = APT
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.66
    z0 = U(3)
    H = U(18 + (floors - 2) * 6)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    belt_courses('apt', w, d, z0, H, count=max(2, floors // 2))
    corner_pilasters('apt', w, d, z0, H)
    box('roofslab', 0, 0, z0 + H, w + U(1.5), d + U(1.5), U(2.4), mat_flat('roofm', st['roof']))
    roof_parapet('aptpar', w + U(1.5), d + U(1.5), z0 + H + U(2.4))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4), floors, 3, U(3.4), U(6.4), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4), floors, 3, U(3.4), U(6.4), mat_glass('winm', st['win']))
    box('door', w / 2, 0.10, z0, 0.014, U(6), U(8), mat_flat('doorm', '#3c2b20'))
    door_frame('aptdoor', 'x', w / 2, 0.10, z0, width=U(6), height=U(8))
    door_steps('aptstep', 'x', w / 2, 0.10, width=U(6))
    door_canopy('aptcan', 'x', w / 2, 0.10, z0 + U(9.6), width=U(11), depth=U(5.2))
    # little iron balconies on two floors of the left wall
    for f in range(1, min(floors, 4)):
        z = z0 + U(3.2) + f * U(6.4)
        box('balc%d' % f, w / 2 + U(2.6), 0, z, U(4.8), U(20), U(0.9), detail_mat('balcslab', '#9a9588', rough=0.8))
        for k in range(5):
            yy = -0.2 + k * 0.1
            box('balcr%d_%d' % (f, k), w / 2 + U(4.8), yy, z + U(0.9), U(0.6), U(0.6), U(6.2), dark_trim())
        box('balct%d' % f, w / 2 + U(4.8), 0, z + U(7.0), U(0.8), U(20), U(0.8), dark_trim())
    # window flower boxes on a couple of floors
    flower_box('aptfb0', (w / 2, 0), (1, 0, 0), d, z0 + U(3.0) + U(6.4), idx=0, count=3)
    flower_box('aptfb1', (0, d / 2), (0, 1, 0), w, z0 + U(3.0) + U(12.8), idx=2, count=3)
    # side air conditioners
    for k in range(2):
        box('aptac%d' % k, w / 2 + U(1.6), -0.20 + k * 0.20, z0 + U(3.4) + k * U(6.4), U(3.0), U(4.5), U(3.0), metal_mat())
    cyl('tank', -0.14, 0.12, z0 + H + U(2.4), U(4), U(7), mat_flat('tankm', '#b8a27e', rough=0.6), verts=12)
    cyl('tankcap', -0.14, 0.12, z0 + H + U(9.4), U(4.4), U(1.4), mat_flat('tankcapm', '#8c6a48'), verts=12)
    box('ac', 0.12, -0.06, z0 + H + U(2.4), U(6), U(4), U(2.4), mat_flat('acm', '#55534e'))
    roof_clutter('aptrc', w * 0.7, d * 0.7, z0 + H + U(2.4), antenna=True, tank=False)
    planter('aptpl', w / 2 + U(6.2), -0.34, 0, '#356f3c', '#63a45c', scale=0.8)
    lamp_post('aptlamp', w / 2 + U(5.2), 0.40, 0, h=U(24), arm_dir=-1)

def build_shop():
    st = SHOP
    shadow_disc(0.32)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.68
    z0 = U(3)
    H = U(15)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    belt_courses('shopbelt', w, d, z0, H, count=1)
    corner_pilasters('shop', w, d, z0, H)
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(1.8), mat_flat('roofm', st['roof']))
    roof_parapet('shoppar', w + U(1), d + U(1), z0 + H + U(1.8), h=U(2.2))
    # awnings: left wall (world +X) 4 stripes, right wall (world +Y) 3 stripes
    for i in range(4):
        u = -d / 2 + (i + 0.5) * (d / 4)
        c = st['awn'] if i % 2 == 0 else st['awn2']
        box('awnL%d' % i, w / 2 + U(2.2), u, z0 + U(8), U(4.4), d / 4 - U(0.6), U(2.4), mat_flat('awnLm%d' % i, c, rough=0.7))
        box('awnLf%d' % i, w / 2 + U(4.3), u, z0 + U(7.3), U(0.8), d / 4 - U(0.6), U(2.4),
            mat_flat('awnLfm', st['awn2'] if i % 2 == 0 else st['awn'], rough=0.7))
    for i in range(3):
        u = -w / 2 + (i + 0.5) * (w / 3)
        c = st['awn'] if i % 2 == 1 else st['awn2']
        box('awnR%d' % i, u, d / 2 + U(2.2), z0 + U(8), w / 3 - U(0.6), U(4.4), U(2.4), mat_flat('awnRm%d' % i, c, rough=0.7))
        box('awnRf%d' % i, u, d / 2 + U(4.3), z0 + U(7.3), w / 3 - U(0.6), U(0.8), U(2.4),
            mat_flat('awnRfm', st['awn2'] if i % 2 == 1 else st['awn'], rough=0.7))
    for s, xx in enumerate((-w * 0.44, w * 0.44)):
        strut('awnrod%d' % s, (xx, d / 2 + U(4.6), z0 + U(7.2)), (xx, d / 2 + U(0.4), z0 + U(8.6)), U(0.5), dark_trim(), verts=6)
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(3.4), 1, 3, U(4.6), U(4.4), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(3.4), 1, 3, U(4.6), U(4.4), mat_glass('winm', st['win']))
    box('door', w / 2, 0.12, z0, 0.014, U(5), U(7), mat_flat('doorm', '#3c2b20'))
    door_frame('shopdoor', 'x', w / 2, 0.12, z0, width=U(5), height=U(7))
    door_steps('shopstep', 'x', w / 2, 0.12, width=U(5))
    # storefront flower box + bench + sidewalk sign
    flower_box('shopfbox', (w / 2, 0), (1, 0, 0), d, z0 + U(2.4), idx=0, count=3)
    bench('shopbench', w / 2 + U(7.5), -0.14, 0, length=U(10))
    box('signp1', -0.10, 0.06, z0 + H + U(1.8), U(1.6), U(1.6), U(8), mat_flat('signpm', '#3a2a1c'))
    box('signp2', 0.10, 0.06, z0 + H + U(1.8), U(1.6), U(1.6), U(8), mat_flat('signpm2', '#3a2a1c'))
    box('sign', 0, 0.06, z0 + H + U(8.5), U(22), U(1.6), U(7), mat_emit('signm', st['sign'], 0.9))
    box('signframe', 0, 0.06, z0 + H + U(8.0), U(24), U(1.0), U(0.8), dark_trim())
    box('signframe2', 0, 0.06, z0 + H + U(15.0), U(24), U(1.0), U(0.8), dark_trim())
    # rooftop AC, vent, and a rooftop menu board
    roof_clutter('shoprc', w * 0.62, d * 0.62, z0 + H + U(1.8), antenna=False)
    box('menuboard', 0.32, -0.26, z0, U(0.7), U(8), U(10), dark_trim())
    box('menuframe', 0.32, -0.26, z0 + U(1), U(0.9), U(9), U(9), sill_mat())
    lamp_post('shoplamp', w / 2 + U(8.8), 0.36, 0, h=U(25), arm_dir=-1)
    planter('shopplanter', w / 2 + U(5.2), 0.40, 0, '#356f3c', '#63a45c', scale=0.82)

def build_office(floors=6):
    st = OFFICE
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.62
    z0 = U(3)
    H = U(18 + floors * 4.5)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    belt_courses('off', w, d, z0, H, count=max(2, floors // 2))
    corner_pilasters('off', w, d, z0, H)
    # vertical gold accent strips on the left wall corners
    for k in range(2):
        box('offacc%d' % k, w / 2 + U(0.4), (-1 + 2 * k) * d * 0.30, z0 + U(2), U(1.0), U(2.2), H - U(4), gold_mat())
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4), floors, 3, U(3.6), U(6.6), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4), floors, 3, U(3.6), U(6.6), mat_glass('winm', st['win']))
    box('pent', 0, 0, z0 + H, w * 0.62, d * 0.62, U(8), mat_flat('wallL2', st['left']))
    box('penttrim', 0, 0, z0 + H + U(7.4), w * 0.68, d * 0.68, U(1.2), gold_mat())
    cone('spire', 0, 0, z0 + H + U(8), w * 0.34, U(11), mat_flat('spirem', st['accent'], rough=0.6), verts=4, r2=U(0.4))
    bpy.data.objects['spire'].rotation_euler = (0, 0, math.radians(45))
    box('entrance', w / 2, 0.10, z0, 0.014, U(8), U(8), mat_flat('entm', '#26323c'))
    door_frame('offdoor', 'x', w / 2, 0.10, z0, width=U(8), height=U(8), trim=sill_mat())
    door_steps('offstep', 'x', w / 2, 0.10, width=U(8))
    door_canopy('offcan', 'x', w / 2, 0.10, z0 + U(9.4), width=U(14), depth=U(6.0), mat=mat_flat('offcanm', '#2e4658'))
    # glass entrance mullions either side of the door
    for k in range(2):
        box('offgl%d' % k, w / 2 + U(0.6), -0.26 + k * 0.52, z0 + U(1), U(0.8), U(10), U(8), mat_glass('offglm', st['win']))
    roof_parapet('offpar', w, d, z0 + H + U(1.2), h=U(2.0))
    roof_clutter('offrc', w * 0.66, d * 0.66, z0 + H + U(0.6), antenna=False)
    planter('offplL', w / 2 + U(5.4), 0.36, 0, '#356f3c', '#63a45c', scale=0.82)
    planter('offplR', w / 2 + U(5.4), -0.36, 0, '#356f3c', '#63a45c', scale=0.82)
    lamp_post('offlamp', w / 2 + U(7.2), 0.50, 0, h=U(26), arm_dir=-1)

def build_factory(large=False):
    st = FACTORY
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.72
    z0 = U(3)
    H = U(22) if large else U(14)
    box('main', 0, 0, z0, w, d, H, mat_flat('mainm', st['left']))
    # brick pilasters + roof-edge trim
    for k in range(4):
        yy = -w / 2 + (k + 0.5) * w / 4
        box('pil%d' % k, w / 2 + U(0.4), yy, z0, U(1.6), U(2.4), H, mat_flat('pilm', '#7a5440', rough=0.9))
    box('rooftrim', 0, 0, z0 + H - U(0.4), w + U(1.2), d + U(1.2), U(1.6), dark_trim())
    for i in range(3):
        u = -w / 2 + (i + 0.5) * (w / 3)
        box('saw%d' % i, u, 0, z0 + H, w / 3 - U(0.8), d, U(4), mat_glass('sawm', st['win']))
        box('sawframe%d' % i, u - w / 6 + U(0.4), 0, z0 + H, U(1.2), d + U(0.8), U(4.6), dark_trim())
        box('sawvent%d' % i, u, -d * 0.22, z0 + H + U(4), U(5.5), U(5.5), U(2.2), metal_mat())
    sh = U(26) if large else U(18)
    box('stack', -0.18, -0.14, z0, U(5), U(5), sh, mat_flat('stackm', st['stack']))
    box('stackband', -0.18, -0.14, z0 + sh - U(4), U(5.4), U(5.4), U(3), mat_flat('bandm', st['band']))
    box('stackcap', -0.18, -0.14, z0 + sh, U(6.0), U(6.0), U(1.4), dark_trim())
    # rivet rings on the stack
    for k in range(3):
        box('stackring%d' % k, -0.18, -0.14, z0 + sh * (0.25 + k * 0.2), U(5.5), U(5.5), U(0.8), metal_mat())
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.2), 1, 3, U(4), U(4.6), mat_glass('fwinm', st['win']))
    box('door', w / 2, 0.12, z0, 0.012, U(7), U(9), mat_flat('fdoorm', st['door']))
    door_frame('fd', 'x', w / 2, 0.12, z0, width=U(7), height=U(9))
    # loading dock canopy with crates on the right wall
    box('dock', 0.05, d / 2 + U(3.4), z0 + U(5), U(26), U(6.2), U(1.4), dark_trim())
    for s in (-1, 1):
        strut('dockpost%d' % s, (0.05 + s * U(10), d / 2 + U(5.2), 0), (0.05 + s * U(10), d / 2 + U(5.2), z0 + U(5)), U(0.6), dark_trim(), verts=6)
    for k in range(3):
        box('crate%d' % k, -0.22 + k * 0.11, d / 2 + U(4.6), 0, U(6.2), U(6.2), U(4.8), detail_mat('cratem', '#9a7448', rough=0.9))
        box('cratet%d' % k, -0.22 + k * 0.11, d / 2 + U(4.6), U(4.8), U(6.6), U(6.6), U(0.7), dark_trim())
    # pipes and ladder on the left wall
    for k in range(2):
        strut('pipe%d' % k, (w / 2 + U(1.6), -0.26 + k * 0.1, U(3)), (w / 2 + U(1.6), -0.26 + k * 0.1, z0 + H), U(0.75), metal_mat(), verts=8)
        strut('pipeel%d' % k, (w / 2 + U(1.6), -0.26 + k * 0.1, z0 + H), (w / 2 + U(1.6), -0.26 + k * 0.1, z0 + H - U(8)), U(0.75), metal_mat(), verts=8)
    for k in range(6):
        box('ladder%d' % k, -w / 2 - U(0.9), 0.16, z0 + U(2) + k * U(3.6), U(0.6), U(6.4), U(0.6), dark_trim())
    # yard light + pallet stack
    lamp_post('flamp', w / 2 + U(6.2), -0.32, 0, h=U(28), arm_dir=-1)
    for k in range(2):
        box('pallet%d' % k, w / 2 + U(6.0), 0.28, k * U(1.8), U(10), U(7), U(1.8), detail_mat('palletm', '#a58254', rough=0.9))
    if large:
        box('wing', 0.34, -0.05, z0, w * 0.5, d * 0.7, U(10), mat_flat('wingm', st['left']))
        box('wingtrim', 0.34, -0.05, z0 + U(10), w * 0.54, d * 0.74, U(1.2), dark_trim())
        cyl('ftank', 0.38, 0.24, z0, U(6), U(9), mat_flat('ftankm', '#c4c1b6', rough=0.6), verts=12)
        cyl('ftankband', 0.38, 0.24, z0 + U(4), U(6.3), U(1.6), mat_flat('ftankbandm', st['band']), verts=12)
        cyl('ftankcap', 0.38, 0.24, z0 + U(9), U(5.2), U(1.2), dark_trim(), verts=12)

def build_apartment_block():
    build_apartment(floors=8)
    # extra roof structures and a courtyard-side annex make the 2x2 block read larger
    cyl('blk_tank2', 0.36, -0.28, U(3) + U(18 + 6 * 6) + U(2.4), U(6), U(9), mat_flat('blktankm', '#b8a27e', rough=0.6), verts=14)
    cyl('blk_tank2c', 0.36, -0.28, U(3) + U(18 + 6 * 6) + U(11.4), U(6.4), U(1.6), mat_flat('blktankcm', '#8c6a48'), verts=14)
    box('blk_pent', -0.30, -0.26, U(3) + U(18 + 6 * 6) + U(2.4), U(22), U(18), U(10), mat_flat('blkpentm', APT['left'], rough=0.9))
    box('blk_pentt', -0.30, -0.26, U(3) + U(18 + 6 * 6) + U(12.4), U(24), U(20), U(1.6), mat_flat('blkpenttm', APT['roof'], rough=0.85))
    for f in range(0, 8, 2):
        z = U(3) + U(4.2) + f * U(6.4)
        box('blk_balcL%d' % f, 0.50, 0, z, U(4.5), U(55), U(0.9), detail_mat('balcslab', '#9a9588', rough=0.8))
        for k in range(5):
            box('blk_balcr%d_%d' % (f, k), 0.52, -0.34 + k * 0.17, z + U(0.9), U(0.6), U(0.6), U(6), dark_trim())
        box('blk_balct%d' % f, 0.52, 0, z + U(6.8), U(0.8), U(55), U(0.8), dark_trim())
    box('blk_awning', 0.44, 0.0, U(3) + U(8.2), U(6.4), U(30), U(1.8), gold_mat())
    door_canopy('blkcan', 'x', 0.33, 0.10, U(3) + U(10.2), width=U(15), depth=U(7.2))
    door_steps('blkstep', 'x', 0.33, 0.10, width=U(8))
    planter('blkpl1', 0.56, 0.42, 0, '#356f3c', '#63a45c', scale=1.0)
    planter('blkpl2', 0.56, -0.42, 0, '#356f3c', '#63a45c', scale=1.0)
    lamp_post('blklamp1', 0.54, 0.58, 0, h=U(30), arm_dir=-1)
    lamp_post('blklamp2', -0.54, 0.24, 0, h=U(30), arm_dir=1)

def build_office_block():
    build_office(floors=9)
    # stepped crown, glass atrium and rooftop sign
    top = U(3) + U(18 + 9 * 4.5)
    box('ob_crown1', 0, 0, top + U(8), 0.52, 0.52, U(8), mat_flat('obcrownm', OFFICE['left'], rough=0.8))
    box('ob_crown1t', 0, 0, top + U(15.4), 0.56, 0.56, U(1.2), gold_mat())
    cone('ob_spire', 0, 0, top + U(16.4), 0.20, U(16), mat_flat('obspirem', OFFICE['accent'], rough=0.6), verts=4, r2=U(0.3))
    bpy.data.objects['ob_spire'].rotation_euler = (0, 0, math.radians(45))
    box('ob_atrium', 0.32, -0.18, U(3) + U(2), U(14), U(34), U(62), mat_glass('obatrium', '#9fd6f2'))
    for k in range(4):
        box('ob_atriumf%d' % k, 0.32 + U(1.2), -0.18 + (k - 1.5) * U(8), U(3) + U(2), U(1.0), U(1.6), U(62), gold_mat())
    box('ob_signpost', -0.42, 0.40, top + U(2), U(2), U(2), U(18), dark_trim())
    box('ob_sign', -0.42, 0.40, top + U(16), U(28), U(1.6), U(10), mat_emit('obsignm', '#f2c14e', 0.9))
    for f in range(0, 9, 2):
        z = U(3) + U(4) + f * U(6.6)
        box('ob_ledge%d' % f, 0.30, 0, z + U(5.8), U(3.0), U(58), U(0.9), sill_mat())
    planter('obpl1', 0.58, 0.44, 0, '#356f3c', '#63a45c', scale=0.95)
    planter('obpl2', 0.58, -0.44, 0, '#356f3c', '#63a45c', scale=0.95)
    lamp_post('oblamp1', 0.56, 0.62, 0, h=U(32), arm_dir=-1)
    lamp_post('oblamp2', -0.56, 0.26, 0, h=U(32), arm_dir=1)

def build_factory_complex():
    build_factory(large=True)
    # second stack, tank farm, warehouse bay and fence
    box('fc_stack2', -0.42, 0.30, U(3), U(5), U(5), U(32), mat_flat('fcstackm', FACTORY['stack']))
    box('fc_stack2b', -0.42, 0.30, U(3) + U(28), U(5.4), U(5.4), U(3), mat_flat('fcstackbm', FACTORY['band']))
    box('fc_stack2c', -0.42, 0.30, U(3) + U(32), U(6.0), U(6.0), U(1.4), dark_trim())
    for i, (dx, dy) in enumerate(((0.36, 0.34), (0.48, 0.02), (0.30, -0.34))):
        cyl('fc_tank%d' % i, dx, dy, U(3), U(8), U(13), mat_flat('fctankm', '#d9d4c4', rough=0.65), verts=16)
        cyl('fc_tankb%d' % i, dx, dy, U(3) + U(7), U(8.3), U(2.0), mat_flat('fctankbm', FACTORY['band']), verts=16)
        cyl('fc_tankc%d' % i, dx, dy, U(3) + U(13), U(7.0), U(1.4), dark_trim(), verts=16)
    box('fc_bay', 0.14, 0.50, U(3), U(28), U(6), U(16), mat_flat('fcbaym', FACTORY['right']))
    box('fc_baydoor', 0.14, 0.58, U(3), U(22), U(0.6), U(12), mat_flat('fcbaydoorm', '#4b3d33', rough=0.85))
    for k in range(4):
        box('fc_bayrib%d' % k, 0.14, 0.56, U(3) + U(2.6 * k + 2), U(22), U(0.8), U(0.7), dark_trim())
    box('fc_bayroof', 0.14, 0.46, U(3) + U(16), U(30), U(14), U(1.6), dark_trim())
    for k in range(6):
        box('fc_fence%d' % k, -0.58 + k * 0.23, 0.61, 0, U(1.2), U(1.2), U(8), dark_trim())
    for k in range(5):
        box('fc_fencerail%d' % k, -0.46 + k * 0.23, 0.61, U(5), U(23), U(0.5), U(0.6), dark_trim())
    lamp_post('fclamp', -0.58, -0.46, 0, h=U(34), arm_dir=1)

def build_park_upgraded():
    build_park()
    # gilded entrance arch, fountain and corner planters
    for s in (-1, 1):
        box('upg_archpost%d' % s, 0.42, 0.30 + s * 0.10, U(6), U(2.2), U(2.2), U(22), gold_mat())
        ball('upg_archball%d' % s, 0.42, 0.30 + s * 0.10, U(29.5), U(2.2), gold_mat())
    box('upg_archbeam', 0.42, 0.30, U(26), U(2.4), U(28), U(2.4), gold_mat())
    cyl('upg_fountbasin', -0.02, 0.04, U(6.08), U(6.4), U(1.2), sill_mat(), verts=18)
    ball('upg_fountwater', -0.02, 0.04, U(7.0), U(5.4), detail_mat('fountwater', '#4a97e0', rough=0.18, spec=0.5), 1.0, 1.0, 0.16)
    cyl('upg_fountspout', -0.02, 0.04, U(7.2), U(1.2), U(7.0), sill_mat(), verts=10)
    ball('upg_founttop', -0.02, 0.04, U(14.6), U(2.2), gold_mat(), 1.0, 1.0, 0.8)
    ball('upg_fountjet', -0.02, 0.04, U(16.4), U(1.0), mat_emit('upgjetm', '#bfe4ff', 1.0), 1.0, 1.0, 1.8)
    for k, (x, y) in enumerate(((0.40, 0.36), (0.40, -0.36), (-0.40, 0.40), (-0.42, -0.40))):
        planter('upg_pkpl%d' % k, x, y, U(6), '#3b7c42', '#6db066', scale=0.72)
    for k, (x, y) in enumerate(((0.30, 0.42), (-0.04, 0.42), (-0.34, 0.42))):
        ball('upg_pkball%d' % k, x, y, U(8.6), U(2.6), gold_mat(), 1.0, 1.0, 0.8)
        cyl('upg_pkpost%d' % k, x, y, U(6), U(0.9), U(6), gold_mat(), verts=8)
    lamp_post('upg_pklamp', -0.40, 0.06, U(6), h=U(26), arm_dir=1)

def build_stadium_upgraded():
    build_stadium()
    # gilded gate surrounds, corner flags and formal plinth planters
    for k in range(3):
        box('upg_stgate%d' % k, 1.26, 0, U(4) + k * U(9), U(5.2), U(50), U(1.6), gold_mat())
    for k, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cyl('upg_stflagpole%d' % k, sx * 0.96, sy * 0.96, U(4), U(0.8), U(44), gold_mat(), verts=8)
        box('upg_stflag%d' % k, sx * 0.96 + U(6), sy * 0.96, U(4) + U(36), U(11), 0.02, U(7), gold_mat())
        ball('upg_stball%d' % k, sx * 0.96, sy * 0.96, U(49), U(2.0), gold_mat())
        planter('upg_stpl%d' % k, sx * 0.90, sy * 0.90, U(4), '#356f3c', '#63a45c', scale=0.95)
    # gold rim along the upper terrace
    box('upg_stbelt1', 0, 0, U(23), 2.02, 2.02, U(1.2), gold_mat())
    box('upg_stbelt2', 0, 0, U(27), 1.72, 1.72, U(1.2), gold_mat())

def build_solar_upgraded():
    build_solar()
    # gilded fence, flag, upgraded inverter and planters (no roof/body slab)
    for k in range(5):
        box('upg_spost%d' % k, -0.62 + k * 0.31, 0.62, U(4), U(1.4), U(1.4), U(13), gold_mat())
        ball('upg_sball%d' % k, -0.62 + k * 0.31, 0.62, U(18), U(1.5), gold_mat())
    for k in range(4):
        box('upg_srail%d' % k, -0.465 + k * 0.31, 0.62, U(13), U(31), U(0.7), U(0.7), gold_mat())
    for k in range(4):
        box('upg_spostb%d' % k, -0.62 + k * 0.41, -0.62, U(4), U(1.4), U(1.4), U(13), gold_mat())
        ball('upg_sballb%d' % k, -0.62 + k * 0.41, -0.62, U(18), U(1.5), gold_mat())
    box('upg_srailb', 0.0, -0.62, U(13), U(125), U(0.7), U(0.7), gold_mat())
    cyl('upg_sflagpole', -0.54, -0.50, U(4), U(0.8), U(30), gold_mat(), verts=8)
    ball('upg_sflagtop', -0.54, -0.50, U(35), U(1.8), gold_mat())
    box('upg_sflag', -0.54 + U(6), -0.50, U(4) + U(24), U(11), 0.02, U(6.5), detail_mat('flagcloth', '#b63a2c', rough=0.8))
    box('upg_sbatt', 0.44, 0.40, U(4), U(16), U(11), U(12), detail_mat('battm', '#e4b03a', rough=0.5))
    box('upg_sbatch', 0.44, 0.40, U(16), U(17), U(12), U(1.4), dark_trim())
    for k in range(3):
        box('upg_sbatv%d' % k, 0.44, 0.47, U(7 + k * 2.4), U(10), U(0.4), U(0.9), dark_trim())
    planter('upg_spl1', 0.50, -0.34, U(4), '#356f3c', '#63a45c', scale=0.78)
    planter('upg_spl2', 0.50, -0.52, U(4), '#356f3c', '#63a45c', scale=0.78)
    lamp_post('upg_slamp', -0.54, -0.56, U(4), h=U(26), arm_dir=1)

# ---- utilities & civic ----
def build_coal():
    shadow_disc(0.72)
    box('hall', -0.1, 0.08, 0, 0.9, 0.7, U(16), mat_flat('coalm', '#8f8a7c', rough=0.95))
    box('sawroof', -0.1, 0.08, U(16), 0.9, 0.7, U(3), mat_glass('coalwin', '#ffe1a1'))
    # hall pilasters, windows, control annex and rooftop vents
    for k in range(4):
        yy = 0.08 - 0.35 + (k + 0.5) * 0.175
        box('chp%d' % k, 0.36, yy, 0, U(1.8), U(2.6), U(16), mat_flat('chpm', '#6d6a61', rough=0.9))
    win_grid((0.35, 0.08), (1, 0, 0), 0.7, U(4.2), 2, 4, U(3.8), U(6.0), mat_glass('cwin', '#ffe1a1'))
    win_grid((-0.1, 0.43), (0, 1, 0), 0.9, U(4.2), 2, 4, U(3.8), U(6.0), mat_glass('cwin2', '#edc463'))
    box('ctrl', 0.18, 0.30, 0, U(18), U(13), U(11), mat_flat('ctrlm', '#b9ad8f', rough=0.9))
    box('ctrlroof', 0.18, 0.30, U(11), U(20), U(15), U(1.6), dark_trim())
    box('ctrlwin', 0.18, 0.30, U(4), U(0.6), U(8), U(4), mat_glass('ctrlwinm', '#ffe9b0'))
    box('ctrlvent', 0.18, 0.30, U(12.6), U(6), U(5), U(2.4), metal_mat())
    # twin stacks with bands and caps
    box('stack', -0.42, -0.34, 0, U(9), U(9), U(44), mat_flat('cstackm', '#8c8981', rough=0.9))
    box('cband', -0.42, -0.34, U(38), U(9.6), U(9.6), U(4), mat_flat('cbandm', '#9d3528'))
    box('cstackcap', -0.42, -0.34, U(44), U(10.2), U(10.2), U(1.6), dark_trim())
    box('cstack2', 0.08, -0.40, 0, U(6), U(6), U(31), mat_flat('cstack2m', '#8c8981', rough=0.9))
    box('cband2', 0.08, -0.40, U(27), U(6.5), U(6.5), U(3), mat_flat('cband2m', '#9d3528'))
    box('cstackcap2', 0.08, -0.40, U(31), U(7.0), U(7.0), U(1.4), dark_trim())
    for k in range(3):
        box('cstackring%d' % k, -0.42, -0.34, U(10 + k * 10), U(9.4), U(9.4), U(1.0), metal_mat())
    # coal pile with chunks and a conveyor into the hall
    cone('coalpile', 0.4, -0.3, 0, U(13), U(8), mat_flat('coalm2', '#2a2523', rough=1.0), verts=12)
    for k, (dx, dy, dz, r) in enumerate(((0.34, -0.24, U(6.5), U(2.4)), (0.47, -0.34, U(5.0), U(2.0)), (0.42, -0.38, U(3.0), U(2.2)),
                                          (0.28, -0.33, U(3.6), U(1.7)), (0.50, -0.22, U(3.2), U(1.8)))):
        ball('coalchunk%d' % k, dx, dy, dz, r, mat_flat('chunkm', '#3c3a3d', rough=0.9), 1.2, 1.0, 0.8)
    strut('conv', (0.40, -0.26, U(8)), (0.12, 0.05, U(19)), U(1.3), metal_mat(), verts=8)
    strut('convbelt', (0.40, -0.26, U(8.5)), (0.12, 0.05, U(19.5)), U(0.55), dark_trim(), verts=6)
    for k in range(3):
        t = 0.25 + k * 0.25
        strut('convsupp%d' % k, (0.40 - t * 0.28, -0.26 + t * 0.31, 0), (0.40 - t * 0.28, -0.26 + t * 0.31, U(8 + t * 11)),
              U(0.55), metal_mat(), verts=6)
    # cooling tower with waterline bands
    cyl('cool', 0.38, 0.4, 0, U(9), U(22), mat_flat('coolm', '#c4c1b6', rough=0.8), verts=16, r2=U(5))
    for k, zz in enumerate((U(6), U(14), U(20))):
        cyl('coolband%d' % k, 0.38, 0.4, zz, U(9.2 - k * 1.4), U(1.2), sill_mat(), verts=16)
    cyl('coolrim', 0.38, 0.4, U(22), U(5.2), U(1.2), dark_trim(), verts=16)
    # transformer yard + fence + sign
    for k, (dx, dy) in enumerate(((0.46, -0.04), (0.46, 0.08))):
        box('ctrans%d' % k, dx, dy, 0, U(7), U(5.5), U(8), metal_mat())
        box('ctranst%d' % k, dx, dy, U(8), U(7.4), U(5.9), U(1.2), dark_trim())
    for k in range(5):
        box('cfence%d' % k, -0.5 + k * 0.2, 0.5, 0, U(1.4), U(1.4), U(9), dark_trim())
    for k in range(4):
        box('crail%d' % k, -0.4 + k * 0.2, 0.5, U(5.5), U(20), U(0.6), U(0.6), dark_trim())
    box('csignpost', 0.48, 0.48, 0, U(1.4), U(1.4), U(24), dark_trim())
    box('csign', 0.48, 0.48, U(18), U(11), U(1.0), U(8), mat_flat('csignm', '#f2c14e', rough=0.6))
    lamp_post('clamp', 0.5, -0.42, 0, h=U(30), arm_dir=1)

def build_oil():
    shadow_disc(0.68)
    box('shed', -0.3, 0.2, 0, 0.55, 0.5, U(10), mat_flat('shedm', '#8f8a7c', rough=0.95))
    box('shedroof', -0.3, 0.2, U(10), 0.59, 0.54, U(1.6), mat_flat('shedroofm', '#5c4a3f'))
    box('shedwin', -0.30, 0.455, U(4.2), U(10), 0.6, U(4.2), mat_glass('shedwinm', '#ffe1a1'))
    box('sheddoor', 0.0, 0.20, 0, 0.6, U(8), U(8), mat_flat('sheddoorm', '#3c2a20'))
    box('shedvent', -0.3, 0.2, U(11.6), U(6), U(5), U(2.2), metal_mat())
    for i, (dx, dy) in enumerate(((0.32, 0.3), (0.45, 0.02), (0.30, -0.28))):
        cyl('tank%d' % i, dx, dy, 0, U(9), U(11), mat_flat('tankm', '#e6e0d0', rough=0.7), verts=16)
        cyl('tankband%d' % i, dx, dy, U(6), U(9.3), U(2), mat_flat('tankbandm', '#d0662c'), verts=16)
        cyl('tankcap%d' % i, dx, dy, U(11), U(8.0), U(1.4), dark_trim(), verts=16)
        # ladder + gauge on each tank
        box('tladd%d' % i, dx - U(7), dy, 0, U(0.9), U(4.2), U(12), dark_trim())
        for k in range(4):
            box('tladdr%d_%d' % (i, k), dx - U(6.4), dy, U(2 + k * 2.6), U(0.4), U(3.4), U(0.5), metal_mat())
        box('tgauge%d' % i, dx + U(2.5), dy, U(1.5), U(2.6), U(0.5), U(6), sill_mat())
    cyl('tank_small', 0.10, 0.36, 0, U(6), U(8), mat_flat('tanksm', '#d9d2c2', rough=0.7), verts=14)
    cyl('tank_smallb', 0.10, 0.36, U(4), U(6.2), U(1.6), mat_flat('tanksmb', '#c25a22'), verts=14)
    # pipe rack connecting the tanks to the shed
    for k in range(3):
        strut('prack%d' % k, (-0.06, 0.2 + (k - 1) * 0.13, U(2)), (0.34, 0.2 + (k - 1) * 0.13, U(2)), U(0.55), metal_mat(), verts=6)
        box('prackbase%d' % k, -0.06 + k * 0.16, 0.2, 0, U(1.4), U(12), U(2.4), dark_trim())
    for i, ang in enumerate((0.5, 2.05, 3.6, 5.15)):
        bx, by = math.cos(ang) * 0.1, math.sin(ang) * 0.1
        strut('der%d' % i, (bx, by, 0), (0.03, 0.03, U(30)), U(0.8), mat_flat('derm', '#7a6b58'))
    cyl('derrick_cap', 0.03, 0.03, U(30), U(1.6), U(2), mat_flat('dercapm', '#5c4a3f'), verts=8)
    box('derhead', 0.03, 0.03, U(32), U(4.2), U(1.2), U(2), dark_trim())
    # flare stack with a small flame
    cyl('flare', -0.42, -0.28, 0, U(0.9), U(24), metal_mat(), verts=8)
    ball('flareflame', -0.42, -0.28, U(26), U(2.2), mat_emit('flareflamem', '#ff9a2e', 1.6), 0.9, 0.9, 1.4)
    # bund wall, fence and sign
    for s in (-1, 1):
        box('bundx%d' % s, 0.38, s * 0.42, 0, U(28), U(2.2), U(4), mat_flat('bundm', '#a8a190', rough=0.95))
        box('bundy%d' % s, 0.38 + s * 0.18, 0.0, 0, U(2.2), U(44), U(4), mat_flat('bundm2', '#a8a190', rough=0.95))
    box('oil_sign', -0.42, 0.42, U(12), U(9), U(1.0), U(7), mat_flat('oilsignm', '#f2c14e', rough=0.6))
    lamp_post('olamp', -0.5, 0.0, 0, h=U(28), arm_dir=1)

def build_wind():
    shadow_disc(0.42)
    diamond('wpad', 0, 0, 0, 1.16, 1.16, mat_flat('wpadm', '#6f9f48'), h=U(4))
    # main turbine
    cone('mast', 0, 0, U(4), U(2.6), U(44), mat_flat('mastm', '#d8d6cc', rough=0.45), verts=12, r2=U(1.0))
    for k, zz in enumerate((U(10), U(24), U(38))):
        cyl('mastring%d' % k, 0, 0, zz, U(2.9 - k * 0.35), U(1.2), sill_mat(), verts=12)
    box('nacelle', 0.02, -0.02, U(45.4), U(5.2), U(7.2), U(4.2), mat_flat('nacellem', '#c9c7bd', rough=0.5))
    ball('hub', 0, 0, U(47.5), U(2.4), mat_flat('hubm', '#9aa1a6'))
    for i in range(3):
        ang = math.radians(i * 120)
        dx, dy = -math.sin(ang), math.cos(ang)
        L = U(21)
        box('blade%d' % i, dx * L / 2, dy * L / 2, U(47.5), U(1.7), L, U(0.8), mat_flat('bladem', '#eef0ee', rough=0.4), rot=ang)
        box('bladeband%d' % i, dx * L * 0.86, dy * L * 0.86, U(47.5), U(1.9), U(2.6), U(0.9), mat_flat('bladebandm', '#c94032', rough=0.6), rot=ang)
    # second smaller turbine
    mx, my = 0.33, -0.28
    cone('mast2', mx, my, U(4), U(2.0), U(30), mat_flat('mastm2', '#d8d6cc', rough=0.45), verts=12, r2=U(0.9))
    ball('hub2', mx, my, U(34.5), U(1.7), mat_flat('hubm2', '#9aa1a6'))
    for i in range(3):
        ang = math.radians(i * 120 + 35)
        dx, dy = -math.sin(ang), math.cos(ang)
        L = U(13)
        box('blade2_%d' % i, mx + dx * L / 2, my + dy * L / 2, U(34.5), U(1.4), L, U(0.7),
            mat_flat('bladem2', '#eef0ee', rough=0.4), rot=ang)
    # transformer kiosk, cable trench and perimeter posts
    box('wkiosk', -0.30, 0.28, U(4), U(13), U(10), U(11), mat_flat('wkioskm', '#b9b4a2', rough=0.85))
    box('wkioskroof', -0.30, 0.28, U(15), U(15), U(12), U(1.6), dark_trim())
    box('wkioskdoor', -0.235, 0.30, U(4), 0.6, U(7), U(8), mat_flat('wkioskdoorm', '#55606b'))
    strut('wcable1', (-0.24, 0.28, U(4)), (0.0, 0.0, U(4)), U(0.55), dark_trim(), verts=6)
    strut('wcable2', (-0.24, 0.28, U(4)), (0.28, -0.22, U(4)), U(0.45), dark_trim(), verts=6)
    for k in range(4):
        box('wpost%d' % k, -0.46 + k * 0.31, 0.46, U(4), U(1.0), U(1.0), U(8), dark_trim())
    for k in range(3):
        box('wrail%d' % k, -0.31 + k * 0.31, 0.46, U(10), U(30), U(0.5), U(0.5), dark_trim())
    lamp_post('wlamp', 0.0, -0.46, U(4), h=U(22), arm_dir=1)

def build_solar():
    shadow_disc(0.75)
    diamond('pad', 0, 0, 0, 1.35, 1.35, mat_flat('padm', PAL['grass'][2]), h=U(4))
    # gravel service strip along one edge
    diamond('strip', 0.46, 0.0, U(4.02), 0.36, 1.2, detail_mat('gravelstrip', '#b7ae96', rough=0.98))
    for i, (dx, dy) in enumerate(((0, 0), (0.55, 0), (0, 0.55), (0.55, 0.55), (-0.55, 0), (0, -0.55),
                                   (0.30, 0.30), (-0.55, 0.55), (0.55, -0.55))):
        box('post%d' % i, dx, dy, U(2), U(1.4), U(1.4), U(5), mat_flat('postm', '#7a7468'))
        p = box('panel%d' % i, dx, dy, U(7), U(15), U(11), U(0.8), mat_flat('panelm', '#234a91', rough=0.3, spec=0.5))
        p.rotation_euler = (math.radians(-18), 0, math.radians(45))
        # frame rails + cell-grid glint lines
        for s in (-1, 1):
            r = box('frame%d_%d' % (i, s), dx, dy + s * U(5.4), U(7), U(15.6), U(0.9), U(1.0), metal_mat())
            r.rotation_euler = (math.radians(-18), 0, math.radians(45))
        g = box('glint%d' % i, dx, dy, U(8.3), U(13.6), U(1.0), U(0.5), detail_mat('solglint', '#6fa1e8', rough=0.25, spec=0.5))
        g.rotation_euler = (math.radians(-18), 0, math.radians(45))
    # inverter cabinet, transformer, battery box and perimeter fence
    box('inverter', 0.46, -0.34, U(4), U(12), U(10), U(11), mat_flat('invm', '#b9b6a8', rough=0.85))
    box('inverterroof', 0.46, -0.34, U(15), U(13.6), U(11.6), U(1.4), dark_trim())
    box('inverterpanel', 0.52, -0.34, U(6), 0.7, U(7), U(6), mat_flat('invpanelm', '#4a5c66'))
    box('invertervent', 0.46, -0.34, U(16.4), U(6), U(4), U(1.8), metal_mat())
    for k in range(5):
        box('spost%d' % k, -0.62 + k * 0.31, 0.62, U(4), U(1.2), U(1.2), U(8), dark_trim())
    for k in range(4):
        box('srail%d' % k, -0.465 + k * 0.31, 0.62, U(10), U(31), U(0.5), U(0.5), dark_trim())
    lamp_post('slamp', -0.54, -0.56, U(4), h=U(24), arm_dir=1)

def build_nuclear():
    shadow_disc(0.8)
    box('base', -0.15, 0.1, 0, 1.0, 0.8, U(8), mat_flat('basem', '#b7b6b0', rough=0.9))
    box('baseroof', -0.15, 0.1, U(8), 1.04, 0.84, U(1.4), mat_flat('baseroofm', '#8f8e88', rough=0.85))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=U(10), location=(-0.15, 0.1, U(8)))
    ob = bpy.context.active_object
    ob.scale = (1.0, 1.0, 0.62)
    bpy.ops.object.transform_apply(scale=True)
    ob.name = 'dome'
    ob.data.materials.append(mat_flat('domem', '#e8e5dc', rough=0.35, spec=0.5))
    # dome base ring + containment ribs + lit inspection window
    cyl('domering', -0.15, 0.1, U(8), U(10.4), U(2.2), mat_flat('domeringm', '#a9a69d', rough=0.8), verts=24)
    cyl('domering2', -0.15, 0.1, U(10), U(9.7), U(1.0), metal_mat(), verts=24)
    for k in range(4):
        ang = k * math.pi / 2 + math.pi / 4
        strut('domerib%d' % k, (-0.15 + math.cos(ang) * 0.06, 0.1 + math.sin(ang) * 0.06, U(12)),
              (-0.15 + math.cos(ang) * 0.05, 0.1 + math.sin(ang) * 0.05, U(21)), U(0.6), metal_mat(), verts=6)
    box('domewin', -0.15, 0.1, U(10), U(0.7), U(6), U(2.8), mat_emit('domewinm', '#7fd0ff', 0.8))
    # annex block with windows and a door
    box('nann', -0.40, 0.28, U(8), U(22), U(16), U(9), mat_flat('nannm', '#c9c7be', rough=0.9))
    box('nannroof', -0.40, 0.28, U(17), U(24), U(18), U(1.4), dark_trim())
    win_grid((-0.40, 0.36), (0, 1, 0), 0.34, U(10.2), 1, 2, U(3.2), U(4), mat_glass('nwin', '#bfe4ff'))
    box('nanndoor', -0.08, 0.28, U(8), 0.7, U(6), U(7), mat_flat('nanndoorm', '#46505a'))
    # cooling tower bands + inner rim
    cyl('ctower', 0.45, -0.1, 0, U(8), U(30), mat_flat('ctowerm', '#c4c1b6', rough=0.8), verts=20, r2=U(4.4))
    for k, zz in enumerate((U(7), U(16), U(25))):
        cyl('cbnd%d' % k, 0.45, -0.1, zz, U(8.25 - k * 1.35), U(1.3), sill_mat(), verts=20)
    cyl('ctop', 0.45, -0.1, U(30), U(4.6), U(2), mat_flat('ctopm', '#9d3528'), verts=20)
    cyl('ctopinner', 0.45, -0.1, U(31.2), U(3.6), U(0.5), dark_trim(), verts=20)
    # auxiliary stack + steam vent + transformer + fence + warning sign
    cyl('smstack', -0.5, 0.42, 0, U(2.4), U(16), mat_flat('smstackm', '#8c8981'), verts=10)
    cyl('smstackband', -0.5, 0.42, U(13), U(2.7), U(1.6), mat_flat('smstackbm', '#9d3528'), verts=10)
    cyl('ventpi', 0.10, 0.10, U(8), U(1.0), U(10), mat_flat('ventpim', '#9a9c9f'), verts=8)
    box('ntrans', 0.10, 0.42, U(8), U(12), U(8), U(9), metal_mat())
    box('ntranst', 0.10, 0.42, U(17), U(13), U(9), U(1.4), dark_trim())
    for k in range(5):
        box('nfence%d' % k, -0.6 + k * 0.3, -0.52, 0, U(1.4), U(1.4), U(9), dark_trim())
    for k in range(4):
        box('nrail%d' % k, -0.45 + k * 0.3, -0.52, U(5.5), U(30), U(0.6), U(0.6), dark_trim())
    box('nsign', 0.44, 0.50, U(12), U(11), U(1.0), U(8), mat_flat('nsignm', '#f2c14e', rough=0.6))
    lamp_post('nlamp', -0.56, -0.42, 0, h=U(30), arm_dir=1)

def build_pump():
    shadow_disc(0.36)
    diamond('pad', 0, 0, 0, 0.9, 0.9, mat_flat('padm', '#8f8a7c'), h=U(4))
    box('house', 0, 0, U(4), 0.5, 0.4, U(11), mat_flat('housem', '#9a6a4f', rough=0.9))
    box('prooof', 0, 0, U(15), 0.56, 0.46, U(2), mat_flat('prooofm', '#5c4a3f'))
    box('proooftrim', 0, 0, U(16.6), 0.58, 0.48, U(0.8), dark_trim())
    box('proofvent', 0.06, 0.06, U(17.4), U(5.2), U(4.4), U(2.2), metal_mat())
    win_grid((0.25, 0), (1, 0, 0), 0.4, U(8.2), 1, 2, U(3.4), U(4), mat_glass('pumpwin', '#bfe4ff'))
    box('pumpdoor', 0.252, 0.0, U(4), 0.6, U(7), U(7.4), mat_flat('pumpdoorm', '#3e5060'))
    box('pumpdoorfr', 0.255, 0.0, U(3.6), 0.5, U(8.4), U(8.2), sill_mat())
    # pressure vessel, intake pipe and valve wheel
    cyl('pvessel', -0.26, 0.22, U(4), U(6.4), U(10), mat_flat('pvesselm', '#7a9ab8', rough=0.5), verts=14)
    ball('pvesst', -0.26, 0.22, U(14.8), U(3.2), mat_flat('pvesselt', '#8aa9c6', rough=0.5), 1.0, 1.0, 0.6)
    strut('pipe1', (0.28, 0.2, U(4)), (0.28, 0.2, U(16)), U(2.6), mat_flat('pipem', '#2b7de0', rough=0.4, spec=0.4))
    strut('pipe2', (0.28, 0.2, U(16)), (0.28, -0.1, U(16)), U(2.6), mat_flat('pipem2', '#2b7de0', rough=0.4, spec=0.4))
    strut('intake', (0.28, 0.2, U(5)), (0.42, 0.34, U(1)), U(2.2), mat_flat('pipem3', '#2b7de0', rough=0.4, spec=0.4))
    for k in range(3):
        cyl('pipefl%d' % k, 0.28, 0.2, U(6 + k * 3.5), U(3.0), U(0.9), metal_mat(), verts=14)
    cyl('valve', 0.42, 0.34, U(3.0), U(3.2), U(0.8), mat_flat('valvem', '#c94032', rough=0.5), verts=12)
    box('valvebar', 0.42, 0.34, U(3.8), U(7.2), U(0.9), U(0.7), dark_trim())
    # outflow basin with a little foam
    diamond('basin', 0.22, -0.26, U(4.05), 0.42, 0.34, mat_flat('basinm', '#3a7fd4', rough=0.18, spec=0.5))
    ball('basinfoam', 0.22, -0.26, U(4.4), U(3.2), mat_flat('basinfoamm', '#bfe0ff', rough=0.4), 1.6, 0.7, 0.15)
    # small fence + warning sign + lamp
    for k in range(3):
        box('pfence%d' % k, -0.38 + k * 0.19, -0.42, U(4), U(1.2), U(1.2), U(8), dark_trim())
    box('prail', -0.19, -0.42, U(9), U(40), U(0.5), U(0.5), dark_trim())
    box('psign', -0.34, 0.42, U(11), U(0.8), U(8), U(6), mat_flat('psignm', '#f2c14e', rough=0.6))
    lamp_post('pumplamp', 0.36, -0.42, U(4), h=U(20), arm_dir=1)

def build_water_tower():
    shadow_disc(0.4)
    for i, ang in enumerate((0.4, 1.9, 3.5, 5.0)):
        bx, by = math.cos(ang) * 0.15, math.sin(ang) * 0.15
        strut('leg%d' % i, (bx, by, 0), (bx * 0.35, by * 0.35, U(22)), U(1.4), mat_flat('legm', '#7a6b58'))
        cyl('legpad%d' % i, bx, by, 0, U(2.6), U(1.2), step_mat(), verts=8)
    # cross-bracing between the legs
    for k, zz in enumerate((U(6), U(13))):
        for i in range(4):
            a0 = (0.4, 1.9, 3.5, 5.0)[i]
            a1 = (0.4, 1.9, 3.5, 5.0)[(i + 1) % 4]
            x0, y0 = math.cos(a0) * 0.15 * (1 - zz / U(30)), math.sin(a0) * 0.15 * (1 - zz / U(30))
            x1, y1 = math.cos(a1) * 0.15 * (1 - zz / U(30)), math.sin(a1) * 0.15 * (1 - zz / U(30))
            strut('xbr%d_%d' % (k, i), (x0, y0, zz), (x1, y1, zz + U(6)), U(0.55), mat_flat('xbrm', '#8a7a66'), verts=6)
    # catwalk ring at the tank base
    for k in range(4):
        a = k * math.pi / 2
        box('walk%d' % k, math.cos(a) * U(11), math.sin(a) * U(11), U(21.2), U(22), U(4.2), U(0.9), dark_trim(),
            rot=a)
    cyl('tank', 0, 0, U(22), U(10), U(13), mat_flat('tankm', '#e6e0d0', rough=0.7), verts=16)
    cyl('tankband', 0, 0, U(28), U(10.3), U(3), mat_flat('tankbandm', '#d0662c'), verts=16)
    cyl('tankband2', 0, 0, U(23.5), U(10.2), U(1.4), metal_mat(), verts=16)
    cone('tankcap', 0, 0, U(35), U(10), U(5), mat_flat('capm', '#c4c1b6'), verts=16)
    ball('finial', 0, 0, U(41), U(1.8), gold_mat())
    cyl('roofvent', 0, 0.0, U(39.4), U(2.2), U(1.8), dark_trim(), verts=10)
    # ladder up one leg, outlet pipe, sign and base pump shed
    box('ladder', -U(11), 0, 0, U(0.9), U(4.2), U(34), dark_trim())
    for k in range(11):
        box('rung%d' % k, -U(10.4), 0, U(2 + k * 3.0), U(0.4), U(3.4), U(0.5), metal_mat())
    strut('outlet', (0.15, 0.15, U(2)), (0.34, 0.30, U(2)), U(2.2), mat_flat('outletm', '#2b7de0', rough=0.4, spec=0.4), verts=10)
    strut('outlet2', (0.34, 0.30, U(2)), (0.34, 0.30, 0), U(2.2), mat_flat('outletm2', '#2b7de0', rough=0.4, spec=0.4), verts=10)
    box('towsign', 0.30, 0.32, U(4), U(1.0), U(8), U(6), mat_flat('towsignm', '#f2c14e', rough=0.6))
    lamp_post('twlamp', 0.38, -0.30, 0, h=U(22), arm_dir=1)

def build_police():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.15, 0.95, U(27)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#6f8cc9'))
    belt_courses('pol', w, d, z0, H, count=1, mat=sill_mat())
    corner_pilasters('pol', w, d, z0, H, mat=detail_mat('polpil', '#d7d2c2', rough=0.8))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(6), 2, 4, U(4.4), U(7.4), mat_glass('pwin', '#d9ecff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(6), 2, 4, U(4.4), U(7.4), mat_glass('pwin', '#d9ecff'))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(2), mat_flat('proof', '#2f467c'))
    roof_parapet('polpar', w + U(1), d + U(1), z0 + H + U(2), h=U(2.2))
    # roof sign plates toward the front with frame and beacon
    box('badge', 0, 0.14, z0 + H + U(2.2), U(12), U(8), U(0.8), mat_flat('badgem', '#f2c14e', rough=0.5))
    box('psign', 0, 0.14, z0 + H + U(3.2), U(8), U(5.5), U(0.6), mat_flat('psignm', '#1e3e7d'))
    box('psignpost', 0, 0.14, z0 + H + U(2.2), U(1.4), U(1.4), U(6), dark_trim())
    roof_clutter('polrc', w * 0.66, d * 0.55, z0 + H + U(2), antenna=False)
    # entrance: steps, frame, canopy
    box('door', w / 2, 0, z0, 0.014, U(8), U(9), mat_flat('pdoor', '#24345a'))
    door_frame('poldoor', 'x', w / 2, 0, z0, width=U(8), height=U(9), trim=sill_mat())
    door_steps('polstep', 'x', w / 2, 0, width=U(8))
    door_canopy('polcan', 'x', w / 2, 0, z0 + U(10.4), width=U(15), depth=U(6.6), mat=mat_flat('polcanm', '#2f467c'))
    for k in range(2):
        box('polgl%d' % k, w / 2 + U(0.5), -0.30 + k * 0.60, z0 + U(1.2), U(0.8), U(11), U(8), mat_glass('polglm', '#d9ecff'))
    # flagpole with base, rooftop cruiser light bar, planters and parking bays
    cyl('flagbase', 0.55, 0.45, z0 + H + U(1), U(2.4), U(2.4), gold_mat(), verts=10)
    cyl('flag', 0.55, 0.45, z0 + H + U(1), U(0.7), U(24), mat_flat('flagm', '#3a3a3a'), verts=6)
    box('flagc', 0.55, 0.45, z0 + H + U(19), U(8), 0.02, U(5.5), mat_flat('flagcm', '#2f66cf'))
    for k, (dx, col) in enumerate(((-0.16, '#e04030'), (0.16, '#2f6fe0'))):
        box('polbar%d' % k, dx, -0.32, z0 + H + U(4.4), U(6), U(3.6), U(2.2), mat_emit('polbarm%d' % k, col, 1.4))
        box('polbarp%d' % k, dx, -0.32, z0 + H + U(2.4), U(1.4), U(1.4), U(2.0), dark_trim())
    for k in range(2):
        planter('polpl%d' % k, w / 2 + U(5.6), -0.36 + k * 0.72, 0, '#356f3c', '#63a45c', scale=0.95)
        box('polbay%d' % k, w / 2 + U(8.8), -0.24 + k * 0.48, 0, U(10), U(1.2), U(0.4), mat_flat('polbaym', '#e8e4d6', rough=0.9))
    lamp_post('pollamp1', w / 2 + U(6.4), 0.46, 0, h=U(28), arm_dir=-1)
    lamp_post('pollamp2', -w / 2 - U(2.6), -0.36, 0, h=U(28), arm_dir=1)

def build_fire():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.2, 0.95, U(23)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#c65b4d'))
    belt_courses('firebelt', w, d, z0, H, count=1, mat=sill_mat())
    corner_pilasters('fire', w, d, z0, H, mat=detail_mat('firepil', '#e2c9bb', rough=0.85))
    # garage bays on the RIGHT wall (world +Y face) with frames and slats
    for i, u in enumerate((-0.3, 0.3)):
        box('bay%d' % i, u, d / 2 + 0.004, z0, U(10.5), 0.012, U(13), mat_flat('baym', '#2b211a'))
        box('bayfrL%d' % i, u - 0.115, d / 2 + 0.008, z0, U(1.4), 0.014, U(14), detail_mat('bayfm', '#d8c7a8', rough=0.8))
        box('bayfrR%d' % i, u + 0.115, d / 2 + 0.008, z0, U(1.4), 0.014, U(14), detail_mat('bayfm2', '#d8c7a8', rough=0.8))
        box('bayfrT%d' % i, u, d / 2 + 0.008, z0 + U(13), U(24), 0.014, U(1.6), detail_mat('bayfm3', '#d8c7a8', rough=0.8))
        for k in range(5):
            box('bayslat%d_%d' % (i, k), u, d / 2 + 0.012, z0 + U(1.4 + k * 2.4), U(20.5), 0.012, U(0.7), dark_trim())
        # apron and tyre marks in front of each bay
        box('apron%d' % i, u, d / 2 + U(5.4), 0, U(22), U(8), U(0.7), detail_mat('apronm', '#7e7b72', rough=0.95))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(2), mat_flat('froof', '#70291f'))
    roof_parapet('firepar', w + U(1), d + U(1), z0 + H + U(2), h=U(2.2))
    box('tower', -0.42, 0.32, z0, U(9), U(9), U(30), mat_flat('towerm', '#b65043'))
    box('towercap', -0.42, 0.32, z0 + U(30), U(10), U(10), U(2.4), mat_flat('towercapm', '#5a3d31'))
    box('toladder', -0.42 - U(4.8), 0.32, z0, U(0.8), U(3.6), U(30), dark_trim())
    for k in range(9):
        box('toladdr%d' % k, -0.42 - U(4.8), 0.32, z0 + U(2 + k * 3.0), U(0.4), U(3.0), U(0.5), metal_mat())
    ball('firebell', -0.42 + U(4.8), 0.32, z0 + U(26), U(2.0), gold_mat(), 0.9, 0.9, 1.1)
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(5.5), 1, 3, U(4.4), U(6), mat_glass('fwin', '#ffe9bd'))
    # entrance on the left wall with canopy + steps
    box('fdoor', w / 2, -0.26, z0, 0.014, U(6), U(8), mat_flat('fdoorm', '#3a2620'))
    door_frame('fdoorfr', 'x', w / 2, -0.26, z0, width=U(6), height=U(8))
    door_steps('fstep', 'x', w / 2, -0.26, width=U(6))
    door_canopy('fcan', 'x', w / 2, -0.26, z0 + U(9.4), width=U(10), depth=U(5.0), mat=mat_flat('fcanm', '#70291f'))
    box('fsign', 0.15, d / 2 + U(0.5), z0 + H + U(1), U(15), U(0.8), U(5.5), mat_flat('fsignm', '#f2c14e', rough=0.6))
    box('fsignback', 0.15, d / 2 + U(0.4), z0 + H + U(0.4), U(17), U(1.0), U(6.6), dark_trim())
    roof_clutter('frc', w * 0.55, d * 0.45, z0 + H + U(2), antenna=False)
    # hydrant, lamp, flag, planters
    cyl('hydrant', -w / 2 - U(3.2), 0.30, 0, U(2.4), U(8), mat_flat('hydrantm', '#c0392b', rough=0.6), verts=10)
    ball('hydrantcap', -w / 2 - U(3.2), 0.30, U(9.2), U(2.0), mat_flat('hydrantcapm', '#e6c14e', rough=0.5))
    box('hydrantarm', -w / 2 - U(3.2), 0.30, U(5.0), U(7.5), U(1.6), U(1.6), mat_flat('hydrantarmm', '#c0392b', rough=0.6))
    lamp_post('firelamp', -w / 2 - U(1.8), -0.36, 0, h=U(28), arm_dir=1)
    planter('firepl', w / 2 + U(5.4), 0.38, 0, '#356f3c', '#63a45c', scale=0.9)
    cyl('fireflagpole', -w / 2 - U(2.4), -0.42, 0, U(0.7), U(30), dark_trim(), verts=6)
    box('fireflag', -w / 2 - U(1.0), -0.42, U(24), U(6.5), 0.02, U(4.5), mat_flat('fireflagm', '#c0392b', rough=0.8))

def build_school():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.18, 0.95, U(21)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#d9bb7e'))
    belt_courses('sch', w, d, z0, H, count=1, mat=sill_mat())
    corner_pilasters('sch', w, d, z0, H, mat=detail_mat('schpil', '#f0e2c4', rough=0.85))
    cone('roof', 0, 0, z0 + H, w * 0.74, U(9), mat_flat('sroof', '#a54c35', rough=0.8), verts=4, r2=U(0.5))
    bpy.data.objects['roof'].rotation_euler = (0, 0, math.radians(45))
    box('eaves', 0, 0, z0 + H - U(0.4), w + U(2.2), d + U(2.2), U(1.4), detail_mat('scheave', '#6b4f30', rough=0.85))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.5), 2, 4, U(4), U(6.6), mat_glass('swin', '#d6eeff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4.5), 2, 4, U(4), U(6.6), mat_glass('swin', '#d6eeff'))
    box('door', w / 2, 0, z0, 0.014, U(7), U(8), mat_flat('sdoor', '#4c3320'))
    door_frame('schdoorfr', 'x', w / 2, 0, z0, width=U(7), height=U(8), trim=sill_mat())
    # entrance portico: two columns, pediment and a flight of steps
    for s in (-1, 1):
        cyl('col%d' % s, w / 2 + U(5.2), s * 0.14, U(3), U(1.8), U(11), sill_mat(), verts=12)
        cyl('colbase%d' % s, w / 2 + U(5.2), s * 0.14, U(3), U(2.6), U(1.2), step_mat(), verts=12)
        cyl('colcap%d' % s, w / 2 + U(5.2), s * 0.14, U(14), U(2.5), U(1.2), sill_mat(), verts=12)
    box('portico_top', w / 2 + U(3.6), 0, U(15.2), U(7.4), U(14), U(1.8), sill_mat())
    tri = cone('portico_ped', w / 2 + U(3.6), 0, U(17), U(5.4), U(3.2), mat_flat('porticopedm', '#a54c35', rough=0.8), verts=4, r2=U(0.2))
    tri.rotation_euler = (0, 0, math.radians(45))
    door_steps('schstep', 'x', w / 2, 0, width=U(10))
    # cupola with a real bell + weather vane
    box('cupola', 0, 0, z0 + H + U(9), U(5.5), U(5.5), U(7), mat_flat('cupolam', '#efe7d2'))
    box('cupolalouvres', 0, 0.2, z0 + H + U(10.2), U(4), U(0.3), U(4.2), dark_trim())
    cone('cupolarf', 0, 0, z0 + H + U(16), U(4.2), U(5), mat_flat('cupolarfm', '#8e3327'), verts=4)
    bpy.data.objects['cupolarf'].rotation_euler = (0, 0, math.radians(45))
    ball('schoolbell', -0.02, 0.02, z0 + H + U(12.2), U(1.8), gold_mat(), 1.0, 1.0, 1.1)
    cyl('vanepost', 0, 0, z0 + H + U(21), U(0.4), U(8), dark_trim(), verts=6)
    box('vane', 0.05, 0, z0 + H + U(26), U(7), 0.02, U(2.6), gold_mat())
    cyl('flag', 0.45, 0.35, z0 + H + U(2), U(0.7), U(26), mat_flat('flagm', '#3a3a3a'), verts=6)
    box('flagc', 0.45, 0.35, z0 + H + U(22), U(7.5), 0.02, U(5), mat_flat('flagcm', '#c0392b'))
    # school sign, bike rack, planters, benches and lamps
    box('schsignpost1', w / 2 + U(9.4), -0.24, 0, U(1.2), U(1.2), U(20), dark_trim())
    box('schsignpost2', w / 2 + U(9.4), 0.24, 0, U(1.2), U(1.2), U(20), dark_trim())
    box('schsign', w / 2 + U(9.4), 0, U(14), U(1.0), U(34), U(8), mat_flat('schsignm', '#f2c14e', rough=0.6))
    for k in range(3):
        strut('bikerack%d' % k, (w / 2 + U(4.2), -0.34 + k * 0.12, 0), (w / 2 + U(4.2), -0.34 + k * 0.12, U(10)), U(0.5), metal_mat(), verts=6)
        box('bikerackt%d' % k, w / 2 + U(4.2), -0.34 + k * 0.12, U(10), U(5), U(0.5), U(0.5), metal_mat())
    planter('schpl1', w / 2 + U(6.6), 0.42, 0, '#356f3c', '#63a45c', scale=0.95)
    planter('schpl2', w / 2 + U(6.6), -0.42, 0, '#356f3c', '#63a45c', scale=0.95)
    bench('schbench', w / 2 + U(8.4), 0.44, 0, length=U(10))
    lamp_post('schlamp1', w / 2 + U(5.4), -0.52, 0, h=U(28), arm_dir=-1)
    lamp_post('schlamp2', -w / 2 - U(2.6), 0.30, 0, h=U(28), arm_dir=1)
    roof_clutter('schrc', w * 0.42, d * 0.34, z0 + H + U(3), antenna=False)
    small_tree('schtree', -w / 2 - U(3), -0.34, 0, r=U(8), c1='#2c6333', c2='#5b9d48')

def build_hospital():
    shadow_disc(0.75)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.15, 0.95, U(34)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#eeebe1'))
    belt_courses('hosp', w, d, z0, H, count=2, mat=sill_mat())
    corner_pilasters('hosp', w, d, z0, H, mat=detail_mat('hosppil', '#d6d2c6', rough=0.85))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(6.2), 4, 4, U(4.4), U(6.8), mat_glass('hwin', '#9fd9ff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(6.2), 4, 4, U(4.4), U(6.8), mat_glass('hwin', '#9fd9ff'))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(1.8), mat_flat('hroof', '#8d8b82'))
    roof_parapet('hosppar', w + U(1), d + U(1), z0 + H + U(1.8), h=U(2.0))
    # helicopter pad with H and rim markings
    cyl('helipad', 0, 0, z0 + H + U(3.6), U(26), U(0.9), mat_flat('helipadm', '#777b76', rough=0.9), verts=28)
    cyl('helipadring', 0, 0, z0 + H + U(4.5), U(26.4), U(0.2), mat_flat('helipadrim', '#e8e4d6', rough=0.9), verts=28)
    cyl('helipadin', 0, 0, z0 + H + U(4.65), U(22), U(0.2), mat_flat('helipadinm', '#6f736e', rough=0.9), verts=28)
    box('helipadH1', -0.12, 0, z0 + H + U(4.85), U(3.2), U(14), U(0.3), mat_flat('helipadHm', '#f2efe4', rough=0.9))
    box('helipadH2', 0.12, 0, z0 + H + U(4.85), U(3.2), U(14), U(0.3), mat_flat('helipadHm', '#f2efe4', rough=0.9))
    box('helipadH3', 0, 0, z0 + H + U(4.85), U(9), U(3.2), U(0.3), mat_flat('helipadHm', '#f2efe4', rough=0.9))
    # roof clutter
    # red cross sign on the right wall above the roofline
    box('csign', -0.12, d / 2, z0 + H + U(6.5), U(18), U(0.8), U(13), mat_flat('csignm', '#f6f2e8', rough=0.5))
    box('csignframe', -0.12, d / 2 - U(0.3), z0 + H + U(5.8), U(19.6), U(0.8), U(14.4), dark_trim())
    box('cross1', -0.12, d / 2 + U(0.9), z0 + H + U(8), U(5.5), U(0.8), U(9), mat_flat('crossm', '#c0392b', rough=0.4))
    box('cross2', -0.12, d / 2 + U(0.9), z0 + H + U(10), U(10), U(0.8), U(4), mat_flat('crossm', '#c0392b', rough=0.4))
    # covered ambulance entrance with columns and steps
    box('canopy', 0.2, d / 2 + U(2), z0 + U(6), U(11), U(5), U(1.4), mat_flat('canopym', '#d8d6cd'))
    box('canopystripe', 0.2, d / 2 + U(4.4), z0 + U(5.2), U(12), U(0.9), U(1.4), mat_flat('canopystripem', '#c0392b', rough=0.6))
    for s in (-1, 1):
        cyl('hcol%d' % s, 0.2 + s * 0.22, d / 2 + U(3.8), 0, U(1.4), U(10), sill_mat(), verts=10)
    box('entrance', 0.2, d / 2, z0, U(8), 0.014, U(8), mat_flat('entm', '#4c5157'))
    door_steps('hstep', 'y', d / 2, 0.2, width=U(8))
    door_frame('hdoor', 'y', d / 2 + 0.0, 0.2, z0, width=U(8), height=U(8), trim=sill_mat())
    # ambulance bay stripes + emergency sign + entrance on the left wall
    for k in range(3):
        box('ambstripe%d' % k, 0.20, d / 2 + U(8 + k * 2.4), 0, U(24), U(1.4), U(0.4), mat_flat('ambstripem', '#e8e4d6', rough=0.9))
    box('emsign', w / 2 + U(1.2), 0.26, z0 + U(8), U(0.9), U(18), U(5), mat_flat('emsignm', '#c0392b', rough=0.6))
    box('emsigntext', w / 2 + U(1.5), 0.26, z0 + U(9.2), U(0.6), U(10), U(1.6), mat_flat('emsigntm', '#f6f2e8', rough=0.6))
    planter('hosppl1', w / 2 + U(5.6), -0.40, 0, '#356f3c', '#63a45c', scale=0.95)
    planter('hosppl2', w / 2 + U(5.6), 0.40, 0, '#356f3c', '#63a45c', scale=0.95)
    lamp_post('hosplamp1', w / 2 + U(6.6), 0.0, 0, h=U(30), arm_dir=-1)
    lamp_post('hosplamp2', -w / 2 - U(2.6), -0.30, 0, h=U(30), arm_dir=1)
    small_tree('hosptree', -w / 2 - U(3.2), 0.42, 0, r=U(7.5), c1='#2c6333', c2='#5b9d48')

def build_park():
    diamond('lawn', 0, 0, 0, 0.96, 0.96, mat_flat('lawnm', '#74a552'), h=U(6))
    diamond('lawn2', 0.06, -0.04, U(6.02), 0.55, 0.55, mat_flat('lawn2m', '#6b9c4b'))
    _mesh('path', [(-0.04, 0.0, U(6.01)), (0.3, 0.32, U(6.01)), (0.2, 0.4, U(6.01)), (-0.12, 0.06, U(6.01))],
          [(0, 1, 2, 3)], mat_flat('pathm', '#d6c79d', rough=1.0))
    # stepping stones
    for k, (dx, dy) in enumerate(((0.10, 0.10), (0.18, 0.19), (0.25, 0.27), (-0.10, 0.02))):
        cyl('pslab%d' % k, dx, dy, U(6.02), U(2.6), U(0.4), detail_mat('slabm', '#cdbf9f', rough=0.95), verts=10)
    ball('pond', -0.3, 0.15, U(6.02), U(10), mat_flat('pondm', '#2f70c9', rough=0.15, spec=0.6), 1.0, 0.55, 0.06)
    # pond rim stones
    for k in range(6):
        ang = k / 6.0 * 2 * math.pi
        ball('rim%d' % k, -0.3 + math.cos(ang) * 0.135, 0.15 + math.sin(ang) * 0.075, U(6.8), U(1.4),
             detail_mat('rimm', '#9a9588', rough=0.95), 1.1, 0.9, 0.7)
    for i, (dx, dy, r, c1, c2) in enumerate(((-0.15, -0.15, U(10), '#1d4a2c', '#347a3e'),
                                              (0.25, -0.05, U(11), '#1d4a2c', '#275f35'),
                                              (0.08, 0.22, U(9), '#1d4a2c', '#347a3e'))):
        cyl('ptr%d' % i, dx, dy, U(6), U(1.6), U(9), mat_flat('ptrm', '#4e311b'), verts=8)
        ball('pcan%d' % i, dx, dy, U(19), r, mat_flat('pcanm%d' % i, c1), 1.0, 1.0, 0.9)
        ball('pcan2_%d' % i, dx - U(1.5), dy, U(21), r * 0.7, mat_flat('pcan2m%d' % i, c2))
    # extra trees, shrubs and a pergola corner
    small_tree('ptree1', -0.30, -0.24, U(6), r=U(8), c1='#25552c', c2='#4a8f4a')
    small_tree('ptree2', 0.34, 0.26, U(6), r=U(6.5), c1='#3a5a22', c2='#8a9a3e')
    for k, (dx, dy) in enumerate(((-0.36, -0.02), (0.16, -0.30), (0.02, 0.02), (-0.10, 0.32))):
        ball('pshrub%d' % k, dx, dy, U(9), U(4.2), detail_mat('pshrubm', '#2f6f3a', rough=0.92), 1.2, 1.0, 0.8)
    for k, (dx, dy) in enumerate(((0.30, -0.30), (-0.06, -0.34), (-0.34, -0.20), (0.30, 0.12))):
        ball('pfence%d' % k, dx, dy, U(6), U(1.0), dark_trim(), 1.0, 1.0, 9.0)
    for k in range(4):
        x0 = -0.20 + k * 0.08
        box('pergpost%d' % k, x0, -0.28, U(6), U(1.4), U(1.4), U(18), detail_mat('pergm', '#e6dfcd', rough=0.85))
    for k in range(3):
        box('pergslat%d' % k, -0.08, -0.28, U(24), U(36), U(1.4), U(1.0), detail_mat('pergslatm', '#8a5a34', rough=0.85))
    for k in range(2):
        box('pergbeam%d' % k, -0.20 + k * 0.24, -0.34, U(23), U(1.4), U(17), U(1.4), detail_mat('pergbeamm', '#8a5a34', rough=0.85))
    # flowers, bench, lamp and sign
    for i, (dx, dy, c) in enumerate(((-0.20, 0.05, '#f2c14e'), (0.1, -0.25, '#e77b9a'), (0.3, 0.15, '#f2c14e'),
                                      (-0.34, 0.34, '#e77b9a'), (0.22, 0.06, '#fff2d8'), (0.36, -0.14, '#f2c14e'),
                                      (-0.06, 0.30, '#e77b9a'), (0.14, 0.34, '#fff2d8'))):
        ball('flw%d' % i, dx, dy, U(6.6), U(1.2), mat_flat('flwm%d' % i, c, rough=0.6))
    bench('pbench', 0.08, 0.26, U(6), length=U(12), rot=0.0)
    lamp_post('plamp', 0.34, 0.02, U(6), h=U(24), arm_dir=-1)
    box('psignpost', 0.40, -0.28, U(6), U(1.0), U(1.0), U(16), dark_trim())
    box('psign', 0.40, -0.28, U(20), U(7.5), U(1.0), U(5), mat_flat('psignm', '#f2c14e', rough=0.6))

def build_stadium():
    shadow_disc(1.15)
    diamond('plinth', 0, 0, 0, 2.55, 2.55, mat_flat('plinth_m', '#a5a294'), h=U(4))
    H = U(14)
    diamond('bowlout', 0, 0, U(4), 2.3, 2.3, mat_flat('bowlm', '#b8b4a5', rough=0.9), h=H)
    # buttresses along the four outer walls
    for side in range(4):
        for t in (-0.72, 0.0, 0.72):
            if side == 0: x, y, rot = 1.18, t, 0
            elif side == 1: x, y, rot = -1.18, t, 0
            elif side == 2: x, y, rot = t, 1.18, 0
            else: x, y, rot = t, -1.18, 0
            box('butt%d_%d' % (side, int((t + 1) * 10)), x, y, U(4), U(6) if side < 2 else U(6), U(6) if side < 2 else U(6), H,
                mat_flat('buttm', '#999688', rough=0.9))
    box('bowlbelt', 0, 0, U(4) + U(10), 2.36, 2.36, U(1.6), sill_mat())
    diamond('tier1', 0, 0, U(4) + H, 1.9, 1.9, mat_flat('tier1m', '#999688', rough=0.95), h=U(5))
    diamond('tier2', 0, 0, U(4) + H + U(5), 1.58, 1.58, mat_flat('tier2m', '#7e7b6f', rough=0.95), h=U(4))
    # seating colour bands on the terraces
    for k in range(4):
        s = 1.86 - k * 0.34
        box('seatband%d' % k, 0.0, -s * 0.72, U(4) + H + U(0.4), s * 1.3, U(2.2), U(0.7),
            mat_flat('seatbandm%d' % k, ['#b84a3c', '#d9b24c', '#3f6fc4', '#4e9a55'][k], rough=0.8))
    diamond('pitch', 0, 0, U(4) + H + U(9), 1.3, 1.3, mat_flat('pitchm', '#5d9a4b', rough=0.9))
    for i in range(-2, 3):
        diamond('mow%d' % i, i * 0.3, 0, U(4) + H + U(9.005), 0.13, 1.3, mat_flat('mowm%d' % i, '#74b358', rough=0.9))
    # centre circle + goals
    cyl('centrecircle', 0, 0, U(4) + H + U(9.02), U(11), U(0.3), mat_flat('ccm', '#8fc06f', rough=0.9), verts=24)
    cyl('centredot', 0, 0, U(4) + H + U(9.05), U(2.2), U(0.25), mat_flat('cdotm', '#f2efe4', rough=0.9), verts=14)
    for s in (-1, 1):
        for t in (-1, 1):
            cyl('goalpost%d%d' % (s, t), s * 0.46, t * 0.13, U(4) + H + U(9.05), U(0.7), U(7),
                mat_flat('goalm', '#f2efe4', rough=0.6), verts=6)
        box('goalbar%d' % s, s * 0.46, 0, U(4) + H + U(15.6), U(1.0), U(13), U(0.9), mat_flat('goalbarm', '#f2efe4', rough=0.6))
    # entrance arch on the left face
    for s in (-1, 1):
        box('gatepost%d' % s, 1.22, s * 0.42, U(4), U(5), U(6), U(26), mat_flat('gatepostm', '#8d8a7d', rough=0.9))
    box('gatebeam', 1.22, 0, U(4) + U(26), U(6), U(58), U(4), mat_flat('gatebeamm', '#777569', rough=0.9))
    box('gatesign', 1.24, 0, U(4) + U(27.4), U(0.8), U(36), U(7), mat_emit('gatesignm', '#f2c14e', 0.7))
    # scoreboard on the far side
    box('sbpost1', -0.40, -1.02, U(4), U(3), U(3), U(40), dark_trim())
    box('sbpost2', 0.40, -1.02, U(4), U(3), U(3), U(40), dark_trim())
    box('sbboard', 0, -1.02, U(4) + U(36), U(95), U(5), U(26), dark_trim())
    box('sbfront', 0, -1.02 + U(2.8), U(4) + U(38), U(86), U(0.6), U(19), mat_emit('sbfrontm', '#ffe9a8', 0.8))
    # corner floodlights, flags and banners
    for i, ang in enumerate((0.8, 2.35, 3.9, 5.5)):
        x, y = math.cos(ang) * 1.02, math.sin(ang) * 1.02
        cyl('flt%d' % i, x, y, U(4), U(1.3), U(42), mat_flat('fltm', '#6f6c62'), verts=8)
        box('flamp%d' % i, x, y, U(46), U(7.5), U(2.2), U(4.5), mat_emit('flampm', '#fff6dd', 1.6))
        box('flampback%d' % i, x, y - U(1.4), U(45.4), U(8.2), U(0.8), U(5.4), dark_trim())
    for i, ang in enumerate((1.6, 4.7)):
        x, y = math.cos(ang) * 1.26, math.sin(ang) * 1.26
        cyl('stflag%d' % i, x, y, U(4), U(0.8), U(38), dark_trim(), verts=6)
        box('stflagc%d' % i, x + U(6), y, U(4) + U(30), U(12), 0.02, U(7), mat_flat('stflagcm%d' % i, ['#c94032', '#2f66cf'][i], rough=0.8))
    lamp_post('stlamp1', 1.30, 0.84, U(4), h=U(34), arm_dir=-1)
    lamp_post('stlamp2', -1.30, 0.84, U(4), h=U(34), arm_dir=-1)

def build_station():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a5a294'), h=U(3))
    z0 = U(3)
    box('hall', 0, 0.05, z0, 0.8, 0.6, U(12), mat_flat('hallm', '#b09a7c', rough=0.9))
    belt_courses('stnb', 0.8, 0.6, z0, U(12), count=1, mat=sill_mat())
    corner_pilasters('stn', 0.8, 0.6, z0, U(12), mat=detail_mat('stnpil', '#eadfc8', rough=0.85))
    box('roof', 0, 0.05, z0 + U(12), 0.9, 0.7, U(2.4), mat_flat('roofm', '#554635'))
    roof_parapet('stnpar', 0.9, 0.7, z0 + U(14.4), h=U(1.8))
    # platform slab, benches, lamps and a station name board
    box('platform', 0.36, 0.05, U(1.2), U(34), U(100), U(2.4), detail_mat('platm', '#b9b3a2', rough=0.95))
    box('platformedge', 0.70, 0.05, U(1.2), U(3.2), U(100), U(2.2), mat_flat('pletedgem', '#f2c14e', rough=0.8))
    # platform canopy toward the viewer (+X side), posts with braces
    box('canopy', 0.52, 0.05, z0 + U(6), 0.32, 0.92, U(1.2), mat_flat('canopym', '#3d5462'))
    box('canopyfascia', 0.66, 0.05, z0 + U(5.2), U(1.0), U(98), U(1.5), sill_mat())
    for i, yy in enumerate((-0.36, 0.05, 0.46)):
        box('cpost%d' % i, 0.52, yy, U(3), U(1.6), U(1.6), U(6), mat_flat('cpostm', '#6f6c62'))
        strut('cbrace%d' % i, (0.52, yy, z0 + U(5)), (0.52, yy + U(8), z0 + U(6)), U(0.45), dark_trim(), verts=6)
        strut('cbrace2%d' % i, (0.52, yy, z0 + U(5)), (0.52, yy - U(8), z0 + U(6)), U(0.45), dark_trim(), verts=6)
    for i, yy in enumerate((-0.28, 0.36)):
        bench('pbench%d' % i, 0.46, yy, U(3.2), length=U(10), rot=math.pi / 2)
    lamp_post('plamp1', 0.56, -0.34, U(3.2), h=U(22), arm_dir=0)
    lamp_post('plamp2', 0.56, 0.44, U(3.2), h=U(22), arm_dir=0)
    # tracks: sleepers + steel rails along the right side
    for k in range(9):
        box('sleeper%d' % k, 0.55, -0.58 + k * 0.145, U(1.4), U(24), U(3.2), U(1.2), detail_mat('sleepm', '#5b3d29', rough=0.95))
    for s in (-1, 1):
        box('srail%d' % s, 0.55 + s * U(5.2), 0.04, U(2.4), U(1.8), U(120), U(1.6), mat_glass('srailm', '#9aa1a6'))
    # hall windows, door, gauges and clock with a bracket
    win_grid((0.4, 0.05), (1, 0, 0), 0.6, z0 + U(4.4), 1, 3, U(4.4), U(3.6), mat_glass('stwin', '#ffe6a8'))
    box('stndoor', 0.4, 0.05, z0, 0.012, U(7), U(8), mat_flat('stndoorm', '#3c2b20'))
    door_frame('stndoorfr', 'x', 0.4, 0.05, z0, width=U(7), height=U(8), trim=sill_mat())
    flower_box('stnfb', (0.4, 0.05), (1, 0, 0), 0.6, z0 + U(3.2), idx=0, count=3)
    cyl('clockpole', 0, 0.05, z0 + U(14.4), U(0.7), U(10), dark_trim(), verts=6)
    cyl('clock', 0, 0.05, z0 + U(13.6), U(3.0), U(1.4), mat_flat('clockm', '#f2e8cf', rough=0.4), verts=16)
    cyl('clockrim', 0, 0.05, z0 + U(13.4), U(3.4), U(1.6), dark_trim(), verts=16)
    box('clockhand1', 0.2, 0.05, z0 + U(15.1), U(0.3), U(0.5), U(2.4), dark_trim())
    box('clockhand2', 0.0, 0.20, z0 + U(15.1), U(0.3), U(2.2), U(0.5), dark_trim())
    # station sign + luggage cart + signal
    box('stnsignpostL', 0.58, -0.34, U(3.2), U(1.4), U(1.4), U(9), dark_trim())
    box('stnsignpostR', 0.58, 0.44, U(3.2), U(1.4), U(1.4), U(9), dark_trim())
    box('stnsign', 0.58, 0.05, U(3.2) + U(8.4), U(1.2), U(76), U(8), mat_flat('stnsignm', '#f2c14e', rough=0.6))
    box('stnsigntext', 0.59, 0.05, U(3.2) + U(10.4), U(0.8), U(58), U(3.6), mat_flat('stnsigntm', '#1e3e7d', rough=0.6))
    box('cart', 0.42, -0.52, U(3.2), U(10), U(4), U(4), metal_mat())
    for s in (-1, 1):
        cyl('cartw%d' % s, 0.42, -0.52 + s * U(4.2), U(2.6), U(2.0), U(1.2), dark_trim(), verts=10)
    cyl('stsignal', 0.74, 0.62, U(1.4), U(0.8), U(22), dark_trim(), verts=6)
    ball('stsignalr', 0.74, 0.62, U(25), U(1.6), mat_emit('stsignalrm', '#e03c2c', 1.3))
    small_tree('sttree', -0.55, 0.42, 0, r=U(7), c1='#2c6333', c2='#5b9d48')

def png_read_rgba(path):
    """Minimal 8-bit RGBA/RGB PNG decoder (stdlib only). Returns (w, h, nch, bytes).

    Needed because bpy.data.images.load() of a file rendered earlier in the same
    --background session can return an empty pixel buffer on this build.
    """
    import zlib, struct
    data = open(path, 'rb').read()
    pos = 8
    width = height = bitdepth = colortype = None
    idat = b''
    while pos < len(data):
        (length,) = struct.unpack('>I', data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b'IHDR':
            width, height, bitdepth, colortype = struct.unpack('>IIBB', chunk[:10])
        elif ctype == b'IDAT':
            idat += chunk
        elif ctype == b'IEND':
            break
    if width is None or bitdepth != 8 or colortype not in (6, 2):
        raise RuntimeError('probe png not 8-bit RGBA/RGB')
    nch = 4 if colortype == 6 else 3
    raw = zlib.decompress(idat)
    stride = width * nch
    out = bytearray(height * stride)
    prev = bytearray(stride)
    ppos = 0
    for y in range(height):
        f = raw[ppos]; ppos += 1
        line = bytearray(raw[ppos:ppos + stride]); ppos += stride
        if f == 1:
            for i in range(nch, stride):
                line[i] = (line[i] + line[i - nch]) & 0xFF
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                a = line[i - nch] if i >= nch else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i - nch] if i >= nch else 0
                b = prev[i]
                c = prev[i - nch] if i >= nch else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return width, height, nch, bytes(out)

def probe_scale(scene, cam, out_dir, scale):
    """Empirical calibration from actual rendered alpha: two 4-sample probes.
    Probe 1: unit diamond -> correct ortho scale so the diamond is TILE_PX*scale px.
    Probe 2: half-unit vertical strut -> true px per world Z unit."""
    global PXZ
    cam_data = cam.data
    # probe 1: unit diamond
    diamond('probe_d', 0, 0, 0, 1.0, 1.0, mat_flat('probe_m', '#ffffff'))
    scene.cycles.samples = 4
    p1 = os.path.join(out_dir, '_probe1.png')
    scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)
    W, H, nch, buf = png_read_rgba(p1)
    xs = [i % W for i in range(W * H) if buf[i * nch + 3] > 8] if nch == 4 else []
    w_d = (max(xs) - min(xs) + 1) if xs else 0
    bpy.data.objects.remove(bpy.data.objects['probe_d'])
    if w_d > 20:
        cam_data.ortho_scale = cam_data.ortho_scale * w_d / (float(TILE_PX) * scale)
    # probe 2: half-unit vertical strut
    box('probe_z', 0, 0, 0, 0.05, 0.05, 0.5, mat_flat('probe_m2', '#ffffff'))
    bpy.context.view_layer.update()
    p2 = os.path.join(out_dir, '_probe2.png')
    scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)
    W, H, nch, buf = png_read_rgba(p2)
    ys = [i // W for i in range(W * H) if buf[i * nch + 3] > 8] if nch == 4 else []
    h_z = (max(ys) - min(ys) + 1) if ys else 0
    bpy.data.objects.remove(bpy.data.objects['probe_z'])
    PXZ = h_z * 2.0 / scale   # strut is half a unit tall; final-scale px per Z unit
    return w_d, h_z

# ------------------------------------------------------------------ table ---
def ITEMS():
    def B(fn, w=1, h=1, hu=0.55, pad=10):
        return dict(build=fn, w=w, h=h, hu=hu, pad=pad)
    items = {
        'tile-grass': B(build_tile_grass, hu=0.12, pad=6),
        'tile-water': B(build_tile_water, hu=0.12, pad=6),
        'tile-beach': B(build_tile_beach, hu=0.12, pad=6),
        'tile-cliff': B(build_tile_cliff, hu=0.42, pad=6),
        'tile-road': B(build_tile_road, hu=0.12, pad=6),
        'tile-rail': B(build_tile_rail, hu=0.12, pad=6),
        'tile-power': B(build_tile_power, hu=0.62),
        'tile-zone-r': B(lambda: build_tile_zone('R'), hu=0.25, pad=6),
        'tile-zone-c': B(lambda: build_tile_zone('C'), hu=0.25, pad=6),
        'tile-zone-i': B(lambda: build_tile_zone('I'), hu=0.25, pad=6),
    }
    for spec in TREES:
        items['tree-%s' % spec[0]] = B(lambda s=spec: build_tree(s), hu=0.68, pad=8)
    items.update({
        'building-house': B(build_house, hu=0.45),
        'building-apartment': B(build_apartment, hu=0.65),
        'building-shop': B(build_shop, hu=0.55),
        'building-office': B(build_office, hu=0.95),
        'building-factory': B(lambda: build_factory(False), hu=0.45),
        'building-factory-large': B(lambda: build_factory(True), hu=0.6),
        'building-apartment-block': B(build_apartment_block, w=2, h=2, hu=0.95),
        'building-office-block': B(build_office_block, w=2, h=2, hu=1.3),
        'building-factory-complex': B(build_factory_complex, w=2, h=2, hu=0.6),
        'building-coal-plant': B(build_coal, w=2, h=2, hu=0.68),
        'building-oil-plant': B(build_oil, w=2, h=2, hu=0.6),
        'building-wind-plant': B(build_wind, hu=0.8),
        'building-solar-plant': B(build_solar, w=2, h=2, hu=0.35),
        'building-nuclear-plant': B(build_nuclear, w=2, h=2, hu=0.65),
        'building-pump': B(build_pump, hu=0.35),
        'building-water-tower': B(build_water_tower, hu=0.65),
        'building-police': B(build_police, w=2, h=2, hu=0.7),
        'building-fire': B(build_fire, w=2, h=2, hu=0.75),
        'building-school': B(build_school, w=2, h=2, hu=0.75),
        'building-hospital': B(build_hospital, w=2, h=2, hu=0.85),
        'building-park': B(build_park, hu=0.45),
        'building-stadium': B(build_stadium, w=3, h=3, hu=0.95),
        'building-station': B(build_station, w=2, h=2, hu=0.45),
    })
    # Upgraded tiers: the same base model plus gilded trim, a rooftop lantern,
    # a summit flag, planters and lit sconces so the in-game upgrade is obvious.
    upgrades = {
        'building-house': (build_house, 0.72, 15, 17, True, 0.58, 0.58),
        'building-apartment': (build_apartment, 0.76, 34, 36, False, 0.66, 0.66),
        'building-shop': (build_shop, 0.76, 19, 21, False, 0.68, 0.68),
        'building-office': (build_office, 0.70, 48, 56, False, 0.62, 0.62),
        'building-factory': (lambda: build_factory(False), 0.80, 17, 21, False, 0.72, 0.72),
        'building-factory-large': (lambda: build_factory(True), 0.84, 25, 29, False, 0.72, 0.72),
        'building-apartment-block': (build_apartment_block, 0.86, 58, 59.4, False, 0.66, 0.66),
        'building-office-block': (build_office_block, 0.88, 61, 61.5, True, 0.62, 0.62),
        'building-factory-complex': (build_factory_complex, 0.90, 25.5, 29, True, 0.72, 0.72),
        'building-coal-plant': (build_coal, 1.05, 16, 19, True, 0.9, 0.7),
        'building-oil-plant': (build_oil, 1.0, 10, 11.6, True, 0.55, 0.5),
        'building-wind-plant': (build_wind, 1.05, 8, 4, True, 0.28, 0.28),
        'building-nuclear-plant': (build_nuclear, 1.05, 9.4, 9.4, True, 0.8, 0.8),
        'building-pump': (build_pump, 0.62, 15, 17, True, 0.5, 0.4),
        'building-water-tower': (build_water_tower, 0.55, 12, 35, True, 0.34, 0.34),
        'building-police': (build_police, 1.2, 32, 34, True, 1.15, 0.95),
        'building-fire': (build_fire, 1.25, 28, 30, True, 1.2, 0.95),
        'building-school': (build_school, 1.2, 26, 29, True, 1.18, 0.95),
        'building-hospital': (build_hospital, 1.2, 38, 38, True, 1.15, 0.95),
        'building-station': (build_station, 1.2, 17, 17.4, True, 0.8, 0.6),
    }
    for kind, (fn, span, eave, roof, slope, bw, bd) in upgrades.items():
        base = items[kind]
        def make(fn=fn, span=span, eave=eave, roof=roof, slope=slope, bw=bw, bd=bd):
            def _build():
                fn()
                upgrade_dressing(span, U(eave), U(roof), slope=slope, bw=bw, bd=bd)
            return _build
        items[kind + '-upgraded'] = dict(build=make(), w=base['w'], h=base['h'], hu=base['hu'], pad=base['pad'])
    items['building-park-upgraded'] = B(build_park_upgraded, hu=0.52)
    items['building-solar-plant-upgraded'] = B(build_solar_upgraded, w=2, h=2, hu=0.42)
    items['building-stadium-upgraded'] = B(build_stadium_upgraded, w=3, h=3, hu=1.05)
    return items

# -------------------------------------------------------------------- main ---
def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    item_id, out_dir = None, os.getcwd()
    i = 0
    while i < len(argv):
        if argv[i] == '--item':
            item_id = argv[i + 1]; i += 2
        elif argv[i] == '--out':
            out_dir = argv[i + 1]; i += 2
        else:
            i += 1
    if not item_id:
        print('STATS {"error": "no --item"}')
        return
    items = ITEMS()
    if item_id not in items:
        print('STATS {"error": "unknown item %s"}' % item_id)
        return
    spec = items[item_id]
    scale = 2.0
    pad = spec['pad'] * scale
    w, h, hu = spec['w'], spec['h'], spec['hu']
    canvas_w = int((w + h) * (TILE_PX / 2.0) * scale) + int(pad * 2)
    canvas_h = int((w + h) * (TILE_PX / 4.0) * scale + hu * TILE_PX * scale) + int(pad * 2)

    clear_scene()
    setup_world()
    cam = setup_cam_sun(hu, canvas_w, canvas_h, scale)

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.use_denoising = False  # OIDN on arm64 outputs black; default scene has it ON
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = canvas_w
    scene.render.resolution_y = canvas_h
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    os.makedirs(out_dir, exist_ok=True)

    w_d, h_z = probe_scale(scene, cam, out_dir, scale)
    print('CALIB diamond=%dpx strut_half=%.1fpx px_per_z=%.2f ortho=%.4f' % (
        w_d, h_z, PXZ, cam.data.ortho_scale))

    scene.cycles.samples = 64
    spec['build']()

    out_png = os.path.join(out_dir, item_id + '.png')
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)

    ok = os.path.exists(out_png)
    # Anchor = where the world origin (footprint centre at ground level) lands
    # in the raw canvas: the camera target sits at the canvas centre, and the
    # origin is hu/2 world units below it on the vertical screen axis.
    ax_raw = canvas_w / 2.0
    ay_raw = canvas_h / 2.0 + (hu / 2.0) * PXZ * scale
    print('STATS ' + json.dumps(dict(item=item_id, ok=ok, size=os.path.getsize(out_png) if ok else 0,
                                     w=canvas_w, h=canvas_h, px_per_z=round(PXZ, 2),
                                     ax_raw=round(ax_raw, 1), ay_raw=round(ay_raw, 1))))

main()
