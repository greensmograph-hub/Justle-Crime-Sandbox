"""
Turns the PSX bicycle made by Sulphur Matrix (see tools/models/README.md) into src/render/bicycleData.ts.

    mkdir /tmp/bike && unzip tools/models/PSX_Bike.zip -d /tmp/bike
    python3 tools/build-bicycle.py /tmp/bike          needs numpy, Pillow and Blender's bpy module (pip install bpy)

Whatever moves is kept apart: the frame, the saddle, the fork with the bars, one wheel, the cranks and one pedal. The atlas has
three patches (paint, rubber, metal). Each corner keeps which patch it lies on and how bright the picture is there, so the
game can paint a bicycle any color without a texture of its own.
"""
import base64, json, os, sys, zlib
import bpy, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = sys.argv[1]
SCALE = 0.33      # the model's wheels are 2 across, which makes them 66 cm
UNIT = 4000       # steps in a metre
MIDDLE = np.array([0, 0, 2.0]); CRANK = np.array([0, 0.79, 1.965])
bpy.ops.wm.open_mainfile(filepath=os.path.join(SRC, 'Bicycle.blend'))
atlas = np.asarray(Image.open(os.path.join(SRC, 'Textures/BikeAtlas.png')).convert('RGB')).astype(np.float32).mean(2)
PAINT, RUBBER, METAL = 0, 1, 2
patch = {PAINT: atlas[:64, :64], RUBBER: atlas[:64, 64:], METAL: atlas[64:, :64]}

def islands(name):
    """Every loose part of an object: triangles as (corners in game space, uv). Blender's y is ahead and z is up; the game faces -z."""
    o = bpy.data.objects[name]; me = o.data; root = list(range(len(me.vertices)))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for e in me.edges: root[find(e.vertices[0])] = find(e.vertices[1])
    me.calc_loop_triangles(); uv = me.uv_layers[0].data; at = [o.matrix_world @ v.co for v in me.vertices]; flip = o.matrix_world.determinant() < 0; out = {}
    for t in me.loop_triangles:
        P = np.array([[at[i].x, at[i].z, -at[i].y] for i in t.vertices]); U = np.array([uv[l].uv[:] for l in t.loops])
        if flip: P, U = P[::-1], U[::-1]
        out.setdefault(find(t.vertices[0]), []).append((P, U))
    return list(out.values())
centre = lambda tris: (np.concatenate([p for p, _ in tris]).min(0) + np.concatenate([p for p, _ in tris]).max(0)) / 2

blob = bytearray(); pieces = {}
def pack(name, parts, about, size=SCALE):
    seen, vert, idx = {}, [], []
    for P, U in (t for part in parts for t in part):
        Q = (P - about) * size; n = np.cross(Q[1] - Q[0], Q[2] - Q[0]); l = np.linalg.norm(n)
        if l < 1e-9: continue
        n /= l; light = 1 if n[1] > .5 else .9 + .1 * n[1] if n[1] > -.4 else .6; light -= .08 * abs(n[2]) if abs(n[1]) < .5 else 0
        u, v = U.mean(0) % 1; mat = RUBBER if u > .5 else PAINT if v > .5 else METAL; ids = []
        for q, (a, b) in zip(Q, U):
            pic = patch[mat]; x, y = int((a % .5) * 128) % 64, int(((1 - b) % .5) * 128) % 64
            near = pic[np.ix_([(y + d) % 64 for d in (-1, 0, 1)], [(x + d) % 64 for d in (-1, 0, 1)])].mean() / pic.mean()
            k = (*(int(round(c * UNIT)) for c in q), int(np.clip(light * (.55 + .45 * near) * 220, 0, 255)), mat)
            if k not in seen: seen[k] = len(vert); vert.append(k)
            ids.append(seen[k])
        if len(set(ids)) == 3: idx += ids
    V = np.array(vert, np.int64); start = len(blob)
    for c in range(3): blob.extend(np.diff(V[:, c], prepend=0).astype('<i2').tobytes())
    blob.extend(np.diff(np.array(idx), prepend=0).astype('<i2').tobytes()); blob.extend(V[:, 3].astype(np.uint8).tobytes()); blob.extend(V[:, 4].astype(np.uint8).tobytes())
    if len(blob) % 2: blob.append(0)
    pieces[name] = [start, len(V), len(idx)]; print(f'{name:8} {len(idx) // 3} triangles')

body = islands('TopBar'); saddle = max(body, key=lambda p: centre(p)[1]); steer = islands('FrontWheel')
pedals = islands('Pedals'); blocks = sorted(pedals, key=len)[:2]; arms = [p for p in pedals if not any(p is b for b in blocks)]
hub = lambda z: np.array([0, 1.072, z])
pack('frame', [p for p in body if p is not saddle] + islands('Chain'), MIDDLE)
pack('saddle', [saddle], MIDDLE); pack('fork', steer, hub(0))
pack('wheel', islands('FrontWheel.001') + [p for p in islands('BackWheel') if len(p) < 20], hub(0), 1.0)
pack('crank', arms, CRANK); pack('pedal', [blocks[0]], centre(blocks[0]))

m = lambda v: round(float(v), 4)
every = np.concatenate([p for n in ('TopBar', 'FrontWheel', 'FrontWheel.001', 'BackWheel', 'Pedals') for part in islands(n) for p, _ in part]) * SCALE
off = [(centre(b) - CRANK) * SCALE for b in blocks]; right = max(off, key=lambda c: c[0])
meta = dict(pieces=pieces, unit=UNIT, r=m(1.0 * SCALE), axle=m(1.072 * SCALE), front=m(MIDDLE[2] * SCALE), back=m(2 * SCALE), len=m(every[:, 2].max() - every[:, 2].min()), wide=m(every[:, 0].max() - every[:, 0].min()), tall=m(every[:, 1].max()),
    crank=[m(CRANK[1] * SCALE), m((CRANK[2] - 2) * SCALE)], arm=m(np.hypot(right[1], right[2])), at=m(np.arctan2(right[1], -right[2])), out=m(right[0]),
    saddle=[m(np.concatenate([p for p, _ in saddle])[:, 1].max() * SCALE), m((centre(saddle)[2] - 2) * SCALE)])
z = zlib.compressobj(9, zlib.DEFLATED, -15); data = z.compress(bytes(blob)) + z.flush()
with open(os.path.join(HERE, '../src/render/bicycleData.ts'), 'w') as out:
    out.write('// Made by tools/build-bicycle.py from tools/models/PSX_Bike.zip, a bicycle by Sulphur Matrix. Do not edit by hand.\n')
    out.write(f'export const BICYCLE = {json.dumps(meta, separators=(",", ":"))};\n/** Every piece, deflated. */\nexport const BICYCLE_DATA = \'{base64.b64encode(data).decode()}\';\n')
print({k: v for k, v in meta.items() if k != 'pieces'}); print(len(blob), '->', len(data), 'bytes')
