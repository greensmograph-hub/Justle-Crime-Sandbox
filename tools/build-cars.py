"""
Turns the PSX Style Cars pack (GGBot, CC0, https://ggbot.itch.io/psx-style-cars) into src/render/carData.ts.

    python3 tools/build-cars.py --from-game    rebuild work and street vehicles from the existing carData.ts
    python3 tools/build-cars.py <folder of the unpacked zip>     needs numpy and Pillow

Wheels are lifted out, doors and trunks are cut along the seams painted on the skins, brand badges are painted over, and new
vehicles are kitbashed from the parts. Work is in the pack's own units: +z is the nose, +y is up, wheels stand on 0.
"""
import base64, json, math, os, sys, zlib
import numpy as np
from PIL import Image

PACK, HERE = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
K = 0.73  # pack units to metres
EPS = 1e-5

# ---------- faces: lists of corners (x, y, z, u, v) ----------
def load(path):
    V, U, faces, ids = [], [], [], []
    for line in open(os.path.join(PACK, path)):
        p = line.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': U.append([float(x) for x in p[1:3]])
        elif p[0] == 'f': ids.append([tuple(int(y) - 1 for y in q.split('/')[:2]) for q in p[1:]])
    weld, par = {}, []
    at = [weld.setdefault(tuple(round(c, 3) for c in v), len(weld)) for v in V]; par = list(range(len(weld)))
    def root(a):
        while par[a] != a: a = par[a]
        return a
    for f in ids:
        for i, _ in f[1:]: par[root(at[i])] = root(at[f[0][0]])
    parts = {}
    for f in ids: parts.setdefault(root(at[f[0][0]]), []).append([np.array([*V[i], U[j][0], 1 - U[j][1]]) for i, j in f])
    return list(parts.values())
def normal(f):
    n = np.zeros(3)
    for a, b in zip(f, f[1:] + f[:1]): n += [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]
    l = np.linalg.norm(n); return n / l if l else n
def bounds(faces): P = np.array([p[:3] for f in faces for p in f]); return P.min(0), P.max(0)
def cut(f, d):
    """Splits a convex face where d(corner) changes sign: (the part at or above 0, the part below)."""
    s = [d(p) for p in f]
    if min(s) >= -EPS: return f, None
    if max(s) <= EPS: return None, f
    a, b = [], []
    for i, p in enumerate(f):
        q, sp, sq = f[(i + 1) % len(f)], s[i], s[(i + 1) % len(f)]
        if sp >= -EPS: a.append(p)
        if sp <= EPS: b.append(p)
        if (sp > EPS and sq < -EPS) or (sp < -EPS and sq > EPS): m = p + (q - p) * (sp / (sp - sq)); a.append(m); b.append(m)
    return a if len(a) > 2 else None, b if len(b) > 2 else None
def stamp(faces, axes, outline, want):
    """Cuts a convex outline, given on two axes, out of the faces that `want` accepts. Returns (inside, the rest)."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1])); pts = outline if area > 0 else outline[::-1]; i, j = axes
    inside, rest = [], []
    for f in faces:
        if not want(f, normal(f)): rest.append(f); continue
        for a, b in zip(pts, pts[1:] + pts[:1]):
            if f is None: break
            f, off = cut(f, lambda p: ((b[0] - a[0]) * (p[j] - a[1]) - (b[1] - a[1]) * (p[i] - a[0])) / math.hypot(b[0] - a[0], b[1] - a[1]))
            if off: rest.append(off)
        if f: inside.append(f)
    return inside, rest
def split(faces, axis, at):
    up, down = [], []
    for f in faces:
        a, b = cut(f, lambda p: p[axis] - at)
        if a: up.append(a)
        if b: down.append(b)
    return up, down
def move(faces, x=0, y=0, z=0): return [[p + [x, y, z, 0, 0] for p in f] for f in faces]
def scale(faces, x=1, y=1, z=1): return [[p * [x, y, z, 1, 1] for p in f] for f in faces]
def flat(corners, uv): return [np.array([*c, *uv]) for c in corners]
def box(x0, y0, z0, x1, y1, z1, uv):
    return [flat(c, uv) for c in ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)],
                                  [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)])]
def px(x, y): return ((x + 0.5) / 128, (y + 0.5) / 128)

blob = bytearray()
def pack(faces, at=(0, 0, 0)):
    """Position in 1/8 mm... kept in 1/2000 m, texture place in 1/65535, and light baked from the way a face points. The game faces -z."""
    seen, vert, idx = {}, [], []
    for f in faces:
        n = normal(f); light = 1 if n[1] > .5 else .9 + .1 * n[1] if n[1] > -.4 else .55; light -= .06 * abs(n[2]) if abs(n[1]) < .5 else 0; ids = []
        for p in f:
            q = (round(-(p[0] - at[0]) * K * 2000), round((p[1] - at[1]) * K * 2000), round(-(p[2] - at[2]) * K * 2000), min(65535, max(0, round(p[3] * 65535))), min(65535, max(0, round(p[4] * 65535))), round(light * 255)); ids.append(seen.setdefault(q, len(seen)))
        for i in range(1, len(ids) - 1):
            if len({ids[0], ids[i], ids[i + 1]}) == 3: idx += [ids[0], ids[i], ids[i + 1]]
    V = np.array(list(seen), np.int64).reshape(-1, 6); start = len(blob)
    # Column by column, each as the step from the one before: it squeezes far better.
    for c in range(5): blob.extend(np.diff(V[:, c], prepend=0).astype('<i4').astype('<i2').tobytes())
    blob.extend(V[:, 5].astype(np.uint8).tobytes());
    if len(blob) % 2: blob.append(0)
    blob.extend(np.diff(np.array(idx), prepend=0).astype('<i2').tobytes())
    return [start, len(V), len(idx)]

# ---------- work bodies ----------
# Use the *finished* pickup, van and step van, including their moving parts.
# This last pass also runs on the checked-in game data without the CC0 zip.
# Here dimensions are game metres, with the nose at negative z.
WORK = ('tow', 'boxtruck', 'ambulance', 'armored')

STREET = ('lowrider', 'compact', 'gt', 'minivan', 'hearse', 'trail', 'luxsuv', 'wedge', 'executive', 'roundback')

def variants(data):
    from copy import deepcopy
    kinds = data['kinds']

    def read(mesh):
        start, count, size = mesh
        cols = np.frombuffer(blob, '<i2', 5 * count, start).reshape(5, count).cumsum(1).T
        points = np.column_stack((cols[:, :3] / 2000, (cols[:, 3:] % 65536) / 65535))
        indices = np.frombuffer(blob, '<i2', size, start + 11 * count + count % 2).cumsum()
        return [list(points[t]) for t in indices.reshape(-1, 3)]

    def write(faces):
        return pack(scale(faces, -1 / K, 1 / K, -1 / K))

    def donor(name, base):
        k = kinds[name] = deepcopy(kinds[base])
        return k, read(k['body']) if name == 'boxtruck' else []

    def attach(mesh, extra):
        return [*mesh, -1, *write(extra)]

    def beam(x0, y0, z0, x1, y1, z1, width, uv):
        # A square section following the boom, ram or cable.
        a, b = np.array([x0, y0, z0]), np.array([x1, y1, z1])
        axis = b - a
        u = np.cross(axis, [1, 0, 0])
        u /= np.linalg.norm(u)
        v = np.cross(axis / np.linalg.norm(axis), u)
        return [[np.array([*(a + x * u + y * v + z * axis), *uv]) for x, y, z, _, _ in f]
                for f in box(-width, -width, 0, width, width, 1, uv)]

    def beacon(y, z, width, lens, trim):
        result = box(-width, y, z - .1, width, y + .065, z + .1, trim)
        for side in (-1, 1):
            x = side * (width - .14)
            result += box(x - .14, y + .065, z - .094, x + .14, y + .19, z + .094, lens)
        return result

    # Pickup bed carries an A-frame, a hydraulic lift and a suspended J hook.
    k, f = donor('tow', 'pickup')
    dark, amber, alloy = px(17, 1), px(78, 6), px(37, 3)
    f += beacon(1.466, .32, .54, amber, dark)
    k['bar'] = [.4, 1.60, .32]
    f += box(-.65, .626, .73, .65, 1.02, 1.08, dark)
    for side in (-1, 1):
        f += beam(side * .54, .96, .87, side * .1, 1.52, .92, .074, amber)
    f += beam(0, 1.43, .82, 0, 2.13, 2.25, .094, dark)
    f += beam(0, 1.85, 1.68, 0, 2.15, 2.31, .068, amber)
    f += beam(0, .635, 1.37, 0, 1.78, 1.61, .044, alloy)
    f += beam(0, .635, 1.37, 0, 1.31, 1.51, .069, dark)
    f += box(-.112, 2.02, 2.18, .112, 2.218, 2.35, amber)
    f += beam(0, 2.06, 2.295, 0, 1.55, 2.295, .016, dark)
    f += box(-.066, 1.47, 2.23, .066, 1.61, 2.35, amber)
    for y, z, Y, Z in [(1.48, 2.295, 1.33, 2.295), (1.33, 2.295, 1.29, 2.16), (1.29, 2.16, 1.39, 2.13)]:
        f += beam(0, y, z, 0, Y, Z, .028, dark)
    k.update(body=attach(k['body'], f), tall=2.218, cargo=[.628, 1.57, 2.184])

    # Keep the van's side sliders and rear leaves clear of the raised cap.
    k, f = donor('ambulance', 'van')
    k['skins'] = [13, 11, 14, 12]
    red, white, paint = px(95, 33), px(85, 31), px(78, 103)
    for y, Y, w, W, front, nose, rear, end, uv in [
        (1.91, 2.08, .855, .884, -.86, -.84, 1.98, 2.01, paint),
        (2.08, 2.205, .884, .884, -.84, -.76, 2.01, 2.01, red),
        (2.205, 2.43, .884, .805, -.76, -.48, 2.01, 1.94, paint)]:
        for face in box(-w, y, front, w, Y, rear, uv)[:4]:
            for p in face:
                if p[1] == Y:
                    p[0] *= W / w
                    p[2] = nose if p[2] == front else end
            f.append(face)
    f.append(box(-.805, 2.4, -.48, .805, 2.43, 1.94, paint)[4])
    f += beacon(2.43, -.285, .72, red, px(18, 0))
    f += box(-.43, 2.495, -.375, .43, 2.59, -.195, white)
    for side in (-1, 1):
        x = .678 * side
        f += box(x - .112, 2.25, 1.94, x + .112, 2.36, 2.028, red)
        stripe = box(.952, .994, 1.057, 1.049, 1.13, 2.093, red)
        f += stripe if side > 0 else [face[::-1] for face in scale(stripe, -1)]
        # Stripe on each moving side door, in its own hinge frame.
        for part in k['parts']:
            if part['side'] != side or 'row' not in part: continue
            extra = box(1.011, .994, .046, 1.057, 1.13, 1.056, red)
            if side < 0: extra = [face[::-1] for face in scale(extra, -1)]
            part['mesh'] = attach(part['mesh'], move(extra, x=-part['at'][0]))
    k.update(body=attach(k['body'], f), tall=2.62, bar=[.58, 2.56, -.285])

    dark, silver, paint, amber = px(18, 0), px(19, 10), px(45, 85), px(97, 4)
    # Cut the step van behind the doors and above the wheel arches. Keep
    # the original sill, wheel wells, tail lamps and both bumper ends.
    k, f = donor('boxtruck', 'truck')
    upper, lower = split(f, 1, .91)
    _, cab = split(upper, 2, -.185)
    f = lower + cab + box(-.955, .89, -.19, .955, 2.319, -.135, paint)
    k['parts'] = k['parts'][:2]
    for p in k['parts']: p['kind'] = 'door'
    f += box(-1.063, .902, -.04, 1.063, 1.00, 2.621, dark)
    f += box(-1.065, 1, -.04, 1.065, 2.884, .025, paint)
    f += box(-1.072, 2.884, -.05, 1.072, 2.97, 2.63, silver)
    for side in (-1, 1):
        x = side * 1.026
        f += box(x - .04, 1, .025, x + .04, 2.884, 2.61, paint)
        for a in [.06, .69, 1.32, 1.95, 2.566]:
            f += box(x - .052, 1, a, x + .052, 2.884, a + .044, silver)[:4]
        f += box(x - .125, 1, 2.61, x + .04, 2.884, 2.646, silver)
        f += box(x - .12, 2.76, 2.646, x + .01, 2.84, 2.655, amber)
    # Five rigid shutter sections ride up and then along the inside ceiling.
    for i in range(5):
        slat = box(-.9, 0, -.028, .9, .36, 0, paint)
        slat += box(-.899, 0, 0, .899, .018, .009, silver)
        if not i: slat += box(-.19, .095, 0, .19, .145, .045, dark)
        k['parts'].append(dict(kind='roll', side=0, at=[0, round(1 + i * .36, 3), 2.617],
                               travel=round((5 - i) * .36, 3), mesh=write(slat)))
    f += box(-.902, 2.8, 2.61, .902, 2.884, 2.648, dark)
    # Close the old rear doorway under the raised load floor.
    f += box(-.514, .712, 2.564, .514, .902, 2.608, silver)
    k.update(body=write(f), wide=2.156, tall=2.97, cargo=[1, .09, 2.51], skins=[21, 22, 24])

    # Step van with armoured skirts, narrow observation slots, raised
    # reinforced roof, heavy hinged doors and external locking bars.
    k, f = donor('armored', 'truck')
    k['skins'] = [24, 22, 21]
    f += box(-.88, 2.30, -1.28, .88, 2.425, 2.56, dark)
    f += box(-.77, 2.425, -.88, .77, 2.51, 2.36, paint)
    f += box(-.876, .39, -2.368, .876, .71, -2.265, dark)
    # Two sloped armour brows leave only the centre of the windshield.
    for low, high in [(1.435, 1.696), (1.998, 2.303)]:
        for face in box(-.872, low, -1.62, .872, high, -1.555, paint):
            for point in face: point[2] += (point[1] - 1.4065) * .292
            f.append(face)
    for x in [-.44, .44]: f += box(x - .05, .48, -2.386, x + .05, 1.08, -2.12, silver)
    for side in (-1, 1):
        x = side * .987
        f += box(x - .046, .896, -.242, x + .046, 2.22, 2.55, paint)
        f += box(x - .06, 1.30, -.242, x + .06, 1.412, 2.55, silver)
        for z in [-.22, .52, 1.28, 2.03, 2.47]:
            f += box(x - .055, .9, z, x + .055, 2.235, z + .055, dark)
    for p in k['parts']:
        if 'row' in p:
            p['kind'] = 'door'
            armor = box(-.02, .55, .025, .08, 1.67, .724, paint)
            armor += box(-.02, 1.92, .025, .08, 2.11, .724, dark)
            armor += box(.08, 1.30, .025, .095, 1.412, .724, silver)
        else:
            armor = box(.005, .733, -.01, .508, 2.11, .058, paint)
            armor += box(.385, .822, .058, .43, 2.012, .105, silver)
            for y in [1.02, 1.77]: armor += box(.01, y, .058, .128, y + .11, .091, dark)
        if (p['side'] < 0) == ('row' in p): armor = [face[::-1] for face in scale(armor, -1)]
        p['mesh'] = attach(p['mesh'], armor)
    k.update(body=attach(k['body'], f), tall=2.51, wide=2.094, len=5.136)
    # Variants are rebuilt after the crate, including these extra palettes.
    layers = data['layers']
    layers[:] = [layer for layer in layers if data['palettes'] + layer[1] < data['crate'][0]]

    def palette(layer):
        at = data['palettes'] + layers[layer][1]
        return np.frombuffer(blob, np.uint8, 144, at).reshape(48, 3).copy()

    def tint(pic, base, alternate, rgb):
        # Only recolor palette entries that change across factory paints.
        colors = palette(base)
        paint = np.max(abs(colors.astype(int) - palette(alternate)), axis=1) > 22
        intensity = colors[paint].max(1) / colors[paint].max(1).mean()
        colors[paint] = np.clip(intensity[:, None] * rgb, 0, 255)
        layers.append([pic, len(blob) - data['palettes']])
        blob.extend(colors.tobytes())
        return len(layers) - 1

    # Retain the donor UVs. Refinish the chrome bumpers and cut five
    # spokes directly into the original wheel drawing at its native size.
    size = 128 * 128
    source = data['pictures'] + layers[15][0] * size
    art = np.frombuffer(blob, np.uint8, size, source).reshape(128, 128).copy()
    paint = art[63, 70]
    art[:20, 41:101] = paint
    art[120:127, 34:85] = paint
    window = art[76:109, 40:102]
    window[palette(15)[window].min(2) > 85] = art[1, 17]
    arch = art[110:127]
    arch[palette(15)[arch].min(2) > 95] = paint
    y, x = np.mgrid[:128, :128] - 20.5
    radius = np.hypot(x, y)
    rim = radius < 11
    art[rim] = art[1, 17]
    spoke = np.abs(np.sin(2.5 * np.arctan2(x, y))) * radius < 4.3
    art[rim & (spoke | (radius > 9.6) | (radius < 3))] = art[3, 37]
    art[radius < 1.6] = art[9, 37]
    # Pictures are addressed by whole 128x128 layers from the pack origin.
    blob.extend(bytes((data['pictures'] - len(blob)) % size))
    pic = (len(blob) - data['pictures']) // size
    blob.extend(art.tobytes())
    red_gt = tint(pic, 15, 31, [150, 14, 23])
    black_gt = tint(pic, 15, 31, [27, 28, 33])
    coach_black = tint(layers[3][0], 3, 4, [24, 25, 30])

    # STREET MODELS
    # Street cars retain the donor's indexed mesh, shades and 128px skin.
    # Store only the changes to its three position columns (half mm).
    # Work in body space even for doors, then return to each hinge frame.
    def fit(name, base, *, width=1, lift=0, roof=1, rake=0, length=1, radius=None, colors=None, tail=0, contour=None):
        k = kinds[name] = deepcopy(kinds[base])
        def shape(x, y, z):
            high = max(0, y - .93)
            # Change the overhang behind the wheel well. The hub stays put.
            overhang = tail * min(1, max(0, (z - 1.5) / .5))
            return (x * width, y + lift + high * (roof - 1), z * length + high * rake - overhang)

        def change(mesh, at=(0, 0, 0)):
            start, n, _ = mesh
            old = np.frombuffer(blob, '<i2', 3 * n, start).reshape(3, n).cumsum(1).T
            # Contoured bodies and cabins use vehicle space. Only hinged
            # pieces need their transformed origin subtracted again.
            pivot = 0 if contour and not any(at) else np.round(shape(*at), 3)
            moved = np.array([shape(*point) for point in old / 2000 + at])
            if contour:
                moved = np.array([contour(*point) for point in moved])
            offset = len(blob)
            blob.extend((np.rint((moved - pivot) * 2000) - old).T.astype('<i2').tobytes())
            return [*mesh, offset]

        for key in ('body', 'inside'):
            k[key] = change(k[key])
        for part in k['parts']:
            part['mesh'] = change(part['mesh'], part['at'])
            part['at'] = [round(v, 3) for v in shape(*part['at'])]
            if 'row' in part:
                part['z'] = round(part['z'] * length, 3)
                part['travel'] = round(part['travel'] * length, 3)
        for key in ('head', 'tail'):
            x, y, z, w, h = k[key]
            k[key] = [round(v, 3) for v in (*shape(x, y, z), w * width, h)]
        for key in ('len', 'front', 'back', 'rear'): k[key] = round(k[key] * length, 3)
        k['rear'] = round(k['rear'] - tail, 3)
        k['len'] = round(k['len'] - tail, 3)
        k['wide'] = round(k['wide'] * width, 3)
        k['tall'] = round(shape(0, k['tall'], 0)[1], 3)
        k['track'] = [round(x * width, 3) for x in k['track']]
        k['r'] = radius or k['r']
        y, front, back = k['cargo']
        k['cargo'] = [round(y + lift, 3), round(front * length, 3), round(back * length - tail, 3)]
        if colors: k['skins'] = colors
        return k

    def trim(k, faces):
        k['body'].extend(write(faces))
        k['tall'] = max(k['tall'], round(float(bounds(faces)[1][1]), 3))

    def on_door(part, faces):
        part['mesh'].extend(write(move(faces, *-np.array(part['at']))))

    def slope(x, y, z, X, Y, Z, inset, setback, uv):
        faces = box(x, y, z, X, Y, Z, uv)
        for face in faces:
            for p in face:
                if p[1] == Y:
                    p[0] += inset if p[0] == x else -inset
                    if p[2] == z: p[2] += setback
        return faces

    # A lowered four-door with paired bright strips and narrow whitewalls.
    black, chrome, ivory, coat = px(17, 1), px(37, 9), px(37, 3), px(70, 63)
    k = fit('lowrider', 'cruiser', lift=-.085, roof=.87, radius=.323, colors=[16, 15, 17, 31])
    wheel = read(data['wheels']['5'])
    for side in [-1, 1]:
        def edge(i, r):
            a = i * math.pi / 6
            return [side * .318, math.cos(a) * r, math.sin(a) * r]
        for i in range(12):
            face = flat([edge(i, .71), edge(i, .85), edge(i + 1, .85), edge(i + 1, .71)], ivory)
            wheel.append(face if side > 0 else face[::-1])
    data['wheels']['105'] = write(wheel)
    k['wheel'] = 105
    f = box(-.88, .226, -2.721, .88, .31, -2.627, chrome)
    for side in [-1, 1]:
        x = side * .844
        f += box(x - .047, .187, -1.19, x + .047, .253, .89, chrome)
        f += box(x - .034, .254, -1.18, x + .034, .288, .88, ivory)
        f += box(x - .03, .265, 2.32, x + .03, .335, 2.64, chrome)
    trim(k, f)

    # Compact hatch with a shallow bonnet scoop and a wing carried by the hatch.
    k = fit('compact', 'hatch', width=1.05, lift=-.046, roof=.87, rake=.12, radius=.325, colors=[10, 9, 8])
    data['wheels']['103'] = write(scale(read(data['wheels']['3']), x=1.18))
    k.update(wheel=103, thick=.339)
    dark, body, alloy = px(103, 2), px(50, 114), px(103, 9)
    f = slope(-.844, .195, -2.071, .844, .296, -1.79, .047, .044, dark)
    f += slope(-.29, .774, -1.62, .29, 1.015, -1.06, .056, .04, body)
    f += box(-.194, .914, -1.61, .194, .989, -1.565, dark)
    wing = box(-.778, 1.455, 1.481, .778, 1.498, 1.69, body)
    for side in [-1, 1]:
        x = side * .81
        f += box(x - .059, .193, -.87, x + .059, .277, .921, body)
        wing += beam(side * .48, 1.255, 1.462, side * .48, 1.471, 1.58, .029, dark)
        wing += box(side * .77 - .014, 1.418, 1.461, side * .77 + .014, 1.54, 1.71, dark)
    on_door(k['parts'][-1], wing)
    trim(k, f)
    k['tall'] = 1.54

    # Roll the ends of the coupe into the new bumper skins.
    def fastback(x, y, z):
        # Keep clearance above the tires as the shoulder drops.
        if abs(x) > .45 and .4 < y < .8 and (.64 < z < 1.48 or -1.68 < z < -.72):
            y += .055
        if z < -1.9:
            x *= .91
            z = max(z, -2.19 + .18 * x*x)
            y = .24 + (y - .25) * .54
        elif z > 1.8 and y < .76:
            z = min(z, 1.96 - .13 * x*x)
        elif y > 1.1:
            # Short roof crown and a longer, shallower backlight.
            y -= max(0, z - .47) * .29 + .026 * abs(x)
            z -= max(0, z - .53) * .22
        return x, y, z

    k = fit('gt', 'coupe', width=1.087, lift=-.061, roof=.82, rake=.47, length=.98,
            tail=.235, radius=.349, colors=[red_gt, black_gt], contour=fastback)
    # Remove the donor's scoop, pipes and spoiler.
    k['body'][2] -= 6 * 12 * 3
    k['head'] = [.665, .693, -2.098, .333, .09]
    k['tail'] = [.46, .746, 2.039, .868, .087]
    smoke, lamp, ruby = px(17, 1), px(38, 1), px(112, 8)

    def mirror(faces):
        return [face[::-1] for face in scale(faces, -1)]

    def strip(a, b, uv):
        return [flat([p, q, s, r], uv) for p, q, r, s in zip(a, a[1:], b, b[1:])]

    # Half profiles run from the centreline around the corners to the
    # wheel openings. Build the fascia, rolled lip and sloping bonnet.
    chin = [(0,.216,-2.31),(.56,.216,-2.28),(.84,.235,-2.17),(.956,.27,-1.99),(.936,.31,-1.68)]
    belt = [(0,.49,-2.31),(.56,.50,-2.28),(.84,.52,-2.17),(.956,.52,-1.99),(.93,.55,-1.62)]
    nose = [(0,.61,-2.27),(.53,.615,-2.23),(.83,.62,-2.13),(.94,.614,-1.96),(.93,.61,-1.59)]
    hood = [(0,.807,-1.50),(.51,.80,-1.50),(.84,.772,-1.50),(.947,.723,-1.47)]
    cowl = [(0,.965,-.529),(.51,.965,-.529),(.914,.965,-.454),(.974,.815,-.586)]
    f = strip(belt, chin, coat) + strip(nose, belt, coat)
    f += strip(hood, nose, coat) + strip(cowl, hood, coat)
    f += [flat([nose[3], hood[3], nose[4]], coat),
          flat([hood[3], cowl[3], (.95,.739,-1.26)], coat),
          flat([(0,.298,-2.326), (0,.454,-2.326),(.596,.456,-2.298),(.526,.298,-2.305)], black),
          flat([(.673,.332,-2.252),(.71,.413,-2.238),(.858,.42,-2.164),(.827,.34,-2.197)], smoke)]
    # Smoke surround under a flush light lens.
    lens = [(.437,-2.185),(.489,-1.967),(.799,-1.85),(.863,-1.981),(.803,-2.116)]
    def bezel(scale):
        points = []
        for x, z in lens:
            x, z = .66 + (x-.66)*scale, -2.04 + (z+2.04)*scale
            points.append((x,.642 + (z+2.19)*.248 + (1-scale)*.079,z))
        return points
    outer, inner = bezel(1), bezel(.82)
    f.append(flat(outer, smoke))
    f.append(flat(inner, lamp))
    # A recessed duct in each moving door, just clear of the rear arch.
    for door in k['parts'][:2]:
        throat = [(.981,.42,.15),(.99,.582,.335),(.99,.605,.472),(.98,.41,.472)]
        lip = [(.97,.396,.074),(1.013,.627,.31),(1.018,.65,.498),(.992,.372,.498)]
        duct = [flat(throat, smoke)] + strip(lip, throat, coat)
        duct.append(flat([(.988,.48,.27),(.99,.505,.293),(.997,.519,.47),(.997,.494,.47)], black))
        on_door(door, duct if door['side'] > 0 else mirror(duct))
    # The rear valance wraps around a continuous light bar below the lid.
    low = [(0,.243,2.037),(.55,.24,2.017),(.855,.259,1.95),(.947,.319,1.799),(.912,.351,1.47)]
    mid = [(0,.626,2.059),(.55,.626,2.037),(.863,.626,1.99),(.964,.617,1.838),(.949,.549,1.378)]
    high = [(0,.793,1.987),(.55,.793,1.971),(.893,.80,1.955),(.948,.804,1.838),(.968,.716,1.18)]
    f += strip(low, mid, coat) + strip(mid, high, coat)
    f += strip([(0,.635,2.073),(.63,.635,2.05),(.909,.635,1.983)],
               [(0,.805,2.009),(.63,.805,1.989),(.909,.805,1.96)], smoke)
    f += strip([(0,.69,2.069),(.63,.69,2.053),(.904,.69,1.99)],
               [(0,.786,2.018),(.63,.786,2.00),(.904,.786,1.974)], ruby)
    f.append(flat([(0,.315,2.06),(.818,.315,1.997),(.766,.445,2.011),(0,.482,2.079)], black))
    for x in [.565,.715]:
        def pipe(radius, z):
            return [(x+radius*math.cos(a), .312+radius*math.sin(a), z) for a in np.arange(6)*math.pi/2.5]
        f += strip(pipe(.071,1.954)[:3], pipe(.071,2.082)[:3], chrome)
        f += strip(pipe(.071,2.082), pipe(.055,2.086), ivory)
        f.append(flat(pipe(.055,2.086)[:-1], black))
    trim(k, f + mirror(f))
    # A shallow arch attached to the existing trunk lid.
    blade = box(0,1.059,1.69,.802,1.106,1.833,coat)
    for face in blade:
        for p in face:
            if p[0] > .7:
                p[1] -= .059
                p[2] -= .084
    del blade[3]  # mirrored centre seam
    blade += slope(.572,.855,1.567,.738,1.038,1.749,.022,.055,coat)[:4]
    on_door(k['parts'][-1], blade + mirror(blade))

    # Shorten the van pillars and sweep the windshield back.
    k = fit('minivan', 'van', width=.91, lift=-.062, roof=.878, rake=.257, radius=.352, colors=[11, 14, 13, 12])
    dark, finish = px(18, 0), px(70, 106)
    f = slope(-.853, .266, -2.31, .853, .568, -2.026, .024, .086, finish)
    f += box(-.482, .354, -2.302, .482, .453, -2.269, dark)
    for side in [-1, 1]:
        x = side * .899
        f += box(x - .055, .218, -1.14, x + .055, .31, .96, dark)
        f += box(x * .7 - .021, 1.732, -.258, x * .7 + .021, 1.89, 1.827, dark)
    trim(k, f)

    # Lift the estate's own roof rails, crown and backlight together.
    # The liftgate pivot remains in its original frame.
    def coach(x, y, z):
        lift = np.clip((y - 1.04) / .54, 0, 1) * np.clip((z + 1.08) / 1.2, 0, 1)
        return x, y + lift * .15, z + lift * .172

    k = fit('hearse', 'wagon', length=1.119, roof=1.13, colors=[coach_black], contour=coach)
    dark, material, bright = px(110, 0), px(70, 63), px(56, 9)
    f = []
    for side in [-1, 1]:
        door = next(p for p in k['parts'] if p.get('row') == 1 and p['side'] == side)
        # Long smoked windows with a narrow polished sill and gathered
        # curtains below a clear strip of glass. Split at the door seam.
        for start, end, count in [(.025, 1.146, 11), (1.166, 1.945, 8)]:
            panels = box(.748,1.006,start,.837,1.616,end,dark)
            step = (end - start - .106)/count
            glass = px(72,82)
            panels.append(flat([(.843,1.053,start+.038),(.843,1.573,start+.038),
                                (.843,1.573,end-.038),(.843,1.053,end-.038)],glass))
            for j in range(count):
                z = start + .053 + j*step
                h = 1.47 - .116*math.sin(math.pi*(j+.5)/count)
                for offset, uv in [(0,px(24,13)),(.5,px(20,14))]:
                    a = z + offset*step
                    b = a + step/2
                    panels.append(flat([(.852,1.077,a),(.852,h,a),(.852,h,b),(.852,1.077,b)],uv))
            panels += box(.815,1.026,start,.86,1.051,end,bright)
            panels += box(.78,1.594,start,.844,1.619,end,material)
            for face in panels:
                for p in face:
                    p[0] -= (p[1] - 1.04) * .18
                    p[2] -= max(0,p[2]-1.2)*(p[1]-1)*.094
            if side < 0: panels = mirror(panels)
            if start < 1: on_door(door, panels)
            else: f += panels
    trim(k, f)
    k['tall'] = 1.791

    # Close the pickup bed with body-colour quarters that meet its sloping
    # beltline. The roof runs continuously from windscreen to lift glass.
    def utility(x, y, z):
        rise = max(0, y - 1.26)
        return x*(1 + .19*rise), y + rise*.083, z

    k = fit('trail', 'pickup', lift=.185, roof=1.22, radius=.413, colors=[16, 31, 15, 30], contour=utility)
    k['bed'] = False
    f = slope(-.763,1.696,.003,.763,1.86,2.214,.074,.091,coat)
    sidewall = box(.706,.887,.571,.872,1.737,2.214,coat)
    for face in sidewall:
        for p in face:
            if p[1] < 1:
                p[1] = 1.20 - (p[2]-.571)*.091
            p[0] -= max(0,p[1]-1.06)*.172
    # Thin rubber surround and clipped corners on the quarter glass.
    for inset, uv in [(0,black),(.037,px(72,105))]:
        window = [(.724,1.196),(.724,1.632),(1.982,1.632),(2.092,1.552),(2.092,1.196)]
        pane = []
        for z,y in window:
            z += inset if z<1 else -inset
            y += inset if y<1.4 else -inset
            pane.append((.882 - (y-1.06)*.172 + inset*.15,y,z))
        sidewall.append(flat(pane,uv))
    sidewall += box(.855,1.136,.574,.893,1.166,2.214,ivory)
    sidewall += box(.643,.39,-.753,.929,.49,.497,black)
    f += sidewall + mirror(sidewall)
    f += box(-.861, .556, -2.388, .861, .742, -2.14, black)
    trim(k, f)
    spare = read(data['wheels']['5'])
    # Turn the donor wheel across the rear gate.
    for face in spare:
        for p in face: p[:3] = [-p[2] * .347, p[1] * .347 + .159, p[0] * .347 + .138]
    k['parts'][-1]['mesh'].extend(write(spare))
    k.update(len=4.889, rear=2.474)
    k['parts'].append(dict(kind='up', side=0, at=[0, 1.78, 2.196],
        mesh=write(box(-.753, -.633, -.008, .753, 0, .021, px(72, 105)))))

    # A four-door estate on tall springs, continuous shoulders and twin rails.
    k = fit('luxsuv', 'wagon', width=1.082, length=1.054, lift=.155, roof=1.21, radius=.398, colors=[2, 4, 3, 1])
    f = slope(-.782, 1.747, -.684, .782, 1.911, 1.609, .034, .163, material)
    f += box(-.907, .408, -2.392, .907, .656, -2.188, dark)
    f += box(-.479, .655, -2.334, .479, 1.048, -2.146, dark)
    for y in [.741, .823, .905, .987]:
        f += box(-.406, y, -2.344, .406, y + .021, -2.324, bright)
    for side in [-1, 1]:
        x = side * .901
        f += box(x - .073, .359, -1.19, x + .073, .455, .664, dark)
        f += box(x - .076, .455, -1.19, x + .076, .478, .664, bright)
        f += box(x * .695 - .028, 1.911, -.353, x * .695 + .028, 1.974, 1.393, dark)
    trim(k, f)

    # Raised twin lamps on a low wedge. Pull the coupe's bumper inside
    # the new wraparound lip, leaving the wheel arches at full height.
    def wedge(x, y, z):
        if z < -1.72:
            drop = min(1, (-z - 1.72) * 2.4)
            y -= drop * max(0, y - .28) * .47
            z = max(z, -2.21 + .17*x*x)
        return x, y, z

    k = fit('wedge', 'coupe', width=1.075, lift=-.055, roof=.79, rake=.26,
            radius=.345, colors=[black_gt, red_gt], contour=wedge)
    k['body'][2] -= 6 * 12 * 3  # replace the coupe's six accessory boxes
    k['head'] = [.649,.745,-2.039,.353,.115]
    chin = [(0,.176,-2.37),(.58,.176,-2.35),(.89,.18,-2.23),(.957,.218,-2.02),(.917,.24,-1.72)]
    lip = [(x,y+.066,z+.04) for x,y,z in chin]
    belt = [(0,.475,-2.32),(.58,.475,-2.30),(.89,.497,-2.19),(.957,.52,-2.02),(.917,.56,-1.72)]
    brow = [(0,.549,-2.29),(.58,.563,-2.258),(.879,.575,-2.138),(.94,.608,-2.01),(.917,.65,-1.72)]
    hood = [(0,.85,-1.39),(.58,.85,-1.39),(.901,.85,-1.39),(.939,.78,-1.39)]
    f = strip(lip, chin, smoke) + strip(belt, lip, coat) + strip(brow, belt, coat) + strip(hood, brow, coat)
    f += [flat([brow[3],hood[3],brow[4]], coat),
          flat([(0,.253,-2.345),(0,.442,-2.343),(.54,.44,-2.324),(.48,.253,-2.33)], smoke),
          flat([(.56,.483,-2.327),(.56,.537,-2.296),(.837,.553,-2.192),(.837,.5,-2.236)], ivory)]
    f += slope(.435,.557,-2.014,.86,.823,-1.72,.015,.012,smoke)
    f += slope(.424,.811,-2.035,.869,.854,-1.695,.018,.02,coat)
    for x in [.471,.657]:
        f += box(x,.687,-2.036,x+.17,.799,-1.99,lamp)[1:2]
    f += box(.88,.174,-.826,.977,.336,.608,coat)
    trim(k, f + mirror(f))
    for part in k['parts'][:-1]:
        duct = [flat([(.981,.406,.22),(.981,.387,.535),(.981,.798,.535),(.981,.716,.34)], smoke)]
        duct += beam(.979,.401,.217,.979,.725,.344,.021,coat)
        on_door(part, duct if part['side'] > 0 else mirror(duct))
    # Swept pylons and the raised blade ride on the deck lid.
    wing = box(0,1.219,1.935,.903,1.285,2.172,coat)
    del wing[3]
    for face in wing:
        for p in face:
            if p[0] > .8:
                p[1] -= .054
                p[2] -= .129
    wing += slope(.575,.804,1.61,.729,1.202,1.995,.032,.23,coat)
    wing += beam(.665,1.166,1.925,.88,1.2,1.925,.044,coat)
    on_door(k['parts'][-1], wing + mirror(wing))
    k['tall'] = 1.285

    # Formal saloon with a raised bonnet, satin grille and two-tone skirts.
    def formal(x, y, z):
        return x, y + max(0, -z - 1) * max(0, y - .55) * .17, z

    k = fit('executive', 'cruiser', length=.932, width=1.04, lift=-.024,
            colors=[31,16,17,15], contour=formal)
    k['head'] = [.599,.764,-2.431,.361,.211]
    # Wrap the valances back to the wheel openings, under the bright trim.
    f = slope(-.934,.222,-2.55,.934,.566,-1.979,.009,.021,smoke)
    f += box(-.916,.236,1.681,.916,.415,2.463,smoke)
    f += box(-.915,.498,-2.57,.915,.539,-2.515,chrome)
    f += box(-.394,.571,-2.467,.394,.973,-2.29,chrome)
    f += box(-.355,.602,-2.486,.355,.937,-2.462,black)[1:2]
    for i in range(5):
        y = .642 + i*.059
        f += box(-.352,y,-2.505,.352,y+.017,-2.48,chrome)[1:2]
    side = box(.398,.61,-2.41,.862,.894,-2.211,chrome)
    for x,X,uv in [(.418,.624,lamp),(.641,.778,ivory),(.781,.852,px(5,115))]:
        side += box(x,.651,-2.43,X,.873,-2.406,uv)[1:2]
    side += box(.589,.272,-2.568,.774,.354,-2.54,ivory)[1:2]
    side += box(.834,.193,-1.102,.956,.329,.814,smoke)
    side += box(.933,.207,-1.095,.967,.246,.811,chrome)
    trim(k, f + side + mirror(side))
    for part in k['parts'][:-1]:
        a,b = (.19,.799) if part['row'] else (-.89,.18)
        panel = box(.891,.302,a,.949,.553,b,smoke)
        panel += box(.944,.527,a,.962,.561,b,chrome)
        on_door(part, panel if part['side'] > 0 else mirror(panel))

    # Round off the family sedan at both ends and arch its greenhouse.
    def roundback(x, y, z):
        crown = max(0, y - 1.08)
        y -= crown * (.32*(z-.21)**2 + .155*x*x)
        end = min(1, max(0, abs(z)-1.7)*1.8)
        y -= end * max(0, y-.5) * (.35 if z < 0 else .17)
        z -= math.copysign(end*.18*x*x, z)
        return x*(1-.07*end), y, z

    k = fit('roundback','sedan', roof=.88, rake=.16, lift=-.018,
            colors=[5,6,7], contour=roundback)
    k['head'] = [.523,.651,-2.394,.389,.087]
    k['tail'] = [.57,.771,2.254,.36,.153]
    enamel, rubber, lens = px(84,24), px(67,29), px(3,108)
    # Rounded bumper sections, narrow divided grille and wraparound lenses.
    def arc(y, depth):
        return [(x,y,z+depth) for x,z in [(0,-2.431),(.335,-2.405),(.723,-2.308),(.822,-2.154),(.853,-1.741)]]
    base, belt, rim, light, cap = arc(.274,.079), arc(.451,0), arc(.584,.009), arc(.706,.071), arc(.767,.165)
    f = strip(belt,base,enamel) + strip(rim,belt,rubber) + strip(light,rim,enamel) + strip(cap,light,enamel)
    f += strip(arc(.51,-.014),arc(.485,-.014),enamel)
    f += strip(arc(.691,.038)[1:3],arc(.612,-.006)[1:3],lens)
    f += strip(arc(.691,.038)[2:4],arc(.612,-.006)[2:4],px(37,109))
    f += [flat([(.14,.612,-2.433),(.176,.69,-2.386),(.309,.69,-2.374),(.309,.612,-2.416)],rubber)]
    trim(k, f + mirror(f))

    def indices(mesh):
        return mesh[2] + (mesh[6] if len(mesh) == 7 else 0)

    for name in WORK + STREET:
        k = kinds[name]
        count = (indices(k['body']) + sum(indices(p['mesh']) for p in k['parts']) + 4 * data['wheels'][str(k['wheel'])][2]) // 3
        print(name, count, 'triangles with wheels')

# Put like columns together for deflate. Each run records its stream and
# length so unpacking needs no knowledge of shared or clipped donor meshes.
def by_column(data):
    meshes = {}
    def collect(m):
        if not m: return
        start, n, size = m[:3]
        # A coupe with its spoiler removed references a shorter index list.
        meshes[start] = max(meshes.get(start, (0, 0)), (n, size))
        if len(m) == 7: collect(m[4:])
    for k in data['kinds'].values():
        collect(k['body'])
        collect(k['inside'])
        for p in k['parts']: collect(p['mesh'])
    for m in data['wheels'].values(): collect(m)
    collect(data['crate'])
    streams = [bytearray() for _ in range(8)]
    runs = []
    pos = 0
    def take(col, size):
        nonlocal pos
        if size:
            runs.append((size << 3) | col)
            streams[col].extend(blob[pos:pos+size])
            pos += size
    for start, (n, size) in sorted(meshes.items()):
        take(7, start-pos)
        for axis in range(5): take(axis, 2*n)
        take(5, n+n%2)
        take(6, size*2)
    take(7, len(blob)-pos)
    return np.array([len(runs), *runs], dtype='<u4').tobytes() + b''.join(streams)

def unpack_columns(raw):
    count = int.from_bytes(raw[:4], 'little')
    runs = np.frombuffer(raw, '<u4', count, 4).tolist()
    sizes = [0]*8
    for r in runs: sizes[r & 7] += r >> 3
    offsets = np.cumsum([4*(count+1), *sizes]).tolist()
    out = bytearray()
    for r in runs:
        col, size = r & 7, r >> 3
        start = offsets[col]
        out.extend(raw[start:start+size])
        offsets[col] += size
    return out

def write_cars(meta_all, TYPES):
    variants(meta_all)
    z = zlib.compressobj(9, zlib.DEFLATED, -15); shapes = z.compress(by_column(meta_all)) + z.flush()
    with open(os.path.join(HERE, '../src/render/carData.ts'), 'w') as out:
        out.write('// Made by tools/build-cars.py from PSX Style Cars by GGBot (CC0, https://ggbot.itch.io/psx-style-cars). Do not edit by hand.\n')
        out.write(TYPES + f'export const META: Meta = {json.dumps(meta_all, separators=(",", ":"))};\n/** Every shape and skin, column packed and deflated. */\nexport const DATA = \'{base64.b64encode(shapes).decode()}\';\n')
    print('deflated', len(shapes), 'bytes')

if PACK == '--from-game':
    # The crate ends the original pack. Discard only the previous work
    # bodies so a second run produces identical data.
    with open(os.path.join(HERE, '../src/render/carData.ts')) as source:
        header, rest = source.read().split('export const META: Meta = ')
    data = json.loads(rest.split(';', 1)[0])
    start, n, size = data['crate']
    raw = zlib.decompress(base64.b64decode(rest.split("DATA = '")[1].split("'")[0]), -15)
    if 'column packed' in rest: raw = unpack_columns(raw)
    blob.extend(raw[:start + n * 11 + n % 2 + size * 2])
    types = header[header.index('/** Where a mesh'):].replace(" | 'leaf';", " | 'leaf' | 'roll';")
    types = types.replace('type Mesh = [number, number, number];', 'type Mesh = [number, number, number, ...number[]];')
    write_cars(data, types)
    sys.exit()

# ---------- skins ----------
def skin(path): return np.array(Image.open(os.path.join(PACK, path)).convert('RGB'))
def fill(a, x0, y0, x1, y1, src):
    """Paints pixels x0..x1, y0..y1 with the ones `src` pixels to the right."""
    a[y0:y1 + 1, x0:x1 + 1] = a[y0:y1 + 1, x0 + src:x1 + src + 1]
def clean(base, a):
    a = a.copy()
    if base == 1: fill(a, 38, 9, 42, 13, 6)
    if base == 2: a[31:35, 123:128] = a[31:35, 118:119]; a[116:120, 0:3] = a[116:120, 5:8]
    if base == 3: a[37:41, 24:29] = a[37:41, 30:31]; a[55:61, 125:128] = a[55:61, 122:123]
    if base == 4: a[30:35, 62:67] = a[30:35, 68:69]
    if base == 7: a[104:109, 5:11] = a[109:110, 5:11]
    return a
def repaint(n, one, two, color):
    """Paints skin `one` of a car another colour. Whatever changes between skins `one` and `two` is paintwork; glass, tyres and chrome are the same in both."""
    a, b = (SKINS[PAINT[n][i]].astype(float) for i in (one, two)); m = np.abs(a - b).max(2) > 9; g = a.mean(2); lum = g / np.median(g[m]); m &= lum < 1.9
    return np.clip(np.where(m[..., None], np.array(color, float) * lum[..., None], a), 0, 255).astype(np.uint8)
def body(a, box): x0, y0, x1, y1 = box; return np.median(a[y0:y1, x0:x1].reshape(-1, 3), 0)
SKINS, LAYER = [], {}
def add(name, a): LAYER[name] = len(SKINS); SKINS.append(a); return LAYER[name]

# Swatches and a cardboard box, for seats, trunk carpet and whatever is in the trunk.
extra = np.zeros((128, 128, 3), np.uint8); SW = {}
for i, (n, c) in enumerate({'seat': (74, 66, 58), 'dark': (26, 26, 28), 'carpet': (46, 44, 46), 'steel': (120, 124, 128), 'wood': (120, 92, 62)}.items()): extra[0:16, i * 16:i * 16 + 16] = c; SW[n] = px(i * 16 + 8, 8)
extra[64:128, 0:64] = (196, 158, 108); extra[90:98, 0:64] = (222, 204, 160); extra[64:66, 0:64] = extra[126:128, 0:64] = extra[64:128, 0:2] = extra[64:128, 62:64] = (150, 116, 74); extra[108:118, 40:56] = (236, 232, 220)
add('extra', extra)

# ---------- the pack's cars ----------
# Doors are outlined as (z, y) seen from the side; trunks as (x, y) from behind, or (x, z) from above for a lid.
CARS = {
    1: dict(obj='Car 01/Car.obj', skins=['Car 01/car.png', 'Car 01/car_blue.png', 'Car 01/car_gray.png', 'Car 01/car_red.png'], head=(.83, .92, .28, .28), tail=(.92, 1.0, .13, .3),
            doors=[[(0, .42), (1.42, .42), (1.42, 1.42), (.93, 2.0), (0, 2.0)], [(-.98, .42), (0, .42), (0, 2.0), (-1.28, 2.0), (-1.42, 1.2)]], gate=dict(kind='hatch', x=.8, y0=.72, y1=2.0)),
    2: dict(obj='Car 02/Car2.obj', skins=['Car 02/car2.png', 'Car 02/car2_black.png', 'Car 02/car2_red.png'], head=(.8, .98, .6, .2), tail=(.85, 1.16, .55, .24),
            doors=[[(-.42, .42), (1.12, .42), (1.12, 1.38), (.36, 2.03), (-.42, 2.03)], [(-1.28, .42), (-.42, .42), (-.42, 2.03), (-1.28, 2.03), (-1.52, 1.3)]], gate=dict(kind='lid', x=.98, z=-2.52, rear=(.6, .95))),
    3: dict(obj='Car 03/Car3.obj', skins=['Car 03/car3.png', 'Car 03/car3_red.png', 'Car 03/car3_yellow.png'], head=(.77, .95, .26, .26), tail=(.68, 1.02, .5, .2),
            doors=[[(-.7, .42), (1.1, .42), (1.1, 1.4), (.5, 2.0), (-.7, 2.0)]], gate=dict(kind='hatch', x=.88, y0=1.16, y1=2.0)),
    4: dict(obj='Car 04/Car4.obj', skins=['Car 04/car4.png', 'Car 04/car4_grey.png', 'Car 04/car4_lightgrey.png', 'Car 04/car4_lightorange.png'], head=(.92, 1.18, .28, .18), tail=(1.27, 1.4, .1, .4),
            doors=[[(.22, .5), (1.6, .5), (1.72, 1.8), (1.12, 2.6), (.22, 2.6)], [(-1.42, .5), (.22, .5), (.22, 2.6), (-1.42, 2.6)]], slide=[1], gate=dict(kind='pair', x=1.12, y0=.95, y1=2.6)),
    5: dict(obj='Car 05/Car5.obj', skins=['Car 05/car5.png', 'Car 05/car5_green.png', 'Car 05/car5_grey.png'], head=(.85, .98, .5, .14), tail=(.75, 1.0, .8, .16),
            doors=[[(-.27, .52), (1.32, .52), (1.32, 1.42), (.5, 1.97), (-.27, 1.97)], [(-1.18, .52), (-.27, .52), (-.27, 1.97), (-1.22, 1.97), (-1.42, 1.4)]], gate=dict(kind='lid', x=.95, z=-2.06, rear=(.95, 1.17))),
    7: dict(obj='Car 07/Car7.obj', skins=['Car 07/car7.png', 'Car 07/car7_black.png', 'Car 07/car7_red.png'], head=(.57, 1.45, .3, .3), tail=(1.0, 1.3, .16, .16), doors=[[(-.68, .8), (.58, .8), (.58, 2.66), (-.68, 2.66)]], gate=None),
    8: dict(obj='Car 08/Car8.obj', skins=['Car 08/Car8.png', 'Car 08/Car8_grey.png', 'Car 08/Car8_mail.png', 'Car 08/Car8_purple.png'], head=(1.0, 1.0, .26, .26), tail=(1.15, .8, .2, .2),
            doors=[[(.38, .55), (1.25, .55), (1.42, .95), (1.42, 2.9), (.38, 2.9)]], slide=[0], gate=dict(kind='pair', x=.7, y0=.98, y1=2.9)),
}
class Base:
    def __init__(self, n, obj=None):
        c = CARS[n]; self.n, self.c, self.faces, self.wheels = n, c, [], []
        for part in load(obj or c['obj']):
            lo, hi = bounds(part)
            if len(part) == 16 and lo[1] < 0.05: self.wheels.append(part)
            else: self.faces += part
        self.wheels.sort(key=lambda w: (-bounds(w)[0][2], bounds(w)[0][0]))
        lo, hi = bounds(self.wheels[1]); mid = (lo + hi) / 2; self.r = (hi[1] - lo[1]) / 2; self.half = (hi[0] - lo[0]) / 2
        self.wheel = scale(move(self.wheels[1], *-mid), 1 / self.r, 1 / self.r, 1 / self.r)  # the one on +x, one unit in radius
        self.track = [mid[0], (bounds(self.wheels[3])[0][0] + bounds(self.wheels[3])[1][0]) / 2]; self.axles = [mid[2], sum(b[2] for b in bounds(self.wheels[3])) / 2]
        if n not in WHEEL: WHEEL[n] = self.wheel
WHEEL = {}
def paints(n): return [add(p, clean(n, skin(p))) for p in CARS[n]['skins']]
PAINT = {n: paints(n) for n in CARS}

# ---------- cutting out the moving parts ----------
OUT = {}
def finish(name, b, faces, skins, axles=None, doors=None, slide=None, gate='same', head=None, tail=None, wheel=None, r=None, track=None, more=(), bar=None, carry=None):
    c = b.c; doors = c['doors'] if doors is None else doors; slide = c.get('slide', []) if slide is None else slide; gate = c['gate'] if gate == 'same' else gate; axles = axles or b.axles; r = r or b.r
    lo, hi = bounds(faces); widest = max(abs(p[0]) for f in faces for p in f if len(f) and p[1] < 1.1); parts = []
    for k, line in enumerate(doors):
        for side in (1, -1):
            inside, faces = stamp(faces, (2, 1), line, lambda f, n: all(p[0] * side > widest * 0.5 for p in f) and (n[0] * side > 0.3 or max(p[0] * side for p in f) > widest))
            front = max(z for z, _ in line); x = max(p[0] * side for f in inside for p in f if p[1] < 1.2) * side
            # Mirrors ride along with the door they are bolted to.
            m = [f for f in faces if side * min(f, key=lambda p: p[0] * side)[0] > widest * 0.8 and all(line[0][0] - .1 < p[2] < front + .5 and 1.1 < p[1] < 2.9 for p in f) and max(p[0] * side for p in f) > widest + .02] if k == 0 else []
            faces = [f for f in faces if not any(f is q for q in m)]
            parts.append(dict(f=inside + m, at=(x, 0, front), kind='slide' if k in slide else 'door', side=side, travel=(front - min(z for z, _ in line)) * .92, row=k, z=(front + min(z for z, _ in line)) / 2))
    if gate:
        back = lambda f, n: n[2] < -0.18 and all(p[2] < axles[1] for p in f)
        if gate['kind'] == 'hatch':
            inside, faces = stamp(faces, (0, 1), [(-gate['x'], gate['y0']), (gate['x'], gate['y0']), (gate['x'], gate['y1']), (-gate['x'], gate['y1'])], back); top = max((p for f in inside for p in f), key=lambda p: p[1]); parts.append(dict(f=inside, at=(0, top[1], top[2]), kind='up', side=0))
        elif gate['kind'] == 'drop':
            inside, faces = stamp(faces, (0, 1), [(-gate['x'], gate['y0']), (gate['x'], gate['y0']), (gate['x'], gate['y1']), (-gate['x'], gate['y1'])], back); low = min((p for f in inside for p in f), key=lambda p: p[1]); parts.append(dict(f=inside, at=(0, low[1], low[2]), kind='drop', side=0))
        elif gate['kind'] == 'pair':
            for side in (1, -1):
                inside, faces = stamp(faces, (0, 1), [(0, gate['y0']), (gate['x'] * side, gate['y0']), (gate['x'] * side, gate['y1']), (0, gate['y1'])], back); parts.append(dict(f=inside, at=(gate['x'] * side, 0, min(p[2] for f in inside for p in f)), kind='leaf', side=side))
        else:
            top, faces = stamp(faces, (0, 2), [(-gate['x'], -9), (gate['x'], -9), (gate['x'], gate['z']), (-gate['x'], gate['z'])], lambda f, n: n[1] > 0.5 and min(p[1] for p in f) > 1.05)
            x, y = gate['rear']; rear, faces = stamp(faces, (0, 1), [(-x, y), (x, y), (x, 3), (-x, 3)], back); hinge = max((p for f in top for p in f), key=lambda p: p[2]); parts.append(dict(f=top + rear, at=(0, hinge[1], hinge[2]), kind='up', side=0))
    lamp = lambda q, end: [q[0], q[1], end * z_at(faces + [f for p in parts for f in p['f']], q[0], q[1], end), q[2], q[3]]
    whole = faces + [f for p in parts for f in p['f']] + list(more)
    OUT[name] = dict(faces=faces + list(more), parts=parts, axles=axles, r=r, half=b.half / b.r * r, track=track or b.track, wheel=wheel or b.n, skins=skins, lo=lo, hi=hi, wide=widest, head=lamp(head or c['head'], 1), tail=lamp(tail or c['tail'], -1), bar=bar, inside=cabin(b, doors, gate, whole, axles), carry=carry, cargo=hold(b, doors, whole) if gate and gate['kind'] != 'drop' else (carry['y'], carry['z0'], carry['z1']) if carry else None)
def z_at(faces, x, y, end):
    best = None
    for f in faces:
        if normal(f)[2] * end < 0.2: continue
        for i in range(1, len(f) - 1):
            a, b, c = f[0], f[i], f[i + 1]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9: continue
            u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
            if u > -.02 and v > -.02 and u + v < 1.02: z = end * (a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])); best = z if best is None else max(best, z)
    assert best is not None, 'no bodywork behind that lamp'
    return best
def hold(b, doors, faces):
    """The trunk: its floor, and where it starts and ends along the car."""
    return .81 if b.n == 8 else .64 + min(y for _, y in doors[0]) - .42, min(p[2] for q in faces for p in q) + .25, min(z for d in doors for z, _ in d) - .35
def cabin(b, doors, gate, faces, axles):
    """Seats, dashboard and a floor, only drawn while something is open."""
    f, w = [], max(abs(p[0]) for q in faces for p in q if .6 < p[1] < 1.1) - .16; z0, z1 = min(z for z, _ in doors[0]), max(z for z, _ in doors[0]); floor = min(y for _, y in doors[0]) + .04; back = min(z for d in doors for z, _ in d)
    lift = floor - .46; f += box(-w, floor - .04, back - .25, w, floor, z1 + .1, SW['carpet']); f += box(-w, floor + .55, z1 - .18, w, floor + .92, z1 + .12, SW['dark'])  # floor, dashboard
    for z, row in [(z0 + .35, 0)] + ([(min(z for z, _ in doors[1]) + .1, 1)] if len(doors) > 1 else []):
        for x0, x1 in ([(-w * .85, -w * .12), (w * .12, w * .85)] if not row else [(-w * .85, w * .85)]): f += box(x0, floor, z, x1, floor + .42, z + .55, SW['seat']); f += box(x0, floor + .42, z - .12, x1, floor + 1.02 + lift * .3, z + .06, SW['seat'])
    x = w * .48; f += [flat([(x + math.cos(a) * r0 * .2, floor + 1.0 + math.sin(a) * r0 * .2, z1 - .28 - math.sin(a) * r0 * .06) for a, r0 in ((t, 1) for t in np.arange(8) * math.pi / 4)][::-1], SW['dark'])]
    if gate and gate['kind'] != 'drop': y, z0, z1 = hold(b, doors, faces); f += box(-w, y - .06, z0, w, y, z1 + .05, SW['carpet'])
    return f

b1, b2, b3, b4, b5, b8 = (Base(n) for n in (1, 2, 3, 4, 5, 8)); b7 = Base(7)
finish('sedan', b2, b2.faces, PAINT[2]); finish('hatch', b3, b3.faces, PAINT[3]); finish('wagon', b1, b1.faces, PAINT[1])

# Panel vans are the same van with the back windows painted over.
vans = list(PAINT[4])
for i in (2, 1):
    a = SKINS[PAINT[4][i]].copy(); c = body(a, (70, 98, 100, 104)); 
    for x0, x1 in ((59, 91), (95, 123)): a[78:98, x0:x1] = c; a[79:80, x0 + 1:x1 - 1] = c * .82; a[96:97, x0 + 1:x1 - 1] = c * .82; a[79:97, x0 + 1:x0 + 2] = c * .86; a[79:97, x1 - 2:x1 - 1] = c * .86
    vans.append(add(f'panel{i}', a))
finish('van', b4, b4.faces, vans)
finish('cruiser', b5, b5.faces, PAINT[5])
taxi = Base(5, 'Car 05/Car5_Taxi.obj'); finish('taxi', taxi, taxi.faces, [add('taxi', skin('Car 05/car5_taxi.png'))])
cop = Base(5, 'Car 05/Car5_Police.obj'); finish('police', cop, cop.faces, [add('police', skin('Car 05/car5_police.png')), add('police_la', skin('Car 05/car5_police_la.png'))], bar=(.6, 2.16, -.28))
finish('truck', b8, b8.faces, PAINT[8]); finish('vintage', b7, b7.faces, PAINT[7])

# ---------- kitbashes ----------
# Short two-door: the back doors come out of the big saloon, and the halves are pushed together.
CUT0, CUT1 = -1.2, -.29; GAP = CUT1 - CUT0
def shorten(faces): f, rest = split(faces, 2, CUT1); _, r = split(rest, 2, CUT0); return f + move(r, z=GAP)
black5, white5, orange5 = (add(n, repaint(5, 2, 0, c)) for n, c in (('black5', (30, 30, 34)), ('white5', (206, 204, 196)), ('orange5', (196, 92, 30))))
short = shorten(b5.faces); axle2 = [b5.axles[0], b5.axles[1] + GAP]
low = [[np.array([*p[:1], p[1] if p[1] < 1.42 else 1.42 + (p[1] - 1.42) * .82, *p[2:]]) for p in f] for f in short]  # chopped roof
DARK5 = px(92, 118); CHROME5 = px(50, 4)
scoop = box(-.3, 1.36, 1.75, .3, 1.5, 2.45, px(70, 45)); spoiler = box(-1.0, 1.52, -2.72, 1.0, 1.57, -2.4, px(70, 45)) + box(-.8, 1.22, -2.62, -.72, 1.53, -2.5, px(70, 45)) + box(.72, 1.22, -2.62, .8, 1.53, -2.5, px(70, 45))
pipes = box(-.75, .4, -2.72, -.6, .52, -2.3, CHROME5) + box(.6, .4, -2.72, .75, .52, -2.3, CHROME5)
finish('coupe', b5, low, [PAINT[5][0], black5, orange5, PAINT[5][1], white5], axles=axle2, doors=[[(z, min(y, 1.42 + (y - 1.42) * .82) if y > 1.42 else y) for z, y in b5.c['doors'][0]]], gate=dict(kind='lid', x=.95, z=-2.06 + GAP, rear=(.95, 1.17)), more=scoop + pipes + spoiler)

# Pickup: the same short car with the roof gone behind the seats and a bed let into the back.
BACK = -.36; keep, rear = split(short, 2, BACK)
def rail(z): return 1.44 if z > -1.15 else 1.44 - (-1.15 - z) * .1
_, rear = split(rear, 1, 1.44); rear = [f for f in rear if not (normal(f)[1] > .5 and min(p[1] for p in f) > 1.05)]
end = min(p[2] for f in rear for p in f if p[1] > 1.0); xs = lambda z: 1.1 if z > -1.2 else 1.1 - (-1.2 - z) * .06; P5 = px(70, 45); bed = []
FLOOR, IN = .86, .97
for za, zb in ((BACK, -1.15), (-1.15, end + .04)):
    for s in (1, -1):
        q = [(s * IN, rail(za), za), (s * xs(za), rail(za), za), (s * xs(zb), rail(zb), zb), (s * IN, rail(zb), zb)]; bed.append(flat(q[::-1] if s < 0 else q, P5))
        q = [(s * IN, FLOOR, za), (s * IN, rail(za), za), (s * IN, rail(zb), zb), (s * IN, FLOOR, zb)]; bed.append(flat(q[::-1] if s < 0 else q, px(100, 120)))
bed = [f if (normal(f)[1] > .3 or normal(f)[0] * f[0][0] < 0) else f[::-1] for f in bed]
bed += [flat([(-IN, FLOOR, BACK), (-IN, FLOOR, end + .04), (IN, FLOOR, end + .04), (IN, FLOOR, BACK)], px(100, 120))]
if normal(bed[-1])[1] < 0: bed[-1] = bed[-1][::-1]
WIN = [px(88, 78), px(88, 93)]  # back window glass on the skin
def wall(x0, x1, y0, y1, w0, w1, uv, z=BACK): f = flat([(-w0, y0, z), (w0, y0, z), (w1, y1, z), (-w1, y1, z)], uv); return f if normal(f)[2] < 0 else f[::-1]
cab = [wall(0, 0, .5, 1.44, 1.12, 1.12, P5), wall(0, 0, 1.44, 2.0, 1.1, .88, P5), wall(0, 0, 1.5, 1.92, .92, .78, px(92, 88), BACK - .012)]
finish('pickup', b5, keep + rear, [white5, PAINT[5][1], PAINT[5][0], black5], axles=axle2, doors=[b5.c['doors'][0]], gate=dict(kind='drop', x=1.0, y0=.88, y1=1.5), more=bed + cab, carry=dict(y=FLOOR, z0=end + .1, z1=BACK - .1))

# Limousine: the saloon pulled apart at the pillar between its doors.
LONG = 1.55; S0, S1 = -.36, -.24
f, rest = split(b5.faces, 2, S1); m, r = split(rest, 2, S0)
mid = [[np.array([p[0], p[1], S1 - (S1 - p[2]) * (LONG + S1 - S0) / (S1 - S0), p[3], p[4]]) for p in q] for q in m]; panes = []
def side_x(y): return 1.13 if y < 1.42 else 1.13 - (y - 1.42) * .42
for s in (1, -1):
    for a, b_ in ((S0 - .72, S1 - .06), (S0 - LONG + .06, S0 - .84)):
        q = flat([(s * (side_x(1.5) + .015), 1.5, b_), (s * (side_x(1.5) + .015), 1.5, a), (s * (side_x(1.88) + .015), 1.88, a), (s * (side_x(1.88) + .015), 1.88, b_)], px(92, 88)); panes.append(q if normal(q)[0] * s > 0 else q[::-1])
finish('limo', b5, f + mid + move(r, z=-LONG), [black5, white5], axles=[b5.axles[0], b5.axles[1] - LONG], doors=[b5.c['doors'][0], [(z - LONG, y) for z, y in b5.c['doors'][1]]], gate=dict(kind='lid', x=.95, z=-2.06 - LONG, rear=(.95, 1.17)), more=panes)

# Off-roader: the estate on tall springs and truck wheels, with a bull bar, steps and a loaded roof rack.
LIFT = .34; up = move(b1.faces, y=LIFT); BK = px(47, 50); raised = [[(z, y + LIFT) for z, y in d] for d in b1.c['doors']]
kit = box(-.95, .55, 3.02, .95, .68, 3.14, BK) + box(-.7, 1.32, 3.02, .7, 1.42, 3.12, BK) + sum((box(s * .6 - .05, .55, 3.0, s * .6 + .05, 1.42, 3.1, BK) for s in (1, -1)), []) + sum((box(min(s * 1.1, s * 1.3), .5, -.85, max(s * 1.1, s * 1.3), .58, 1.5, BK) for s in (1, -1)), [])
kit += sum((box(s * .8 - .03, 2.46, -1.9, s * .8 + .03, 2.6, .7, BK) for s in (1, -1)), []) + sum((box(-.8, 2.54, z - .03, .8, 2.6, z + .03, BK) for z in (-1.8, -1.0, -.2, .6)), []) + box(1.12, 1.4, 1.2, 1.2, 2.45, 1.32, BK)
spare = move([[np.array([p[1] * .5, p[0] * .5, p[2] * .5, p[3], p[4]]) for p in q[::-1]] for q in b1.wheel], y=2.72, z=-1.25)
finish('offroad', b1, up, [PAINT[1][0], PAINT[1][2], PAINT[1][3]], doors=raised, gate=dict(kind='hatch', x=.8, y0=.72 + LIFT, y1=2.0 + LIFT), head=(.83, .92 + LIFT, .28, .28), tail=(.92, 1.0 + LIFT, .13, .3), wheel=8, r=.58, track=[1.06, 1.06], more=kit + spare)

# Riot van and ice cream truck: the step van in other clothes.
white8 = SKINS[PAINT[8][0]]; paint8 = body(white8, (10, 70, 60, 84)); riot = repaint(8, 0, 3, (34, 38, 46)); riot[98:104, 10:120] = (188, 190, 194); riot[72:76, 0:4] = (210, 24, 20); riot[72:76, 4:8] = (30, 60, 200)
bars = box(-.95, 3.2, 1.0, -.1, 3.4, 1.35, px(1, 73)) + box(.1, 3.2, 1.0, .95, 3.4, 1.35, px(6, 73)) + box(-.1, 3.2, 1.02, .1, 3.36, 1.33, px(120, 101)) + box(-1.2, .5, 3.1, 1.2, .95, 3.24, px(55, 40))
finish('riot', b8, b8.faces, [add('riot', riot)], more=bars, bar=(.55, 3.31, 1.18))
ice = white8.copy(); lum = white8.mean(2) / paint8.mean(); top = np.array([246, 238, 222.]); pink = np.array([236, 142, 160.])
for y in range(76, 126):
    for x in range(9, 76):
        if lum[y, x] > .6 and np.ptp(white8[y, x]) < 12: ice[y, x] = np.clip((pink if y > 104 or (y < 82 and (x // 5) % 2) else top) * lum[y, x], 0, 255)
ice[84:98, 26:58] = (58, 44, 44); ice[84:86, 26:58] = (240, 240, 236); ice[96:98, 24:60] = (150, 104, 66)
for x, c in ((32, (250, 236, 200)), (39, (236, 130, 150)), (46, (140, 92, 60)), (52, (150, 214, 190))): ice[88:92, x:x + 4] = c; ice[92:96, x + 1:x + 3] = (212, 160, 92)
ice[72:76, 0:4] = (212, 160, 92); ice[72:76, 4:8] = (250, 214, 222)
def ring(y0, r0, y1, r1, uv, z=-.9, n=8): return [flat([(math.sin(a) * r0, y0, z + math.cos(a) * r0), (math.sin(b_) * r0, y0, z + math.cos(b_) * r0), (math.sin(b_) * r1, y1, z + math.cos(b_) * r1), (math.sin(a) * r1, y1, z + math.cos(a) * r1)], uv) for a, b_ in ((i * 2 * math.pi / n, (i + 1) * 2 * math.pi / n) for i in range(n))]
cone = ring(3.15, .06, 3.9, .38, px(1, 73)) + ring(3.9, .46, 4.15, .46, px(6, 73)) + ring(4.15, .46, 4.45, .28, px(6, 73)) + ring(4.45, .28, 4.65, .03, px(6, 73))
finish('icecream', b8, b8.faces, [add('icecream', ice)], more=cone)

# A stripped shell, for the kerb.
shell = [f for part in load('Car 06/Car6.obj') for f in part]; add('wreck', skin('Car 06/car6.png')); lo, hi = bounds(shell)
OUT['wreck'] = dict(faces=shell, parts=[], axles=[1.9, -1.8], r=.46, half=.14, track=[1, 1], wheel=0, skins=[LAYER['wreck']], lo=lo, hi=hi, wide=hi[0], head=[0] * 5, tail=[0] * 5, bar=None, inside=[], carry=None)

# ---------- packing ----------
meta = {}
m = lambda v: round(float(v) * K, 3)
for name, o in OUT.items():
    lo, hi = o['lo'], o['hi']; zc = (lo[2] + hi[2]) / 2 if name in ('limo', 'coupe', 'pickup') else 0; at = (0, 0, zc)
    whole = o['faces'] + [f for p in o['parts'] for f in p['f']]
    meta[name] = dict(body=pack(o['faces'], at), inside=pack(o['inside'], at) if o['inside'] else None, skins=o['skins'], wheel=o['wheel'],
        len=m(hi[2] - lo[2]), wide=m(o['wide'] * 2), tall=m(bounds(whole)[1][1]), front=m(o['axles'][0] - zc), back=m(-(o['axles'][1] - zc)), r=m(o['r']), track=[m(t) for t in o['track']], thick=round(o['half'] / o['r'], 3),
        head=[m(o['head'][0]), m(o['head'][1]), m(-(o['head'][2] - zc)), m(o['head'][3]), m(o['head'][4])], tail=[m(o['tail'][0]), m(o['tail'][1]), m(-(o['tail'][2] - zc)), m(o['tail'][3]), m(o['tail'][4])],
        bar=[m(o['bar'][0]), m(o['bar'][1]), m(-(o['bar'][2] - zc))] if o['bar'] else None, rear=m(-(lo[2] - zc)), bed=bool(o['carry']), cargo=[m(o['cargo'][0]), m(-(o['cargo'][2] - zc)), m(-(o['cargo'][1] - zc))] if o.get('cargo') else None,
        parts=[dict(mesh=pack(p['f'], p['at']), at=[m(-p['at'][0]), m(p['at'][1]), m(-(p['at'][2] - zc))], kind=p['kind'], side=-p['side'], **({'travel': m(p['travel']), 'row': p['row'], 'z': m(-(p['z'] - zc))} if 'travel' in p else {})) for p in o['parts']])
    print(f"{name:9} {(meta[name]['body'][2] + sum(p['mesh'][2] for p in meta[name]['parts'])) // 3:4} triangles, {meta[name]['len']:.2f} x {meta[name]['wide']:.2f} x {meta[name]['tall']:.2f} m, axles {meta[name]['front']} {meta[name]['back']}, wheel {meta[name]['r']}, parts {[(p['kind'], p['mesh'][2] // 3) for p in meta[name]['parts']]}")
wheels = {str(n): pack([[np.array([p[0] / K, p[1] / K, p[2] / K, p[3], p[4]]) for p in f] for f in w]) for n, w in WHEEL.items()}
crate = [[np.array([*p[:3], (0.5 + 62 * u) / 128, (64.5 + 62 * v) / 128]) for p, (u, v) in zip(f, ((0, 1), (1, 1), (1, 0), (0, 0)))] for f in box(-.3, 0, -.3, .3, .5, .3, (0, 0))]

TYPES = '''/** Where a mesh starts in the data, how many corners it has and how many indices. */
type Mesh = [number, number, number, ...number[]];
type Spot = [number, number, number];
/** A door, tailgate or lid. It turns about `at`, or slides back by `travel` metres. */
export interface Part { mesh: Mesh; at: Spot; kind: 'door' | 'slide' | 'up' | 'drop' | 'leaf' | 'roll'; /** -1 on the left. */ side: number; travel?: number; /** 0 for the front doors. */ row?: number; /** Its middle along the car. */ z?: number }
export interface Kind {
  body: Mesh; inside: Mesh | null; skins: number[]; wheel: number; len: number; wide: number; tall: number; front: number; back: number; r: number; /** How far out the wheels sit, front and back. */ track: [number, number]; thick: number;
  /** Side, height, end, width and height of the lamps. */ head: number[]; tail: number[]; /** Police lights. */ bar: Spot | null; rear: number; /** The cargo space is an open bed. */ bed: boolean; /** Floor, front and back of the cargo space. */ cargo: Spot | null; parts: Part[];
}
interface Meta { kinds: Record<string, Kind>; wheels: Record<string, Mesh>; crate: Mesh; /** Which picture and which palette each skin uses. */ layers: [number, number][]; pictures: number; palettes: number }
'''
# Skins that share a drawing are kept as one picture of palette numbers and a palette each, so a new colour costs 144 bytes.
def squeeze(layers, k=48):
    A = np.concatenate([SKINS[l].reshape(-1, 3) for l in layers], 1).astype(np.float32); P, count = np.unique(A, axis=0, return_counts=True); rng = np.random.default_rng(1)
    if len(P) > k:
        C = P[[count.argmax()]]; d = ((P - C[0]) ** 2).sum(1)
        for _ in range(k - 1): C = np.concatenate([C, P[[(d * np.sqrt(count)).argmax()]]]); d = np.minimum(d, ((P - C[-1]) ** 2).sum(1))
        for _ in range(12):
            near = ((P[:, None] - C[None]) ** 2).sum(2).argmin(1)
            for c in range(k):
                if (near == c).any(): C[c] = np.average(P[near == c], 0, count[near == c])
    else: C = P
    C = C[np.argsort(C[:, :3].sum(1))]; at = np.concatenate([((A[i:i + 4096, None] - C[None]) ** 2).sum(2).argmin(1) for i in range(0, len(A), 4096)]); pal = np.zeros((k, C.shape[1]), np.uint8); pal[:len(C)] = np.round(C)
    for n, l in enumerate(layers): SKINS[l] = pal[at, n * 3:n * 3 + 3].reshape(128, 128, 3)
    return at.astype(np.uint8).tobytes(), [pal[:, n * 3:n * 3 + 3].tobytes() for n in range(len(layers))]
groups = [[LAYER['extra']], PAINT[1], PAINT[2], PAINT[3], PAINT[4], *[[v] for v in vans if v not in PAINT[4]], [*PAINT[5], black5, white5, orange5], *[[LAYER[n]] for n in ('taxi', 'police', 'police_la')], PAINT[7],
          [PAINT[8][0], PAINT[8][1], PAINT[8][3]], [PAINT[8][2]], [LAYER['riot']], [LAYER['icecream']], [LAYER['wreck']]]
assert sorted(sum(groups, [])) == list(range(len(SKINS)))
pal_at, pics, pals = [0] * len(SKINS), b'', b''
for g, layers in enumerate(groups):
    pic, own = squeeze(layers); pics += pic
    for l, q in zip(layers, own): pal_at[l] = [g, len(pals)]; pals += q
skins_at = len(blob); blob.extend(pics + pals)
meta_all = dict(kinds=meta, wheels=wheels, crate=pack(crate), layers=pal_at, pictures=skins_at, palettes=skins_at + len(pics))
write_cars(meta_all, TYPES)

Image.fromarray(np.concatenate([np.concatenate(SKINS[i:i + 8] + [np.zeros((128, 128, 3), np.uint8)] * (8 - len(SKINS[i:i + 8])), 1) for i in range(0, len(SKINS), 8)])).save('/tmp/w/skins.png') if os.path.isdir('/tmp/w') else None
