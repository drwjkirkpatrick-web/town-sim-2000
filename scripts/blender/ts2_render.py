#!/usr/bin/env python3
"""town-sim-2000 — Blender sprite renderer (headless, one item per invocation).

Usage:
  env -u PYTHONPATH -u PYTHONHOME blender --background \
      --python ts2_render.py -- --item tile-grass --out /path/to/dir

Item ids, palettes and proportions come straight from the game source
(src/render/palette.js, sprites.js TREE_SPECIES, buildingSprites.js styles).
One world unit = one 64x32 game tile. All geometry is centered at the origin.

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

# ---------------------------------------------------------------- camera ---
PXZ = 40.5  # FINAL-scale pixels per world Z unit (measured)

def clear_scene():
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
    """Dimetric camera: unit tile diamond == 64*scale render px, centered on origin.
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
    S = ndc_w * canvas_w / (64.0 * scale)   # first guess; probe_scale() corrects empirically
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
    for i, (dx, dy, c) in enumerate([(-0.22, -0.02, 0), (0.12, 0.16, 1), (0.05, -0.12, 0), (-0.10, 0.14, 2), (0.24, 0.03, 1)]):
        cone('tuft%d' % i, dx, dy, U(3), U(1.1), U(5), mat_flat('tuftc%d' % i, PAL['grassTuft'][c]), verts=6, r2=U(0.4))

def build_tile_water():
    diamond('w0', 0, 0, 0, 1.0, 1.0, mat_flat('water0', PAL['water'][1], rough=0.25, spec=0.3), h=U(8))
    diamond('w1', -0.06, 0.04, 0.001, 0.62, 0.62, mat_flat('water1', PAL['water'][2], rough=0.25, spec=0.3))
    diamond('w2', 0.10, -0.08, 0.0015, 0.3, 0.3, mat_flat('water2', PAL['water'][0], rough=0.25, spec=0.3))
    for i, (dx, dy, c) in enumerate([(-0.18, 0.10, 1), (0.08, -0.16, 2), (0.14, 0.12, 0)]):
        ball('glint%d' % i, dx, dy, 0.004, U(2.4), mat_emit('glintm%d' % i, PAL['waterGlint'][c], 0.9), 1.6, 0.5, 0.12)
    for i, (dx, dy) in enumerate([(-0.30, -0.08), (0.02, 0.30), (0.32, 0.02)]):
        ball('foam%d' % i, dx, dy, 0.004, U(1.6), mat_flat('foamm%d' % i, PAL['waterFoam']), 1.8, 0.5, 0.1)

def build_tile_beach():
    diamond('s0', 0, 0, 0, 1.0, 1.0, mat_flat('sand0', PAL['beach'][0]), h=U(8))
    diamond('s1', 0.08, -0.05, 0.001, 0.5, 0.5, mat_flat('sand1', PAL['beach'][1]))
    for i, (dx, dy, c) in enumerate([(-0.24, 0.10, 0), (0.18, 0.16, 1), (0.05, -0.22, 0), (-0.12, -0.18, 1), (0.26, -0.02, 0), (-0.02, 0.05, 1)]):
        ball('sp%d' % i, dx, dy, 0.003, U(1.2), mat_flat('spm%d' % i, PAL['beachSpeck'][c]), 1.4, 1.0, 0.25)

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

def build_tile_road():
    diamond('road_top', 0, 0, 0, 1.0, 1.0, mat_flat('asphalt', PAL['road'], rough=0.95), h=U(8))
    diamond('walk', 0, 0, 0.002, 0.86, 0.86, mat_flat('walkm', PAL['sidewalk'], rough=0.95))
    diamond('asph2', 0, 0, 0.004, 0.56, 0.56, mat_flat('asph2m', PAL['road'], rough=0.95))
    for i, t in enumerate((-0.15, 0.0, 0.15)):
        box('line%d' % i, t, 0, 0.005, U(9), U(2.4), U(1.2), mat_emit('linem', PAL['roadLine'], 0.35))
    for i, (dx, dy) in enumerate([(-0.10, 0.18), (0.16, -0.08)]):
        diamond('patch%d' % i, dx, dy, 0.0035, 0.16, 0.16, mat_flat('patchm', PAL['roadDark'], rough=1.0))

def build_tile_rail():
    diamond('railbase', 0, 0, 0, 1.0, 1.0, mat_flat('gravel', '#8a8478', rough=1.0), h=U(8))
    for i, t in enumerate((-0.21, -0.07, 0.07, 0.21)):
        box('tie%d' % i, t, 0, 0.004, U(5), U(26), U(2.4), mat_flat('tiem', PAL['railTie'], rough=0.95))
    for s in (-1, 1):
        box('rail%d' % s, 0, s * U(3.5), U(2.4), U(60), U(1.8), U(1.6), mat_glass('railm', PAL['railSteel']))

def build_tile_power():
    build_tile_grass()
    pm = mat_flat('pylonm', PAL['pylon'], rough=0.7)
    wm = mat_flat('wirem', PAL['wire'], rough=0.6)
    peak = U(34)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        strut('leg%d' % i, (0.14 * sx, 0.14 * sy, U(2)), (0, 0, peak), U(1.3), pm)
    box('cross', 0, 0, peak - U(5), U(2.4), U(24), U(1.8), pm)
    for s in (-1, 1):
        strut('arm%d' % s, (0, 0, peak - U(2.5)), (0, s * U(9), peak - U(2.5)), U(1.2), pm)
        strut('ins%d' % s, (0, s * U(8.5), peak - U(2.5)), (0, s * U(8.5), peak - U(8)), U(1.0), mat_glass('insm', '#d8d4c4'))
    # wires run along the world X axis (a screen diagonal, like the game's lines)
    p0 = mathutils.Vector((-0.78, 0, U(24)))
    p1 = mathutils.Vector((0.78, 0, U(24)))
    sag = U(5)
    for seg in range(6):
        t0, t1 = seg / 6.0, (seg + 1) / 6.0
        def pt_at(t):
            return (p0.x + (p1.x - p0.x) * t, 0, p0.z - math.sin(t * math.pi) * sag)
        strut('wire_%d' % seg, pt_at(t0), pt_at(t1), U(0.45), wm, verts=6)

def build_tile_zone(zone):
    build_tile_grass()
    color = {'R': '#3a9b48', 'C': '#3f6fd4', 'I': '#d5a52e'}[zone]
    diamond('zone_ov', 0, 0, 0.006, 0.94, 0.94, mat_alpha('zone_m', color, 0.40))
    dotm = mat_alpha('dotm', color, 0.9)
    for i, (dx, dy) in enumerate([(-0.28, 0.06), (-0.10, 0.24), (0.10, 0.10), (0.26, -0.10), (-0.06, -0.26), (0.24, 0.20), (-0.30, -0.14)]):
        ball('zdot%d' % i, dx, dy, 0.007, U(1.6), dotm, 1.0, 1.0, 0.4)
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
    if kind == 'conifer':
        cyl('tr', 0, 0, 0, U(2.6), U(12), tm, verts=8)
        for L in range(5):
            t = L / 4.0
            cone('cone%d' % L, 0, 0, U(8 + t * 32), U(6 + t * 13), U(13), leafm[1 + L % 2], verts=10, r2=U(1.2))
        ball('tip', 0, 0, U(43), U(2.6), leafm[3], 1.0, 1.0, 1.3)
    elif kind in ('round', 'birch'):
        cyl('tr', 0, 0, 0, U(3), U(18), tm, verts=10)
        if kind == 'birch':
            for i, zz in enumerate((U(4), U(9), U(14))):
                box('bd%d' % i, 0, 0, zz, U(4.2), U(1), U(1), mat_flat('bdm', '#3a352e'))
        for i, (dx, dy, dz, r) in enumerate([(-0.10, 0.02, U(30), U(13)), (0.10, -0.02, U(31), U(13)),
                                             (0, 0, U(41), U(16)), (0, -0.02, U(29), U(13)), (-0.08, -0.06, U(33), U(10))]):
            ball('can%d' % i, dx, dy, dz, r, leafm[i % 5])
        for i, (dx, dy, dz) in enumerate([(-0.08, 0.02, U(38)), (0.03, -0.01, U(40)), (-0.14, -0.02, U(35)), (0.10, 0.02, U(37))]):
            ball('hi%d' % i, dx, dy, dz, U(2.2), leafm[4], 1.2, 1.0, 0.7)
    elif kind == 'columnar':
        cyl('tr', 0, 0, 0, U(2.4), U(12), tm, verts=8)
        for i, (z0, r, hh) in enumerate(((U(10), U(6), U(28)), (U(32), U(4.4), U(18)))):
            cyl('col%d' % i, 0, 0, z0, r, hh, leafm[1 + i], verts=12)
        ball('ctip', 0, 0, U(48), U(3), leafm[3], 1.0, 1.0, 1.4)
    elif kind == 'willow':
        cyl('tr', 0, 0, 0, U(3.2), U(20), tm, verts=10)
        for i, (dx, dy) in enumerate(((0, 0), (-0.09, 0.05), (0.09, -0.05))):
            ball('wc%d' % i, dx, dy, U(34), U(12), leafm[1 + i % 3], 1.2, 1.0, 0.8)
        for i in range(7):
            ang = i / 7.0 * 2 * math.pi
            rr = U(9)
            bx, by = math.cos(ang) * rr, math.sin(ang) * rr * 0.6
            cyl('strand%d' % i, bx, by, U(17), U(0.9), U(15), leafm[2 + i % 2], verts=5)
    elif kind == 'bush':
        cyl('tr', 0, 0, 0, U(2), U(6), tm, verts=8)
        ball('b0', 0, 0, U(11), U(10), leafm[1], 1.3, 1.0, 0.75)
        ball('b1', -0.07, 0.04, U(14), U(6), leafm[2], 1.0, 1.0, 0.8)
        ball('b2', 0.06, -0.03, U(15), U(4.5), leafm[3])
    elif kind == 'dead':
        cyl('tr', 0, 0, 0, U(2.8), U(26), tm, verts=8)
        for i, (ang, z0, ln) in enumerate(((0.5, U(18), U(11)), (2.6, U(14), U(9)), (4.4, U(21), U(8)))):
            strut('br%d' % i, (0, 0, z0), (math.cos(ang) * ln, math.sin(ang) * ln, z0 + ln * 0.55), U(1.0), tlm)
    if extra:
        if extra.startswith('berries'):
            bc = extra.split(':')[1]
            for i, (dx, dy, dz) in enumerate([(-0.09, 0.02, U(30)), (0.07, -0.03, U(26)), (0.0, 0.05, U(34)), (-0.03, -0.05, U(28))]):
                ball('berry%d' % i, dx, dy, dz, U(1.6), mat_flat('berrym', bc, rough=0.5))
        elif extra.startswith('flowers'):
            for i, (dx, dy, dz, c) in enumerate([(-0.05, 0.03, U(16), '#e58aa5'), (0.04, -0.02, U(17), '#f2c14e'), (0.0, 0.0, U(14), '#fff2d8')]):
                ball('fl%d' % i, dx, dy, dz, U(1.5), mat_flat('flm%d' % i, c, rough=0.6))
        elif extra == 'blossom':
            for i, (dx, dy, dz) in enumerate([(-0.13, 0.02, U(34)), (0.12, -0.03, U(30)), (0.02, 0.06, U(26)), (0.15, 0.04, U(33))]):
                ball('bl%d' % i, dx, dy, dz, U(2.0), leafm[4], 1.1, 1.1, 0.6)
    shadow_disc(U(9))

# -------------------------------------------------------------- buildings ---
def win_grid(face_c, normal, wall_len, z0, rows, cols, pane_h, row_gap, wm):
    """Window boxes slightly proud of a wall. face_c=(x,y) of the wall face, normal outward."""
    n = mathutils.Vector(normal)
    t = mathutils.Vector((-n.y, n.x, 0))
    cell = wall_len / cols
    for r in range(rows):
        for c in range(cols):
            u = -wall_len / 2 + (c + 0.5) * cell
            px = face_c[0] + n.x * 0.006 + t.x * u
            py = face_c[1] + n.y * 0.006 + t.y * u
            sx = abs(n.x) * 0.012 + abs(t.x) * (cell * 0.55)
            sy = abs(n.y) * 0.012 + abs(t.y) * (cell * 0.55)
            box('win_%d_%d' % (r, c), px, py, z0 + r * row_gap, sx, sy, pane_h, wm)

def build_house():
    st = HOUSE
    shadow_disc(0.30)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.58
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, U(12), mat_flat('wallL', st['left']))
    cone('roof', 0, 0, z0 + U(12), w * 0.76, U(9), mat_flat('roofm', st['roof'], rough=0.75), verts=4, r2=U(0.5))
    bpy.data.objects['roof'].rotation_euler = (0, 0, math.radians(45))
    # door + trim on the LEFT wall (world +X face)
    box('door', w / 2, 0.16, z0, 0.014, U(5.5), U(8), mat_flat('doorm', st['door']))
    box('trim', w / 2 + 0.006, 0.16, z0, 0.008, U(6.5), U(8.6), mat_flat('trimm', st['trim']))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.5), 1, 2, U(4.4), U(5.2), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4.5), 1, 2, U(4.4), U(5.2), mat_glass('winm', st['win']))
    box('chim', -0.10, -0.10, z0 + U(16), U(4), U(4), U(9), mat_flat('chimm', '#7b5a45'))
    box('chimcap', -0.10, -0.10, z0 + U(25), U(5), U(5), U(2), mat_flat('chimcapm', '#4a3426'))

def build_apartment(floors=4):
    st = APT
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.66
    z0 = U(3)
    H = U(18 + (floors - 2) * 6)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    box('roofslab', 0, 0, z0 + H, w + U(1.5), d + U(1.5), U(2.4), mat_flat('roofm', st['roof']))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4), floors, 3, U(3.4), U(6.4), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4), floors, 3, U(3.4), U(6.4), mat_glass('winm', st['win']))
    box('door', w / 2, 0.10, z0, 0.014, U(6), U(8), mat_flat('doorm', '#3c2b20'))
    cyl('tank', -0.14, 0.12, z0 + H + U(2.4), U(4), U(7), mat_flat('tankm', '#b8a27e', rough=0.6), verts=12)
    cyl('tankcap', -0.14, 0.12, z0 + H + U(9.4), U(4.4), U(1.4), mat_flat('tankcapm', '#8c6a48'), verts=12)
    box('ac', 0.12, -0.06, z0 + H + U(2.4), U(6), U(4), U(2.4), mat_flat('acm', '#55534e'))

def build_shop():
    st = SHOP
    shadow_disc(0.32)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.68
    z0 = U(3)
    H = U(15)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(1.8), mat_flat('roofm', st['roof']))
    # awnings: left wall (world +X) 4 stripes, right wall (world +Y) 3 stripes
    for i in range(4):
        u = -d / 2 + (i + 0.5) * (d / 4)
        c = st['awn'] if i % 2 == 0 else st['awn2']
        box('awnL%d' % i, w / 2 + U(2.2), u, z0 + U(8), U(4.4), d / 4 - U(0.6), U(2.4), mat_flat('awnLm%d' % i, c, rough=0.7))
    for i in range(3):
        u = -w / 2 + (i + 0.5) * (w / 3)
        c = st['awn'] if i % 2 == 1 else st['awn2']
        box('awnR%d' % i, u, d / 2 + U(2.2), z0 + U(8), w / 3 - U(0.6), U(4.4), U(2.4), mat_flat('awnRm%d' % i, c, rough=0.7))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(3.4), 1, 3, U(4.6), U(4.4), mat_glass('winm', st['win']))
    box('door', w / 2, 0.12, z0, 0.014, U(5), U(7), mat_flat('doorm', '#3c2b20'))
    box('signp1', -0.10, 0.06, z0 + H + U(1.8), U(1.6), U(1.6), U(8), mat_flat('signpm', '#3a2a1c'))
    box('signp2', 0.10, 0.06, z0 + H + U(1.8), U(1.6), U(1.6), U(8), mat_flat('signpm2', '#3a2a1c'))
    box('sign', 0, 0.06, z0 + H + U(8.5), U(22), U(1.6), U(7), mat_emit('signm', st['sign'], 0.9))

def build_office(floors=6):
    st = OFFICE
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.62
    z0 = U(3)
    H = U(18 + floors * 4.5)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', st['left']))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4), floors, 3, U(3.6), U(6.6), mat_glass('winm', st['win']))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4), floors, 3, U(3.6), U(6.6), mat_glass('winm', st['win']))
    box('pent', 0, 0, z0 + H, w * 0.62, d * 0.62, U(8), mat_flat('wallL2', st['left']))
    cone('spire', 0, 0, z0 + H + U(8), w * 0.34, U(11), mat_flat('spirem', st['accent'], rough=0.6), verts=4, r2=U(0.4))
    bpy.data.objects['spire'].rotation_euler = (0, 0, math.radians(45))
    box('entrance', w / 2, 0.10, z0, 0.014, U(8), U(8), mat_flat('entm', '#26323c'))

def build_factory(large=False):
    st = FACTORY
    shadow_disc(0.34)
    diamond('plinth', 0, 0, 0, 0.94, 0.94, mat_flat('plinth_m', PAL['plinth']), h=U(3))
    w = d = 0.72
    z0 = U(3)
    H = U(22) if large else U(14)
    box('main', 0, 0, z0, w, d, H, mat_flat('mainm', st['left']))
    for i in range(3):
        u = -w / 2 + (i + 0.5) * (w / 3)
        box('saw%d' % i, u, 0, z0 + H, w / 3 - U(0.8), d, U(4), mat_glass('sawm', st['win']))
    sh = U(26) if large else U(18)
    box('stack', -0.18, -0.14, z0, U(5), U(5), sh, mat_flat('stackm', st['stack']))
    box('stackband', -0.18, -0.14, z0 + sh - U(4), U(5.4), U(5.4), U(3), mat_flat('bandm', st['band']))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.2), 1, 3, U(4), U(4.6), mat_glass('fwinm', st['win']))
    box('door', w / 2, 0.12, z0, 0.012, U(7), U(9), mat_flat('fdoorm', st['door']))
    if large:
        box('wing', 0.34, -0.05, z0, w * 0.5, d * 0.7, U(10), mat_flat('wingm', st['left']))
        cyl('ftank', 0.38, 0.24, z0, U(6), U(9), mat_flat('ftankm', '#c4c1b6', rough=0.6), verts=12)

def build_apartment_block():
    build_apartment(floors=8)

def build_office_block():
    build_office(floors=9)

def build_factory_complex():
    build_factory(large=True)

# ---- utilities & civic ----
def build_coal():
    shadow_disc(0.72)
    box('hall', -0.1, 0.08, 0, 0.9, 0.7, U(16), mat_flat('coalm', '#8f8a7c', rough=0.95))
    box('sawroof', -0.1, 0.08, U(16), 0.9, 0.7, U(3), mat_glass('coalwin', '#ffe1a1'))
    box('stack', -0.42, -0.34, 0, U(9), U(9), U(44), mat_flat('cstackm', '#8c8981', rough=0.9))
    box('cband', -0.42, -0.34, U(38), U(9.6), U(9.6), U(4), mat_flat('cbandm', '#9d3528'))
    cone('coalpile', 0.4, -0.3, 0, U(13), U(8), mat_flat('coalm2', '#2a2523', rough=1.0), verts=12)
    cyl('cool', 0.38, 0.4, 0, U(9), U(22), mat_flat('coolm', '#c4c1b6', rough=0.8), verts=16, r2=U(5))

def build_oil():
    shadow_disc(0.68)
    box('shed', -0.3, 0.2, 0, 0.55, 0.5, U(10), mat_flat('shedm', '#8f8a7c', rough=0.95))
    for i, (dx, dy) in enumerate(((0.32, 0.3), (0.45, 0.02), (0.30, -0.28))):
        cyl('tank%d' % i, dx, dy, 0, U(9), U(11), mat_flat('tankm', '#e6e0d0', rough=0.7), verts=16)
        cyl('tankband%d' % i, dx, dy, U(6), U(9.3), U(2), mat_flat('tankbandm', '#d0662c'), verts=16)
    for i, ang in enumerate((0.5, 2.05, 3.6, 5.15)):
        bx, by = math.cos(ang) * 0.1, math.sin(ang) * 0.1
        strut('der%d' % i, (bx, by, 0), (0.03, 0.03, U(30)), U(0.8), mat_flat('derm', '#7a6b58'))
    cyl('derrick_cap', 0.03, 0.03, U(30), U(1.6), U(2), mat_flat('dercapm', '#5c4a3f'), verts=8)

def build_wind():
    shadow_disc(0.38)
    cone('mast', 0, 0, 0, U(2.6), U(46), mat_flat('mastm', '#d8d6cc', rough=0.45), verts=12, r2=U(1.0))
    ball('hub', 0, 0, U(46), U(2.2), mat_flat('hubm', '#9aa1a6'))
    for i in range(3):
        ang = math.radians(i * 120)
        dx, dy = -math.sin(ang), math.cos(ang)
        L = U(20)
        box('blade%d' % i, dx * L / 2, dy * L / 2, U(46), U(1.6), L, U(0.8), mat_flat('bladem', '#eef0ee', rough=0.4), rot=ang)

def build_solar():
    shadow_disc(0.75)
    diamond('pad', 0, 0, 0, 1.35, 1.35, mat_flat('padm', PAL['grass'][2]), h=U(4))
    for i, (dx, dy) in enumerate(((0, 0), (0.55, 0), (0, 0.55), (0.55, 0.55), (-0.55, 0), (0, -0.55))):
        box('post%d' % i, dx, dy, U(2), U(1.4), U(1.4), U(5), mat_flat('postm', '#7a7468'))
        p = box('panel%d' % i, dx, dy, U(7), U(15), U(11), U(0.8), mat_flat('panelm', '#234a91', rough=0.3, spec=0.5))
        p.rotation_euler = (math.radians(-18), 0, math.radians(45))

def build_nuclear():
    shadow_disc(0.8)
    box('base', -0.15, 0.1, 0, 1.0, 0.8, U(8), mat_flat('basem', '#b7b6b0', rough=0.9))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=U(10), location=(-0.15, 0.1, U(8)))
    ob = bpy.context.active_object
    ob.scale = (1.0, 1.0, 0.62)
    bpy.ops.object.transform_apply(scale=True)
    ob.name = 'dome'
    ob.data.materials.append(mat_flat('domem', '#e8e5dc', rough=0.35, spec=0.5))
    cyl('ctower', 0.45, -0.1, 0, U(8), U(30), mat_flat('ctowerm', '#c4c1b6', rough=0.8), verts=20, r2=U(4.4))
    cyl('ctop', 0.45, -0.1, U(30), U(4.6), U(2), mat_flat('ctopm', '#9d3528'), verts=20)
    cyl('smstack', -0.5, 0.42, 0, U(2.4), U(16), mat_flat('smstackm', '#8c8981'), verts=10)

def build_pump():
    shadow_disc(0.36)
    diamond('pad', 0, 0, 0, 0.9, 0.9, mat_flat('padm', '#8f8a7c'), h=U(4))
    box('house', 0, 0, U(4), 0.5, 0.4, U(11), mat_flat('housem', '#9a6a4f', rough=0.9))
    box('prooof', 0, 0, U(15), 0.56, 0.46, U(2), mat_flat('prooofm', '#5c4a3f'))
    strut('pipe1', (0.28, 0.2, U(4)), (0.28, 0.2, U(16)), U(2.6), mat_flat('pipem', '#2b7de0', rough=0.4, spec=0.4))
    strut('pipe2', (0.28, 0.2, U(16)), (0.28, -0.1, U(16)), U(2.6), mat_flat('pipem2', '#2b7de0', rough=0.4, spec=0.4))

def build_water_tower():
    shadow_disc(0.4)
    for i, ang in enumerate((0.4, 1.9, 3.5, 5.0)):
        bx, by = math.cos(ang) * 0.15, math.sin(ang) * 0.15
        strut('leg%d' % i, (bx, by, 0), (bx * 0.35, by * 0.35, U(22)), U(1.4), mat_flat('legm', '#7a6b58'))
    cyl('tank', 0, 0, U(22), U(10), U(13), mat_flat('tankm', '#e6e0d0', rough=0.7), verts=16)
    cyl('tankband', 0, 0, U(28), U(10.3), U(3), mat_flat('tankbandm', '#d0662c'), verts=16)
    cone('tankcap', 0, 0, U(35), U(10), U(5), mat_flat('capm', '#c4c1b6'), verts=16)

def build_police():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.15, 0.95, U(27)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#6f8cc9'))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(6), 2, 4, U(4.4), U(7.4), mat_glass('pwin', '#d9ecff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(6), 2, 4, U(4.4), U(7.4), mat_glass('pwin', '#d9ecff'))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(2), mat_flat('proof', '#2f467c'))
    # roof sign plates toward the front
    box('badge', 0, 0.14, z0 + H + U(2.2), U(12), U(8), U(0.8), mat_flat('badgem', '#f2c14e', rough=0.5))
    box('psign', 0, 0.14, z0 + H + U(3.2), U(8), U(5.5), U(0.6), mat_flat('psignm', '#1e3e7d'))
    box('door', w / 2, 0, z0, 0.014, U(8), U(9), mat_flat('pdoor', '#24345a'))
    cyl('flag', 0.55, 0.45, z0 + H + U(1), U(0.7), U(24), mat_flat('flagm', '#3a3a3a'), verts=6)
    box('flagc', 0.55, 0.45, z0 + H + U(19), U(8), 0.02, U(5.5), mat_flat('flagcm', '#2f66cf'))

def build_fire():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.2, 0.95, U(23)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#c65b4d'))
    # garage bays on the RIGHT wall (world +Y face)
    for i, u in enumerate((-0.3, 0.3)):
        box('bay%d' % i, u, d / 2 + 0.004, z0, U(10.5), 0.012, U(13), mat_flat('baym', '#2b211a'))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(2), mat_flat('froof', '#70291f'))
    box('tower', -0.42, 0.32, z0, U(9), U(9), U(30), mat_flat('towerm', '#b65043'))
    box('towercap', -0.42, 0.32, z0 + U(30), U(10), U(10), U(2.4), mat_flat('towercapm', '#5a3d31'))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(5.5), 1, 3, U(4.4), U(6), mat_glass('fwin', '#ffe9bd'))
    box('fsign', 0.15, d / 2 + U(0.5), z0 + H + U(1), U(15), U(0.8), U(5.5), mat_flat('fsignm', '#f2c14e', rough=0.6))

def build_school():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.18, 0.95, U(21)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#d9bb7e'))
    cone('roof', 0, 0, z0 + H, w * 0.74, U(9), mat_flat('sroof', '#a54c35', rough=0.8), verts=4, r2=U(0.5))
    bpy.data.objects['roof'].rotation_euler = (0, 0, math.radians(45))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(4.5), 2, 4, U(4), U(6.6), mat_glass('swin', '#d6eeff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(4.5), 2, 4, U(4), U(6.6), mat_glass('swin', '#d6eeff'))
    box('door', w / 2, 0, z0, 0.014, U(7), U(8), mat_flat('sdoor', '#4c3320'))
    box('cupola', 0, 0, z0 + H + U(9), U(5.5), U(5.5), U(7), mat_flat('cupolam', '#efe7d2'))
    cone('cupolarf', 0, 0, z0 + H + U(16), U(4.2), U(5), mat_flat('cupolarfm', '#8e3327'), verts=4)
    bpy.data.objects['cupolarf'].rotation_euler = (0, 0, math.radians(45))
    cyl('flag', 0.45, 0.35, z0 + H + U(2), U(0.7), U(26), mat_flat('flagm', '#3a3a3a'), verts=6)
    box('flagc', 0.45, 0.35, z0 + H + U(22), U(7.5), 0.02, U(5), mat_flat('flagcm', '#c0392b'))

def build_hospital():
    shadow_disc(0.75)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a8a598'), h=U(3))
    w, d, H = 1.15, 0.95, U(34)
    z0 = U(3)
    box('walls', 0, 0, z0, w, d, H, mat_flat('wallL', '#eeebe1'))
    win_grid((w / 2, 0), (1, 0, 0), d, z0 + U(6.2), 4, 4, U(4.4), U(6.8), mat_glass('hwin', '#9fd9ff'))
    win_grid((0, d / 2), (0, 1, 0), w, z0 + U(6.2), 4, 4, U(4.4), U(6.8), mat_glass('hwin', '#9fd9ff'))
    box('roofslab', 0, 0, z0 + H, w + U(1), d + U(1), U(1.8), mat_flat('hroof', '#8d8b82'))
    # red cross sign on the right wall above the roofline
    box('csign', -0.12, d / 2, z0 + H + U(6.5), U(18), U(0.8), U(13), mat_flat('csignm', '#f6f2e8', rough=0.5))
    box('cross1', -0.12, d / 2 + U(0.9), z0 + H + U(8), U(5.5), U(0.8), U(9), mat_flat('crossm', '#c0392b', rough=0.4))
    box('cross2', -0.12, d / 2 + U(0.9), z0 + H + U(10), U(10), U(0.8), U(4), mat_flat('crossm', '#c0392b', rough=0.4))
    box('canopy', 0.2, d / 2 + U(2), z0 + U(6), U(11), U(5), U(1.4), mat_flat('canopym', '#d8d6cd'))
    box('entrance', 0.2, d / 2, z0, U(8), 0.014, U(8), mat_flat('entm', '#4c5157'))

def build_park():
    diamond('lawn', 0, 0, 0, 0.96, 0.96, mat_flat('lawnm', '#74a552'), h=U(6))
    _mesh('path', [(-0.04, 0.0, U(6.01)), (0.3, 0.32, U(6.01)), (0.2, 0.4, U(6.01)), (-0.12, 0.06, U(6.01))],
          [(0, 1, 2, 3)], mat_flat('pathm', '#d6c79d', rough=1.0))
    ball('pond', -0.3, 0.15, U(6.02), U(10), mat_flat('pondm', '#2f70c9', rough=0.15, spec=0.6), 1.0, 0.55, 0.06)
    for i, (dx, dy, r, c1, c2) in enumerate(((-0.15, -0.15, U(10), '#1d4a2c', '#347a3e'),
                                              (0.25, -0.05, U(11), '#1d4a2c', '#275f35'),
                                              (0.08, 0.22, U(9), '#1d4a2c', '#347a3e'))):
        cyl('ptr%d' % i, dx, dy, U(6), U(1.6), U(9), mat_flat('ptrm', '#4e311b'), verts=8)
        ball('pcan%d' % i, dx, dy, U(19), r, mat_flat('pcanm%d' % i, c1), 1.0, 1.0, 0.9)
        ball('pcan2_%d' % i, dx - U(1.5), dy, U(21), r * 0.7, mat_flat('pcan2m%d' % i, c2))
    for i, (dx, dy, c) in enumerate(((-0.2, 0.05, '#f2c14e'), (0.1, -0.25, '#e77b9a'), (0.3, 0.15, '#f2c14e'))):
        ball('flw%d' % i, dx, dy, U(6.6), U(1.2), mat_flat('flwm%d' % i, c, rough=0.6))

def build_stadium():
    shadow_disc(1.15)
    diamond('plinth', 0, 0, 0, 2.55, 2.55, mat_flat('plinth_m', '#a5a294'), h=U(4))
    H = U(14)
    diamond('bowlout', 0, 0, U(4), 2.3, 2.3, mat_flat('bowlm', '#b8b4a5', rough=0.9), h=H)
    diamond('tier1', 0, 0, U(4) + H, 1.9, 1.9, mat_flat('tier1m', '#999688', rough=0.95), h=U(5))
    diamond('tier2', 0, 0, U(4) + H + U(5), 1.58, 1.58, mat_flat('tier2m', '#7e7b6f', rough=0.95), h=U(4))
    diamond('pitch', 0, 0, U(4) + H + U(9), 1.3, 1.3, mat_flat('pitchm', '#5d9a4b', rough=0.9))
    for i in range(-2, 3):
        diamond('mow%d' % i, i * 0.3, 0, U(4) + H + U(9.005), 0.13, 1.3, mat_flat('mowm%d' % i, '#74b358', rough=0.9))
    for i, ang in enumerate((0.8, 2.35, 3.9, 5.5)):
        x, y = math.cos(ang) * 1.02, math.sin(ang) * 1.02
        cyl('flt%d' % i, x, y, U(4), U(1.3), U(40), mat_flat('fltm', '#6f6c62'), verts=8)
        box('flamp%d' % i, x, y, U(44), U(6.5), U(2.2), U(4.5), mat_emit('flampm', '#fff6dd', 1.6))

def build_station():
    shadow_disc(0.72)
    diamond('plinth', 0, 0, 0, 1.5, 1.5, mat_flat('plinth_m', '#a5a294'), h=U(3))
    z0 = U(3)
    box('hall', 0, 0.05, z0, 0.8, 0.6, U(12), mat_flat('hallm', '#b09a7c', rough=0.9))
    box('roof', 0, 0.05, z0 + U(12), 0.9, 0.7, U(2.4), mat_flat('roofm', '#554635'))
    # platform canopy toward the viewer (+X side), posts, then the track beyond
    box('canopy', 0.55, 0.05, z0 + U(6), 0.35, 1.0, U(1.2), mat_flat('canopym', '#3d5462'))
    for i, yy in enumerate((-0.35, 0.45)):
        box('cpost%d' % i, 0.55, yy, z0, U(1.4), U(1.4), U(6), mat_flat('cpostm', '#6f6c62'))
    for s in (-1, 1):
        box('srail%d' % s, 0.85, 0.05 + s * U(3), U(4), U(1.2), 1.4, U(1.2), mat_glass('srailm', '#9aa1a6'))
    win_grid((0.4, 0.05), (1, 0, 0), 0.6, z0 + U(4.4), 1, 3, U(4.4), U(3.6), mat_glass('stwin', '#ffe6a8'))
    box('clock', 0, 0.05, z0 + U(14.4), U(4), U(0.8), U(4), mat_flat('clockm', '#f2e8cf', rough=0.4))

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
    Probe 1: unit diamond -> correct ortho scale so the diamond is 64*scale px.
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
        cam_data.ortho_scale = cam_data.ortho_scale * w_d / (64.0 * scale)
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
    canvas_w = int((w + h) * 32 * scale) + int(pad * 2)
    canvas_h = int((w + h) * 16 * scale + hu * 64 * scale) + int(pad * 2)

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
