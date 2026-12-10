"""
Slim the Meshy models (the bat signals, and the tape recorder by the door with its bench and
cassettes) for the scene and render what they look like.

    blender -b --python tools/signal-models.py -- inspect
    blender -b --python tools/signal-models.py -- build
    blender -b --python tools/signal-models.py -- build tape-recorder cassette      (only those)

Raw Meshy output lives in tools/raw-models/ (never shipped: tools/ is in .dclignore). `build`
writes models/<out>/<name>.glb (out is signals unless the job says otherwise): decimated, textures capped, origin on the floor under the
middle of the model, scaled to the size the scene expects, facing glTF +Z. Both commands render
previews into tools/raw-models/preview/ so the result can be looked at without the client.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'tools', 'raw-models')
OUT = os.path.join(ROOT, 'models', 'signals')
PREVIEW = os.path.join(RAW, 'preview')

# name -> triangles to keep, texture edge, size in metres along `axis` (Blender Z is up), yaw to add (degrees)
# `glow` lights the model with its own colours (emissive = base colour x glow): the Grey stands
# outside the glass in the dark, where nothing else would light it.
JOBS = {
    'grey': {'tris': 6000, 'texture': 1024, 'size': 2.13, 'axis': 2, 'yaw': 0, 'glow': 0.5},
    'crate-1947': {'tris': 5000, 'texture': 1024, 'size': 2.1, 'axis': 0, 'yaw': 0, 'glow': 0},
    # the tapes by the door (src/client/radio.ts): a human cassette recorder on a farm workbench, and one cassette
    # the scene lays out as many times as the player has tapes. Bigger than life, like everything on this deck.
    'tape-recorder': {'tris': 7000, 'texture': 1024, 'size': 0.85, 'axis': 0, 'yaw': 0, 'glow': 0.25, 'out': 'tapes'},
    'tape-bench': {'tris': 4000, 'texture': 1024, 'size': 1.9, 'axis': 0, 'yaw': 0, 'glow': 0.2, 'out': 'tapes'},
    'cassette': {'tris': 1200, 'texture': 512, 'size': 0.34, 'axis': 0, 'yaw': 0, 'glow': 0.3, 'out': 'tapes'},
    # the pasture (src/client/pastureLayout.ts, tools/pasture-models.json): the valley's south field at night, seen from
    # the saucer 11 m up and from 15 to 60 m off. `maps: colour` keeps the colour map alone: nothing is near enough for a
    # normal or roughness map to show. `lamps` is what the lit parts of the picture (windows, headlights, a bulb: bright
    # and warm) give off, on top of the `glow` the whole model has so that it reads against the dark. The sizes are the
    # heights in BUILT (tests/pasture-map.cjs compares them).
    'farmhouse': {'tris': 6000, 'texture': 1024, 'size': 9.5, 'axis': 2, 'yaw': 0, 'glow': 0.16, 'lamps': 1.0, 'out': 'pasture', 'maps': 'colour'},
    'barn': {'tris': 6000, 'texture': 1024, 'size': 11.5, 'axis': 2, 'yaw': 0, 'glow': 0.16, 'out': 'pasture', 'maps': 'colour'},
    'truck': {'tris': 6000, 'texture': 1024, 'size': 2.3, 'axis': 2, 'yaw': 90, 'glow': 0.2, 'lamps': 1.0, 'out': 'pasture', 'maps': 'colour'},
    'tractor': {'tris': 5000, 'texture': 512, 'size': 2.4, 'axis': 2, 'yaw': 90, 'glow': 0.2, 'out': 'pasture', 'maps': 'colour'},
    'windmill': {'tris': 6000, 'texture': 512, 'size': 13, 'axis': 2, 'yaw': 0, 'glow': 0.22, 'out': 'pasture', 'maps': 'colour'},
    'trough': {'tris': 2000, 'texture': 512, 'size': 2.0, 'axis': 2, 'yaw': 0, 'glow': 0.2, 'out': 'pasture', 'maps': 'colour'},
    'oak': {'tris': 6000, 'texture': 1024, 'size': 13, 'axis': 2, 'yaw': 0, 'glow': 0.14, 'out': 'pasture', 'maps': 'colour'},
    'poplar': {'tris': 2400, 'texture': 512, 'size': 14, 'axis': 2, 'yaw': 0, 'glow': 0.14, 'out': 'pasture', 'maps': 'colour'},
    'scarecrow': {'tris': 2500, 'texture': 512, 'size': 3.4, 'axis': 2, 'yaw': 0, 'glow': 0.22, 'out': 'pasture', 'maps': 'colour'},
    'hay-bale': {'tris': 800, 'texture': 512, 'size': 1.7, 'axis': 2, 'yaw': 0, 'glow': 0.2, 'out': 'pasture', 'maps': 'colour'},
    'power-pole': {'tris': 1500, 'texture': 512, 'size': 8, 'axis': 2, 'yaw': -40, 'glow': 0.2, 'lamps': 1.0, 'out': 'pasture', 'maps': 'colour', 'origin': 'foot'},
}
ONLY = sys.argv[sys.argv.index('--') + 2:] if '--' in sys.argv else []


def jobs():
    return {name: job for name, job in JOBS.items() if not ONLY or name in ONLY}


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def bounds(objects):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objects:
        for corner in o.bound_box:
            p = o.matrix_world @ Vector(corner)
            lo = Vector((min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)))
            hi = Vector((max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)))
    return lo, hi


def triangles(objects):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects)


def report(label):
    objs = meshes()
    lo, hi = bounds(objs)
    size = hi - lo
    print(f'[{label}] meshes={len(objs)} tris={triangles(objs)} size=({size.x:.3f}, {size.y:.3f}, {size.z:.3f}) min=({lo.x:.3f}, {lo.y:.3f}, {lo.z:.3f})')
    for image in bpy.data.images:
        if image.size[0]:
            print(f'[{label}]   image {image.name} {image.size[0]}x{image.size[1]}')
    for o in objs:
        print(f'[{label}]   mesh {o.name} materials={[m.name for m in o.data.materials if m]}')


def render(name, tag):
    os.makedirs(PREVIEW, exist_ok=True)
    scene = bpy.context.scene
    objs = meshes()
    lo, hi = bounds(objs)
    centre = (lo + hi) / 2
    reach = max((hi - lo).length, 0.01)
    try:
        scene.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as error:
        print('render engine:', error)
    shading = scene.display.shading
    shading.light = 'STUDIO'
    shading.color_type = 'TEXTURE'
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    scene.world = world
    camera_data = bpy.data.cameras.new('cam')
    camera = bpy.data.objects.new('cam', camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    # front = seen from Blender -Y, which is glTF +Z: the side the scene treats as the model's face
    views = {'front': Vector((0, -1, 0.15)), 'side': Vector((1, 0, 0.15)), 'quarter': Vector((0.7, -0.7, 0.45)), 'back': Vector((0, 1, 0.15))}
    for view, direction in views.items():
        direction = direction.normalized()
        camera.location = centre + direction * reach * 1.6
        camera.rotation_euler = (centre - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(PREVIEW, f'{name}-{tag}-{view}.png')
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera)


def load(name):
    clear()
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAW, name + '.glb'))


def inspect():
    for name in jobs():
        load(name)
        report(name + ' raw')
        render(name, 'raw')


def build():
    for name, job in jobs().items():
        out = os.path.join(ROOT, 'models', job.get('out', 'signals'))
        os.makedirs(out, exist_ok=True)
        load(name)
        objs = meshes()
        # one mesh, transforms applied
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        mesh = bpy.context.view_layer.objects.active
        bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
        for o in list(bpy.context.scene.objects):
            if o != mesh:
                bpy.data.objects.remove(o)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        have = triangles([mesh])
        if have > job['tris']:
            modifier = mesh.modifiers.new('decimate', 'DECIMATE')
            modifier.ratio = job['tris'] / have
            bpy.ops.object.modifier_apply(modifier=modifier.name)
            bpy.ops.object.shade_smooth()

        if job['yaw']:
            # an imported model turns by its quaternion: its Euler angles are ignored until it is told to use them
            mesh.rotation_mode = 'XYZ'
            mesh.rotation_euler = (0, 0, math.radians(job['yaw']))
            bpy.ops.object.transform_apply(rotation=True)
        lo, hi = bounds([mesh])
        scale = job['size'] / max((hi - lo)[job['axis']], 1e-6)
        mesh.scale = (scale, scale, scale)
        bpy.ops.object.transform_apply(scale=True)
        lo, hi = bounds([mesh])
        middle = ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2)
        if job.get('origin') == 'foot':
            # a pole with an arm: the origin goes under what stands on the ground, not under the middle of the whole
            foot = [v.co for v in mesh.data.vertices if v.co.z < lo.z + (hi.z - lo.z) * 0.06]
            middle = (sum(c.x for c in foot) / len(foot), sum(c.y for c in foot) / len(foot))
        mesh.location = (-middle[0], -middle[1], -lo.z)
        bpy.ops.object.transform_apply(location=True)
        mesh.name = name

        # the colour map keeps the full budget, the maps that only shape the shading get half
        colour = set()
        for material in mesh.data.materials:
            if not material or not material.node_tree:
                continue
            shader = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not shader:
                continue
            base = shader.inputs['Base Color']
            source = base.links[0].from_node if base.links else None
            if job.get('maps') == 'colour':
                # the colour map alone: matt, no metal, and the surface's own normals
                for input_name, value in (('Normal', None), ('Metallic', 0.0), ('Roughness', 0.92)):
                    socket = shader.inputs[input_name]
                    for link in list(socket.links):
                        material.node_tree.links.remove(link)
                    if value is not None:
                        socket.default_value = value
            if source and source.type == 'TEX_IMAGE' and source.image:
                colour.add(source.image.name)
                if job['glow'] > 0 and not job.get('lamps'):
                    material.node_tree.links.new(source.outputs['Color'], shader.inputs['Emission Color'])
                    shader.inputs['Emission Strength'].default_value = job['glow']
        if job.get('maps') == 'colour':
            for image in list(bpy.data.images):
                if image.name not in colour and image.users <= 1:
                    bpy.data.images.remove(image)
        for image in bpy.data.images:
            edge = max(image.size[0], image.size[1])
            limit = job['texture'] if image.name in colour else job['texture'] // 2
            if edge > limit:
                k = limit / edge
                image.scale(max(1, round(image.size[0] * k)), max(1, round(image.size[1] * k)))
        if job.get('lamps'):
            # what the model gives off: a little of its own colour everywhere, and the lit parts of the picture
            # (bright and warm: a window with a lamp behind it, a headlight, a bulb) at `lamps` times their colour
            import numpy
            for material in mesh.data.materials:
                shader = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if material and material.node_tree else None
                base = shader.inputs['Base Color'] if shader else None
                source = base.links[0].from_node if base and base.links else None
                if not source or source.type != 'TEX_IMAGE' or not source.image:
                    continue
                w, h = source.image.size
                pixels = numpy.empty(w * h * 4, dtype=numpy.float32)
                source.image.pixels.foreach_get(pixels)
                pixels = pixels.reshape(h, w, 4)
                r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
                ramp = lambda lo, hi, x: numpy.clip((x - lo) / (hi - lo), 0, 1)
                lit = ramp(0.45, 0.8, (r + g) / 2) * ramp(0.04, 0.22, (r + g) / 2 - b)
                given = pixels.copy()
                given[..., :3] = numpy.clip(pixels[..., :3] * (job['glow'] + job['lamps'] * lit[..., None]), 0, 1)
                given[..., 3] = 1
                half = max(1, w // 2), max(1, h // 2)
                emit = bpy.data.images.new(name + '-lamps', w, h, alpha=False)
                emit.pixels.foreach_set(given.reshape(-1))
                emit.scale(*half)
                node = material.node_tree.nodes.new('ShaderNodeTexImage')
                node.image = emit
                material.node_tree.links.new(node.outputs['Color'], shader.inputs['Emission Color'])
                shader.inputs['Emission Strength'].default_value = 1.0
                print(f'[{name} built]   lamps: {float(lit.mean()) * 100:.1f}% of the picture is lit')

        target = os.path.join(out, name + '.glb')
        bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=82, export_apply=True, export_animations=False, export_yup=True)
        report(name + ' built')
        print(f'[{name} built] {os.path.getsize(target)} bytes -> {target}')
        render(name, 'built')


if __name__ == '__main__':
    command = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'inspect'
    {'inspect': inspect, 'build': build}[command]()
