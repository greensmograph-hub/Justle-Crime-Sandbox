"""Adds more faces and builds to the body that body.py made, without touching its mesh or its motion. See README.md.

Usage: MAKEHUMAN=<makehuman data folder> python3 shapes.py ../../src/render/peopleData.ts ../../src/render/peopleShapes.ts
"""
import base64, json, os, re, sys
import numpy as np

D = os.environ.get('MAKEHUMAN', 'makehuman/makehuman/data').rstrip('/') + '/'
PACKED = np.load(D + 'targets.npz') if os.path.exists(D + 'targets.npz') else None
N = 19158
FLIP = np.array([-0.1, 0.1, -0.1])  # decimetres facing +z become metres facing -z


def target(name):
    """One shape target, from the plain text files or from the packed ones that come with releases."""
    d = np.zeros((N, 3))
    if PACKED is not None:
        d[PACKED[f'targets/{name}.index']] = PACKED[f'targets/{name}.vector'] * 0.001
    else:
        for l in open(f'{D}targets/{name}.target'):
            if l[0] != '#' and l.strip():
                p = l.split(); d[int(p[0])] = [float(x) for x in p[1:4]]
    return d


def coords():
    if os.path.exists(D + '3dobjs/base.npz'): return np.load(D + '3dobjs/base.npz')['coord'].astype(float)
    return np.array([[float(x) for x in l.split()[1:4]] for l in open(D + '3dobjs/base.obj') if l.startswith('v ')])


def macro(sex, wt='averageweight', mus='averagemuscle', age='young'):
    d = target(f'macrodetails/universal-{sex}-{age}-{mus}-{wt}')
    for r in ('african', 'asian', 'caucasian'): d = d + target(f'macrodetails/{r}-{sex}-{age}') / 3
    return d


# ---------- the body the game already has
src = open(sys.argv[1]).read()
head = json.loads(re.search(r'HEAD = (\{.*?\}) as const', src).group(1)); blob = base64.b64decode(re.search(r'BLOB = "([^"]+)"', src).group(1))
at = lambda k, t: np.frombuffer(blob, t, head['at'][k][1], head['at'][k][0])
pos = {k: at(k, '<i2').reshape(-1, 3) / 15000 for k in ('male', 'female')}; nv = head['verts']
V0 = coords(); full = {}
for sex in ('male', 'female'):
    P = V0 + macro(sex); full[sex] = P * FLIP
# Which vertex of the source each of ours came from. The hands were posed and the shoes made, so those match nothing.
from scipy.spatial import cKDTree
def lift(s):  # the game's bodies stand on the ground
    best = None
    for y in np.linspace(0.6, 1.1, 501):
        d, _ = cKDTree(full[s][:13380] + [0, y, 0]).query(pos[s][:nv:9]); m = np.median(d)
        if best is None or m < best[0]: best = (m, y)
    y = best[1]
    for _ in range(8):
        d, i = cKDTree(full[s][:13380] + [0, y, 0]).query(pos[s][:nv]); k = d < 0.004; y += np.median(pos[s][:nv][k, 1] - full[s][i[k], 1] - y)
    return y
A = np.hstack([full[s] + [0, lift(s), 0] for s in pos]); B = np.hstack([pos[s][:nv] for s in pos])
dist, vid = cKDTree(A).query(B); same = dist < 0.0006
heads = at('weight', 'u1').reshape(-1, 3) / 255 * (at('bone', 'u1').reshape(-1, 3) == head['names'].index('head'))
heads = heads.sum(1)
print(f'{same.sum()} of {nv} vertices found; on the head {same[heads > 0.5].sum()} of {(heads > 0.5).sum()}')

skel = json.load(open(D + 'rigs/default.mhskel'))['joints']
PIVOT = {'hips': 'root____head', 'spine': 'spine05____head', 'chest': 'spine03____head', 'neck': 'neck01____head', 'head': 'head____head'}
for s in 'LR': PIVOT |= {'clav' + s: f'clavicle.{s}____head', 'arm' + s: f'upperarm01.{s}____head', 'fore' + s: f'lowerarm01.{s}____head', 'hand' + s: f'wrist.{s}____head', 'fing' + s: f'finger3-1.{s}____head', 'thigh' + s: f'upperleg01.{s}____head', 'shin' + s: f'lowerleg01.{s}____head', 'foot' + s: f'foot.{s}____head', 'toe' + s: f'toe2-1.{s}____head'}
joints = [PIVOT[b] for b in head['names']] + list(head['points'])
W = np.zeros((nv, head['bones'])); np.put_along_axis(W, at('bone', 'u1').reshape(-1, 3).astype(int), at('weight', 'u1').reshape(-1, 3) / 255, 1)


def ours(Z):
    """A target on our own vertices and joints. Made or posed vertices follow the joint they hang on."""
    J = np.array([Z[skel[n]].mean(0) for n in joints]); out = Z[vid].copy(); out[~same] = (W @ J[:head['bones']])[~same]
    return np.vstack([out, J]) * FLIP


both = lambda n: (f'{n.replace("/", "/l-", 1)}', f'{n.replace("/", "/r-", 1)}')
FACE = {
    'eyeBig': both('eyes/eye-scale-incr'), 'eyeApart': both('eyes/eye-trans-out'), 'eyeSlant': (*both('eyes/eye-corner2-up'), *both('eyes/eye-corner1-down')), 'eyeOpen': (*both('eyes/eye-height2-incr'), *both('eyes/eye-height1-incr')), 'eyeBag': both('eyes/eye-bag-incr'),
    'noseUp': ('nose/nose-point-up', 'nose/nose-base-up'), 'noseTip': ('nose/nose-point-width-incr', 'nose/nose-nostrils-width-incr'), 'noseBridge': ('nose/nose-width1-incr', 'nose/nose-width2-incr'), 'noseBent': ('asym/asym-nose-1-r', 'asym/asym-nose-3-r'), 'crooked': ('asym/asym-jaw-1-r', 'asym/asym-mouth-1-r'),
    'round': ('head/head-round',), 'long': ('head/head-rectangular',), 'heart': ('head/head-invertedtriangular',), 'pear': ('head/head-triangular',), 'diamond': ('head/head-diamond',), 'tallHead': ('head/head-scale-vert-incr',),
    'forehead': ('forehead/forehead-scale-vert-incr', 'forehead/forehead-trans-forward'), 'temples': ('forehead/forehead-temple-incr',), 'cheekFull': (*both('cheek/cheek-volume-incr'), *both('cheek/cheek-inner-incr')), 'cleft': ('chin/chin-cleft-incr', 'chin/chin-cleft-incr'), 'pointed': ('chin/chin-triangle',), 'underbite': ('chin/chin-prognathism-incr',),
    'earBig': both('ears/ear-scale-incr'), 'earOut': both('ears/ear-wing-incr'), 'frown': ('mouth/mouth-angles-down', 'eyebrows/eyebrows-angle-down'), 'lines': ('mouth/mouth-laugh-lines-in', 'head/head-age-incr'), 'neckThick': ('neck/neck-scale-horiz-incr', 'neck/neck-back-scale-depth-incr'),
}
BUILD = {
    'shoulders': ('torso/torso-scale-horiz-incr', 'measure/measure-shoulder-dist-incr'), 'vee': ('torso/torso-vshape-incr', 'torso/torso-muscle-dorsi-incr'), 'belly': ('stomach/stomach-pregnant-incr',), 'hips': ('hip/hip-scale-horiz-incr', 'buttocks/buttocks-volume-incr', 'measure/measure-hips-circ-incr'),
    'thighs': ('measure/measure-thigh-circ-incr', 'measure/measure-calf-circ-incr'), 'armsBig': ('measure/measure-upperarm-circ-incr', *both('armslegs/upperarm-shoulder-muscle-incr')), 'legsLong': ('armslegs/upperlegs-height-incr', 'armslegs/lowerlegs-height-incr'), 'trunkLong': ('torso/torso-scale-vert-incr',),
}
shapes = {}
have = set(f[8:-6] for f in PACKED.files if f.endswith('.index')) if PACKED is not None else None
for n, l in (FACE | BUILD).items():
    miss = [t for t in l if have is not None and t not in have]
    if miss: sys.exit(f'{n}: no target {miss}; near: {[t for t in have if miss[0].split("/")[1].split("-")[0] in t and miss[0].split("-")[1] in t][:12]}')
    shapes[('face.' if n in FACE else '') + n] = ours(sum(target(t) for t in l))
# A fuller or a flatter chest, for women.
cup = lambda c: target(f'breast/female-young-averagemuscle-averageweight-{c}cup-averagefirmness')
shapes['bust'] = ours(cup('max'))
# Longer legs lift everybody off the floor, so the floor is put back under them.
foot = [head['names'].index(b) for b in ('footL', 'footR', 'toeL', 'toeR')]
for n in ('legsLong', 'trunkLong', 'hips', 'thighs'): shapes[n][:, 1] -= shapes[n][nv:][foot, 1].mean()

# ---------- small numbers, and only for the vertices that move
out = b''; meta = {}
for n, S in shapes.items():
    m = np.abs(S).max(); q = np.round(S / m * 127).astype('i1'); use = np.flatnonzero(np.abs(q).max(1) > 1); gap = np.diff(np.r_[0, use]); meta[n] = [len(out), len(use), round(float(m / 127), 8)]
    enc = b''.join(bytes([255]) * (g // 255) + bytes([g % 255]) for g in gap); meta[n].insert(1, len(enc)); out += enc + q[use].tobytes(); print(f'{n:14s}{len(use):5d} vertices, up to {m * 1000:5.1f} mm')
open(sys.argv[2], 'w').write('// Generated by tools/people/shapes.py. Do not edit by hand.\n/** Where each shape starts, the bytes of its list of vertices, how many there are, and the size of one step. */\nexport const SHAPES = ' + json.dumps(meta, separators=(',', ':')) + ' as const;\nexport const BLOB = "' + base64.b64encode(out).decode() + '";\n')
print(len(out) // 1024, 'KB raw')
