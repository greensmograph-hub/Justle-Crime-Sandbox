"""
Turns the three PSX motorcycle models made by ATR0CITY, supplied by the game's owner, into src/render/bikeData.ts.

    python3 tools/build-bikes.py <folder holding the three Psx_..._Motorcycle folders>     needs numpy and Pillow

The meshes are packed the way build-cars.py packs cars. Wheels are kept apart so they turn, and a side stand so it shows only
when the bike is parked. The 256px skins are halved to the 128px the car skins use, so both fit one texture.
"""
import base64, colorsys, io, json, os, struct, sys, zlib
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BIKES = sys.argv[1]
def at(name, *rest): return os.path.join(BIKES, 'Psx_' + '_'.join(w.capitalize() for w in name.split('_')), *rest)

def glb(path):
    """Every mesh of a binary glTF file as (node name, corners, uv, triangles), in the file's own space."""
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); base = 20 + n + 8
    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        assert v.get('byteStride', 0) in (0, k * np.dtype(t).itemsize)
        return np.frombuffer(d, t, a['count'] * k, base + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], k)
    out = []
    def walk(i, at):
        node = j['nodes'][i]; assert 'rotation' not in node and 'scale' not in node; at = at + np.array(node.get('translation', [0, 0, 0]))
        for p in j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
            out.append((node['name'], read(p['attributes']['POSITION']) + at, read(p['attributes']['TEXCOORD_0']), read(p['indices']).reshape(-1, 3)))
        for c in node.get('children', []): walk(c, at)
    for i in j['scenes'][j.get('scene', 0)]['nodes']: walk(i, np.zeros(3))
    v = j['bufferViews'][j['images'][0]['bufferView']]; o = base + v.get('byteOffset', 0)
    return out, Image.open(io.BytesIO(d[o:o + v['byteLength']])).convert('RGB')

blob = bytearray()
def upright(meshes):
    """
    The models are posed leaning on a side stand, which tips the axles: a wheel spun about a level axle then wobbles. Stands the
    bike straight up, going by how far the front wheel leans, and sets its tyres back on the ground.
    """
    of = lambda all, p: np.concatenate([m[1] for m in all if m[0].startswith(p)])
    w = of(meshes, 'wheel_front'); w = np.unique(w.round(4), axis=0); axle = np.linalg.eigh(np.cov(w.T))[1][:, 0]; axle *= np.sign(axle[0])
    s, c = -axle[1], np.hypot(axle[0], axle[2]); turn = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    meshes = [(n, P @ turn.T, U, T) for n, P, U, T in meshes]
    w = of(meshes, 'wheel_front'); drop = (w[:, 1].max() - w[:, 1].min()) / 2 - (w[:, 1].max() + w[:, 1].min()) / 2
    return [(n, P + [0, drop, 0], U, T) for n, P, U, T in meshes]

def stand_to_the_left(meshes):
    """
    The 80s bike has its side stand built into the body, on the right. The game leans a parked bike to the left, so the stand is
    taken out of the body as its own piece (it shows only while parked, like the others) and mirrored across.
    """
    if any(n.startswith('side_stand') for n, *_ in meshes): return meshes
    mid = next((P[:, 0].min() + P[:, 0].max()) / 2 for n, P, _, _ in meshes if n.startswith('wheel_front'))
    out = []
    for name, P, U, T in meshes:
        if name.startswith('wheel_'): out.append((name, P, U, T)); continue
        same = {}; at = [same.setdefault(tuple(v), len(same)) for v in P.round(3)]; up = list(range(len(same)))
        def root(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for t in T:
            for i in t[1:]: up[root(at[i])] = root(at[t[0]])
        of = np.array([root(at[t[0]]) for t in T])
        foot = [g for g in set(of) if P[T[of == g].ravel(), 1].min() < .1 and P[T[of == g].ravel(), 0].max() < mid]
        stand = np.isin(of, foot)
        out.append((name, P, U, T[~stand]))
        if stand.any(): out.append(('side_stand', P * [-1, 1, 1] + [2 * mid, 0, 0], U, T[stand][:, ::-1]))
    return out

def pack(meshes, move=(0, 0, 0), size=1.0, even=False):
    """
    Positions in 1/2000 m after turning the bike to face -z, and light baked from the way a face points (as build-cars.py).
    A wheel turns, so its light is the same all round, or a dark side would go round with it.
    """
    seen, vert, idx = {}, [], []
    for _, P, U, T in meshes:
        Q = (P * [-1, 1, -1] - move) / size
        for t in T:
            a, b, c = Q[t]; n = np.cross(b - a, c - a); l = np.linalg.norm(n); n = n / l if l else n
            light = 1 if n[1] > .5 else .9 + .1 * n[1] if n[1] > -.4 else .55; light -= .06 * abs(n[2]) if abs(n[1]) < .5 else 0; light = .88 if even else light; ids = []
            for i in t:
                q = (*(int(round(x * 2000)) for x in Q[i]), *(min(65535, max(0, int(round(x * 65535)))) for x in U[i]), int(round(light * 255)))
                if q not in seen: seen[q] = len(vert); vert.append(q)
                ids.append(seen[q])
            if len(set(ids)) == 3: idx += ids
    V = np.array(vert, np.int64); start = len(blob)
    for c in range(5): blob.extend(np.diff(V[:, c], prepend=0).astype('<i4').astype('<i2').tobytes())
    blob.extend(V[:, 5].astype(np.uint8).tobytes())
    if len(blob) % 2: blob.append(0)
    blob.extend(np.diff(np.array(idx), prepend=0).astype('<i2').tobytes())
    return [start, len(V), len(idx)]

pictures, palettes, layers = bytearray(), bytearray(), []
def skin(im):
    q = im.resize((128, 128), Image.NEAREST).quantize(48, method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.zeros((48, 3), np.uint8); own = np.array(q.getpalette()[:48 * 3], np.uint8).reshape(-1, 3); pal[:len(own)] = own
    layers.append([len(pictures) // (128 * 128), len(palettes)]); pictures.extend(q.tobytes()); palettes.extend(pal.tobytes())
    return len(layers) - 1

def repaint(im, hue):
    """The red paint of the 80s bike in another colour. Its one skin has no others."""
    a = np.array(im).astype(np.float32) / 255; out = a.copy()
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; paint = (r > g * 1.6) & (r > b * 1.6) & (r > .2)
    for y, x in zip(*np.nonzero(paint)):
        _, l, s = colorsys.rgb_to_hls(*a[y, x]); out[y, x] = colorsys.hls_to_rgb(hue, l, s * .8)
    return Image.fromarray((out * 255).round().astype(np.uint8))

kinds = {}
def add(kind, name, variants, head, tail, seat):
    meshes, tex = glb(at(name, f'psx_{name}.glb')); meshes = stand_to_the_left(upright(meshes))
    of = lambda p: [m for m in meshes if m[0].startswith(p)]
    front, rear = of('wheel_front'), of('wheel_rear'); assert front and rear
    hub = lambda w: (lambda P: (P.min(0) + P.max(0)) / 2)(np.concatenate([m[1] for m in w]))
    f, b = hub(front) * [-1, 1, -1], hub(rear) * [-1, 1, -1]
    mid = np.array([f[0], 0, (f[2] + b[2]) / 2]); r = float(f[1]); assert f[2] < b[2]
    stand = of('side_stand'); body = [m for m in meshes if not m[0].startswith(('wheel_', 'side_stand'))]
    P = np.concatenate([m[1] for m in body + front + rear]) * [-1, 1, -1] - mid; lo, hi = P.min(0), P.max(0)
    skins = [skin(tex)] + [skin(repaint(tex, v) if isinstance(v, float) else Image.open(at(name, 'textures', f'psx_{name}_diffuse_{v}.png')).convert('RGB')) for v in variants]
    wheel = pack(front, move=hub(front) * [-1, 1, -1], size=r, even=True)
    m = lambda v: round(float(v), 3)
    kinds[kind] = dict(body=pack(body, mid), inside=None, stand=pack(stand, mid) if stand else None, skins=skins, wheel=wheel,
        len=m(hi[2] - lo[2]), wide=m(hi[0] - lo[0]), tall=m(hi[1]), front=m(mid[2] - f[2]), back=m(b[2] - mid[2]), r=m(r), track=[0, 0], thick=.3,
        head=[0, *head], tail=[0, *tail], bar=None, rear=m(hi[2]), bed=False, cargo=None, parts=[], seat=seat)
    print(f"{kind:10} {sum(len(q[3]) for q in meshes)} triangles, {kinds[kind]['len']} x {kinds[kind]['wide']} x {kinds[kind]['tall']} m, axles {kinds[kind]['front']} {kinds[kind]['back']}, wheel {kinds[kind]['r']}")

# head and tail: height, how far along (negative is forward), width, height. seat: height, and how far back of the middle the rider sits.
add('roadster', '80s_motorcycle', [.6, .36], head=[.86, -.86, .17, .15], tail=[.86, 1.0, .12, .07], seat=[.83, .2])
add('sportbike', 'cyberpunk_sport_motorcycle', ['magenta', 'acid'], head=[.8, -1.0, .24, .09], tail=[1.08, 1.06, .12, .06], seat=[.84, .28])
add('steambike', 'steampunk_steam_motorcycle', ['racing_green', 'mustard'], head=[.93, -.86, .17, .15], tail=[.8, 1.16, .1, .08], seat=[.8, .22])

sizes = len(blob); blob.extend(pictures + palettes)
meta = dict(kinds=kinds, layers=layers, pictures=sizes, palettes=sizes + len(pictures))
z = zlib.compressobj(9, zlib.DEFLATED, -15); data = z.compress(bytes(blob)) + z.flush()
with open(os.path.join(HERE, '../src/render/bikeData.ts'), 'w') as out:
    out.write('// Made by tools/build-bikes.py from the motorcycle models in tools/bikes. Do not edit by hand.\n')
    out.write(f'export const BIKE_META = {json.dumps(meta, separators=(",", ":"))};\n/** Every shape and skin, deflated. */\nexport const BIKE_DATA = \'{base64.b64encode(data).decode()}\';\n')
print(len(layers), 'skins;', len(blob), '->', len(data), 'bytes')
