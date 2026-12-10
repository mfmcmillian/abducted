# Renders the pasture as the scene builds it, so the place can be looked at without the client.
#
#   blender -b --python tools/pasture-preview.py            (writes promo/pasture/view-*.jpg)
#   blender -b --python tools/pasture-preview.py -- north   (one view)
#
# It reads the same numbers the scene does (src/client/pastureLayout.ts, through
# tools/pasture-layout.cjs), lays the painted ground and hills (tools/pasture-art.py), stands the
# built models (models/pasture/, tools/signal-models.py) and the fence (tools/build-pasture.mjs)
# where client/pasturePlace.ts stands them, lights the lamps, puts a herd on the grass and looks
# from where the pilot's eyes are: 11 m up plus the height of a head.
#
# It is a check of composition (what is where, what hides what, what the skyline does), not of
# brightness: Blender's lamps and the client's are not the same lamps.
#
# The scene is x east, y up, z north, left handed; Blender is x east, y north, z up. A model
# built facing glTF +Z faces north at yaw 0 in the scene, which here is a half turn from how
# Blender imports it, and yaw turns north towards east, which here is clockwise.
import json
import math
import os
import random
import subprocess
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'promo', 'pasture')
LAYOUT = json.loads(subprocess.run(['node', os.path.join(ROOT, 'tools', 'pasture-layout.cjs')], capture_output=True, text=True, check=True, cwd=ROOT).stdout)
P = LAYOUT['pasture']
EYE = 11 + 1.6
WANTED = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def at(x, y, z):
    """Scene metres from the middle of the field to Blender's."""
    return Vector((x, z, y))


def picture(name, path, glow, alpha=False, tint=0.85):
    """A material that shows a picture: lit a little by the lamps, and giving off `glow` of its own colour."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    image = nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(path)
    image.extension = 'REPEAT'
    mix = nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[2].default_value = (tint, tint, tint, 1)
    links.new(image.outputs['Color'], mix.inputs[1])
    links.new(mix.outputs[0], shader.inputs['Base Color'])
    links.new(image.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = glow
    shader.inputs['Roughness'].default_value = 1
    shader.inputs['Specular IOR Level'].default_value = 0
    if alpha:
        links.new(image.outputs['Alpha'], shader.inputs['Alpha'])
    return material


def quad(name, corners, uvs, material):
    """Four corners, lower left, upper left, upper right, lower right, with the picture's coordinates at each."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(c) for c in corners], [], [(0, 1, 2, 3)])
    layer = mesh.uv_layers.new()
    for i, uv in enumerate(uvs):
        layer.data[i].uv = uv
    mesh.materials.append(material)
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    return thing


def flat(name, x, z, y, wide, long, yaw, material):
    """A picture flat on the ground: its left is west and its top north before it is turned."""
    turn = math.radians(yaw)
    east = Vector((math.cos(turn), -math.sin(turn), 0))
    north = Vector((math.sin(turn), math.cos(turn), 0))
    middle = at(x, y, z)
    corners = [middle - east * wide / 2 - north * long / 2, middle - east * wide / 2 + north * long / 2, middle + east * wide / 2 + north * long / 2, middle + east * wide / 2 - north * long / 2]
    return quad(name, corners, [(0, 0), (0, 1), (1, 1), (1, 0)], material)


def stand(path, x, z, yaw, scale, y=0.0):
    """A model, where the scene would stand it."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    came = set(bpy.data.objects) - before
    holder = bpy.data.objects.new('at', None)
    bpy.context.scene.collection.objects.link(holder)
    for thing in came:
        if thing.parent is None:
            thing.parent = holder
    holder.location = at(x, y, z)
    holder.rotation_euler = (0, 0, math.radians(180 - yaw))
    holder.scale = (scale, scale, scale)
    return holder


def lamp(light):
    spot = light.get('spot')
    data = bpy.data.lights.new(light['name'], 'SPOT' if spot else 'POINT')
    data.color = light['colour']
    data.energy = light['intensity'] * (30 if spot else 12)
    data.shadow_soft_size = 0.3
    thing = bpy.data.objects.new(light['name'], data)
    bpy.context.scene.collection.objects.link(thing)
    thing.location = at(light['x'], light['y'], light['z'])
    if spot:
        data.spot_size = math.radians(spot['outer'] * 2)
        data.spot_blend = 1 - spot['inner'] / spot['outer']
        turn, dip = math.radians(spot['yaw']), math.radians(spot['pitch'])
        aim = Vector((math.sin(turn) * math.cos(dip), math.cos(turn) * math.cos(dip), -math.sin(dip)))
        thing.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler()


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    images = os.path.join(ROOT, 'images', 'pasture')
    flat('land', 0, 0, 0, P['land'], P['land'], 0, picture('land', os.path.join(images, 'land.jpg'), 0.2))
    flat('field', 0, 0, 0.02, P['field'], P['field'], 0, picture('field', os.path.join(images, 'field.jpg'), 0.2))

    hills = picture('hills', os.path.join(images, 'horizon.png'), 0.45, alpha=True, tint=0.5)
    for i, p in enumerate(LAYOUT['panels']):
        middle = at(p['x'], p['y'], p['z'])
        # seen from the field, the panel's right is the way its angle grows: north towards east
        angle = math.atan2(p['x'], p['z'])
        right = Vector((math.cos(angle), -math.sin(angle), 0)) * p['width'] / 2
        up = Vector((0, 0, p['height'] / 2))
        quad(f'hills-{i}', [middle - right - up, middle - right + up, middle + right + up, middle + right - up], [(p['u0'], 0), (p['u0'], 1), (p['u1'], 1), (p['u1'], 0)], hills)

    for l in LAYOUT['landmarks']:
        stand(os.path.join(ROOT, 'models', 'pasture', l['model'] + '.glb'), l['x'], l['z'], l['yaw'], l['scale'])
    stand(os.path.join(ROOT, 'models', 'pasture-detail.glb'), 0, 0, 0, 1, 0.04)

    # a herd, where the rules might have put it: three bunches and a few strays, each with its shadow
    shadow = picture('shadow', os.path.join(images, 'shadow.png'), 0, alpha=True, tint=0)
    dice = random.Random(7)
    half = P['field'] / 2 - 3
    cows = []
    for cx, cz, count in [(-9, 6, 5), (7, -8, 4), (11, 12, 4)]:
        for _ in range(count):
            cows.append((cx + dice.uniform(-3.5, 3.5), cz + dice.uniform(-3.5, 3.5)))
    for _ in range(3):
        cows.append((dice.uniform(-half, half), dice.uniform(-half, half)))
    for x, z in cows:
        yaw = dice.uniform(0, 360)
        stand(os.path.join(ROOT, 'models', 'cow.glb'), x, z, yaw, 1.6)
        flat('shadow', x, z, 0.05, 2.3, 3.0, yaw, shadow)
    pool = picture('pool', os.path.join(images, 'pool.png'), 1.2, alpha=True)
    flat('pool', 4, 2, 0.06, 5, 5, 0, pool)

    for light in LAYOUT['lights']:
        lamp(light)

    world = bpy.data.worlds.new('night')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.018, 0.04, 1)
    scene.world = world
    for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    print('render engine:', scene.render.engine)
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 88
    return scene


# where the pilot stands and which way they look (degrees from north towards east, degrees below level)
VIEWS = {
    'north': ((0, EYE, 0), 0, 14),
    'east': ((0, EYE, 0), 90, 14),
    'south': ((0, EYE, 0), 180, 14),
    'west': ((0, EYE, 0), 270, 14),
    'corner': ((-17, EYE, -17), 45, 20),
    'gate': ((14, EYE, 6), 200, 24),
    'down': ((0, EYE, -6), 0, 50),
    # not a place the pilot can be: the whole set from outside it, to see the plan
    'set': ((-40, 46, -78), 27, 27),
}


def main():
    scene = build()
    data = bpy.data.cameras.new('pilot')
    data.sensor_fit = 'VERTICAL'
    data.angle_y = math.radians(60)
    data.clip_end = 400
    camera = bpy.data.objects.new('pilot', data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    os.makedirs(OUT, exist_ok=True)
    for name, (place, bearing, dip) in VIEWS.items():
        if WANTED and name not in WANTED:
            continue
        turn, down = math.radians(bearing), math.radians(dip)
        aim = Vector((math.sin(turn) * math.cos(down), math.cos(turn) * math.cos(down), -math.sin(down)))
        camera.location = at(*place)
        camera.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(OUT, f'view-{name}.jpg')
        bpy.ops.render.render(write_still=True)
        print('wrote', scene.render.filepath)


main()
