"""Bakes the MakeHuman base mesh (CC0) into the small blendable body the game uses. See README.md."""
import heapq, json, sys, time
import numpy as np, trimesh
from scipy.interpolate import LinearNDInterpolator
from scipy.sparse import coo_matrix, diags
from mhlib import D, load_obj, macro, target, tris

OUT = sys.argv[1] if len(sys.argv) > 1 else 'body.npz'
LODS = (2740, 700, 300)
BONES = ['hips','spine','chest','neck','head','clavL','armL','foreL','handL','fingL','clavR','armR','foreR','handR','fingR','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR']
PIVOT = {'hips':'root____head','spine':'spine05____head','chest':'spine03____head','neck':'neck01____head','head':'head____head'}
for s in 'LR': PIVOT.update({'clav'+s:f'clavicle.{s}____head','arm'+s:f'upperarm01.{s}____head','fore'+s:f'lowerarm01.{s}____head','hand'+s:f'wrist.{s}____head','fing'+s:f'finger3-1.{s}____head','thigh'+s:f'upperleg01.{s}____head','shin'+s:f'lowerleg01.{s}____head','foot'+s:f'foot.{s}____head','toe'+s:f'toe2-1.{s}____head'})
# Extra points carried through every shape, after the bones: finger tips, knuckles, toe tips, eye centres.
EXTRA = [f'{j}.{s}____{e}' for s in 'LR' for j, e in (('finger3-3','tail'),('finger2-1','head'),('finger5-1','head'),('toe2-3','tail'),('eye','head'))]

t0 = time.time()
V0, _, F = load_obj()
skel = json.load(open(D + 'rigs/default.mhskel'))
jointOf = lambda P, n: P[skel['joints'][n]].mean(0)

# ---------- which vertices: skin that can be seen from outside, plus the eyeballs
B = tris(F['body']); EY = np.vstack([tris(F['helper-l-eye']), tris(F['helper-r-eye'])])
avg = V0 + (macro('male') + macro('female')) / 2
def ao(P, T, verts, N, n=96):
    m = trimesh.Trimesh(P, T, process=False); rng = np.random.default_rng(1)
    d = rng.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); hit = np.zeros(len(verts)); tot = np.zeros(len(verts))
    for v in d:
        c = N[verts] @ v; ok = c > 0.05
        h = m.ray.intersects_any(P[verts][ok] + N[verts][ok] * 0.01 + v * 0.004, np.tile(v, (ok.sum(), 1)))
        w = np.zeros(len(verts)); w[ok] = c[ok] * ~h; hit += w; q = np.zeros(len(verts)); q[ok] = c[ok]; tot += q
    return hit / np.maximum(tot, 1e-6)
def normals(P, T):
    N = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], f)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
allT = np.vstack([B, EY]); used = np.unique(allT); occ = np.zeros(len(V0)); occ[used] = ao(avg, allT, used, normals(avg, allT))
isEye = np.zeros(len(V0), bool); isEye[np.unique(EY)] = True
keep = (occ[allT].max(1) > 0.02) & (avg[allT, 1].max(1) > avg[used, 1].min() + 0.72) & ~(isEye[allT[:, 0]] & (occ[allT].max(1) < 0.12)); T = allT[keep]
ids = np.unique(T); remap = np.full(len(V0), -1); remap[ids] = np.arange(len(ids)); T = remap[T]; nv = len(ids); eye = isEye[ids]; AO = occ[ids]
# Nobody goes barefoot: below the ankle each body gets a shoe, a tube of rings from heel to toe, fitted to its own foot.
RINGS, ROUND = 11, 12; nb0 = nv; SH = 2 * RINGS * ROUND
for f in range(2):
    a = nv + f * RINGS * ROUND; g = lambda r, c: a + r * ROUND + c % ROUND
    T = np.vstack([T, [t for r in range(RINGS - 1) for c in range(ROUND) for t in ((g(r, c), g(r + 1, c), g(r, c + 1)), (g(r, c + 1), g(r + 1, c), g(r + 1, c + 1)))], [(g(0, 0), g(0, c), g(0, c + 1)) for c in range(1, ROUND - 1)], [(g(RINGS - 1, 0), g(RINGS - 1, c + 1), g(RINGS - 1, c)) for c in range(1, ROUND - 1)]])
nv += SH; ring = np.tile(np.repeat(np.linspace(0, 1, RINGS), ROUND), 2); eye = np.r_[eye, np.zeros(SH, bool)]; AO = np.r_[AO, np.full(SH, 0.92)]
def shoes(P):
    out = []; B0 = P[:13380]; sole = B0[:, 1].min()
    for sgn in (1, -1):
        q = B0[(B0[:, 0] * sgn > 0) & (B0[:, 1] < sole + 0.8)]; z0, z1 = q[:, 2].min() - 0.08, q[:, 2].max() + 0.14; ball, heel = q[q[:, 2] > z1 - 0.95], q[q[:, 2] < z0 + 0.7]
        mid = lambda a: (a[:, 0].min() + a[:, 0].max()) / 2; xb, xh, wb, wh = mid(ball), mid(heel), np.ptp(ball[:, 0]) / 2, np.ptp(heel[:, 0]) / 2 * 1.12
        for r in range(RINGS):
            v = r / (RINGS - 1); u = 0.5 - 0.5 * np.cos(np.pi * v); u = 0.6 * v + 0.4 * u; k = np.clip((u - 0.2) / 0.5, 0, 1); k = k * k * (3 - 2 * k)
            tip = max(0.0, 1 - max(0, (u - 0.70) / 0.30)**2.6)**0.5 * max(0.0, 1 - max(0, (0.14 - u) / 0.14)**2.4)**0.5; wide = (wh + (wb - wh) * k) * (0.3 + 0.7 * tip)
            high = (0.72 - 0.34 * np.clip((u - 0.34) / 0.4, 0, 1)) * (0.55 + 0.45 * tip); cx = xh + (xb - xh) * k + 0.05 * sgn * -1 * max(0, u - 0.7) * 2
            for c in range(ROUND):
                a = 2 * np.pi * c / ROUND * 1.0; co, si = np.cos(a), np.sin(a); f = (abs(co)**2.7 + abs(si)**2.7)**(-1 / 2.7); y = si * f; out.append([cx + co * f * wide, sole + 0.26 + (y * high if y > 0 else y * 0.38), z0 + u * (z1 - z0)])
    return np.array(out)
print('visible', nv, len(T), round(time.time() - t0, 1))

# ---------- bone weights, merged down to our skeleton
def mine(b):
    while b:
        s = b[-1] if b[-2:] in ('.L', '.R') else ''; n = b[:-2] if s else b
        for pre, to in (('finger1','hand'),('finger','fing'),('metacarpal','hand'),('wrist','hand'),('lowerarm','fore'),('upperarm','arm'),('shoulder','clav'),('clavicle','clav'),('toe','toe'),('foot','foot'),('lowerleg','shin'),('upperleg','thigh')):
            if n.startswith(pre): return to + s
        if n.startswith('pelvis') or n == 'root': return 'hips'
        if n in ('spine05', 'spine04'): return 'spine'
        if n.startswith('spine') or n == 'breast': return 'chest'
        if n.startswith('neck'): return 'neck'
        if n == 'head': return 'head'
        b = skel['bones'][b]['parent']
W = np.zeros((len(V0), len(BONES)))
for b, l in json.load(open(D + 'rigs/default_weights.mhw'))['weights'].items():
    k = BONES.index(mine(b))
    for v, w in l: W[v, k] += w
W[isEye] = 0; W[isEye, BONES.index('head')] = 1; W = W[ids]; W /= W.sum(1, keepdims=True); WS = np.zeros((SH, len(BONES)))
for i in range(SH): t = np.clip((ring[i] - 0.62) / 0.16, 0, 1); s = 'LR'[i >= SH // 2]; WS[i, BONES.index('toe' + s)] = t; WS[i, BONES.index('foot' + s)] = 1 - t
W = np.vstack([W, WS])

# ---------- shapes
E2 = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E2 = np.unique(np.sort(E2, 1), axis=0)
A = coo_matrix((np.ones(len(E2) * 2), (np.r_[E2[:, 0], E2[:, 1]], np.r_[E2[:, 1], E2[:, 0]])), (nv, nv)).tocsr(); L = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
footW = W[:, [BONES.index(b) for b in ('footL', 'footR', 'toeL', 'toeR')]].sum(1)
def drape(P):
    """How cloth lies over this body: smoothed, never inside it."""
    S = P.copy()
    for _ in range(45): S = L @ S
    N = normals(P, T); d = ((S - P) * N).sum(1); C = S + N * np.maximum(0, 0.05 - d)[:, None]
    for _ in range(6): C = L @ C
    d = ((C - P) * N).sum(1); return C + N * np.maximum(0, 0.03 - d)[:, None]
names = [PIVOT[b] for b in BONES] + EXTRA
def rot(axis, a): x, y, z = axis / np.linalg.norm(axis); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
FW = {}
for b, l in json.load(open(D + 'rigs/default_weights.mhw'))['weights'].items():
    if b.startswith('finger'):
        for v, w in l: FW.setdefault(b, np.zeros(len(V0)))[v] = w
def relax(P):
    """The source hand is spread wide. Bring the fingers together and let them curl a little."""
    P = P.copy(); src = P.copy()
    for s in 'LR':
        j = lambda f, k, e='head': jointOf(src, f'finger{f}-{k}.{s}____{e}'); mid = j(3, 3, 'tail') - j(3, 1); across = j(5, 1) - j(2, 1); palm = np.cross(mid, across) * (1 if s == 'L' else -1)
        for f in (1, 2, 3, 4, 5):
            d = j(f, 3, 'tail') - j(f, 1); d = d - palm * (d @ palm) / (palm @ palm); a = np.arctan2(np.cross(d, mid) @ palm / np.linalg.norm(palm), d @ mid)
            M, t = rot(palm, a * (0.45 if f == 1 else 0.88)), j(f, 1); curl = rot(across, 0.16 * (1 if s == 'L' else -1) * -1)
            chain = []; R, o = M, t - M @ t
            for k in (1, 2, 3):
                if k > 1 and f > 1: c = R @ j(f, k) + o; R2 = curl @ R; o = c - R2 @ j(f, k); R = R2
                chain.append((R, o))
            for k, (R, o) in enumerate(chain): w = FW[f'finger{f}-{k + 1}.{s}'][:, None]; P += w * (src @ R.T + o - src)
        for n in ('finger2-1', 'finger5-1'): pass
    return P
def pack(P): R = relax(P); return np.vstack([R[ids], shoes(P), [jointOf(P if 'finger' in n and '3-3' not in n else R, n) for n in names]])
def ground(Q): Q = Q.copy(); Q[:, 1] -= Q[:nv, 1].min(); return Q
shapes = {}
for sex in ('male', 'female'):
    raw = lambda **k: ground(pack(V0 + macro(sex, **k)))
    b = raw(); shapes[sex] = b
    c = np.zeros_like(b); c[:nv] = drape(b[:nv]) - b[:nv]; c[:nv][W[:, 4] > 0.5] = 0; c[nb0:nv] = 0; shapes[sex + '.cloth'] = c
    for n, k in (('african', dict(race=(1, 0, 0))), ('asian', dict(race=(0, 1, 0))), ('heavy', dict(wt='maxweight')), ('thin', dict(wt='minweight')), ('buff', dict(mus='maxmuscle')), ('old', dict(age='old'))): shapes[f'{sex}.{n}'] = raw(**k) - b
FACE = {'noseWide': ('nose/nose-scale-horiz-incr',), 'noseLong': ('nose/nose-scale-depth-incr', 'nose/nose-scale-vert-incr'), 'noseHump': ('nose/nose-hump-incr',), 'jawWide': ('chin/chin-width-incr', 'chin/chin-bones-incr'), 'chinOut': ('chin/chin-prominent-incr', 'chin/chin-height-incr'), 'square': ('head/head-square',), 'oval': ('head/head-oval',), 'faceFat': ('head/head-fat-incr', 'neck/neck-double-incr'), 'lips': ('mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr'), 'mouthWide': ('mouth/mouth-scale-horiz-incr',), 'brow': ('eyebrows/eyebrows-trans-forward', 'eyebrows/eyebrows-trans-down'), 'smile': ('mouth/mouth-angles-up', 'expression/units/caucasian/mouth-corner-puller', 'eyebrows/eyebrows-angle-up'), 'cheeks': ('cheek/l-cheek-bones-incr', 'cheek/r-cheek-bones-incr')}
for n, l in FACE.items(): Z = sum(target(t) for t in l); shapes['face.' + n] = np.vstack([Z[ids], np.zeros((SH, 3)), [jointOf(Z, q) for q in names]])
ref = (shapes['male'] + shapes['female']) / 2
print('shapes', len(shapes), round(time.time() - t0, 1))

# ---------- one low-poly triangulation that suits every shape, by collapsing edges onto existing vertices
Qs = [shapes['male'], shapes['female'], shapes['male'] + shapes['male.heavy'], shapes['female'] + shapes['female.african'] + shapes['female.thin'], shapes['male'] + shapes['male.cloth'], shapes['female'] + shapes['female.cloth']]
P = np.stack([q[:nv] for q in Qs]); K = len(P); head = W[:, 4]; hand = W[:, [8, 9, 13, 14]].sum(1); front = np.clip(ref[:nv, 2] * 0.9, 0, 1)
eyes = ref[[nv + names.index(f'eye.{s}____head') for s in 'LR']]; lipD = np.r_[np.linalg.norm(target('mouth/mouth-upperlip-volume-incr')[ids] + target('mouth/mouth-lowerlip-volume-incr')[ids], axis=1) > 0.004, np.zeros(SH, bool)]
detail = np.clip(1.6 - np.min([np.linalg.norm((ref[:nv] - e) * [1, 1.5, 1], axis=1) for e in eyes], axis=0) / 0.32, 0, 1) + lipD * 0.8
chest = W[:, 2] * np.clip(ref[:nv, 2] * 0.8, 0, 1); toes = np.clip((footW - .4) * 3, 0, 1)
imp = 1 + 2.5 * chest + 2 * toes + head * (5 + 45 * front + 420 * np.clip(detail, 0, 1)) + hand * 5; imp[eye] = 60
# Head shapes matter most uncovered; bodies are always dressed, so there the draped shapes lead.
Kw = np.ones((K, nv)); Kw[4:] += 2 * (1 - head) * (1 - hand); Kw[:4] *= (0.35 + 0.65 * np.maximum(head, hand))
Quad = np.zeros((nv, K, 4, 4)); Far = np.zeros((nv, K, 4, 4)); impFar = 1 + head * 2 + hand * 2
for k in range(K):
    a, b, c = (P[k][T[:, i]] for i in range(3)); n = np.cross(b - a, c - a); ar = np.linalg.norm(n, axis=1, keepdims=True); n /= ar + 1e-12
    p = np.concatenate([n, -(n * a).sum(1, keepdims=True)], 1); q = p[:, :, None] * p[:, None, :] * ar[:, :, None]
    for i in range(3): np.add.at(Quad[:, k], T[:, i], q * (imp * Kw[k])[T[:, i]][:, None, None]); np.add.at(Far[:, k], T[:, i], q * impFar[T[:, i]][:, None, None])
H = np.concatenate([P, np.ones((K, nv, 1))], 2).transpose(1, 0, 2)
faces = {i: tuple(t) for i, t in enumerate(T.tolist())}; vf = [set() for _ in range(nv)]
for i, t in faces.items():
    for v in t: vf[v].add(i)
nb = [set() for _ in range(nv)]
for a, b in E2.tolist(): nb[a].add(b); nb[b].add(a)
border = np.zeros(nv, bool)
cnt = {}
for t in T.tolist():
    for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): k = (min(a, b), max(a, b)); cnt[k] = cnt.get(k, 0) + 1
for (a, b), n in cnt.items():
    if n == 1: border[a] = border[b] = True
lods = []; stamp = [0] * nv; dead = [False] * nv; heap = []
def cost(u, v): # move u onto v
    if not lods and border[u] and not border[v]: return None
    q = Quad[u] + Quad[v]; h = H[v]; c = float(np.einsum('ki,kij,kj->', h, q, h)); l = P[0, u] - P[0, v]
    return c + (0.004 if lods else 1e-4) * float(l @ l) * float(imp[u]) + (0.12 if lods else 0.0004) * float(np.abs(W[u] - W[v]).sum())
def push(u):
    best = None
    for v in nb[u]:
        c = cost(u, v)
        if c is not None and (best is None or c < best[0]): best = (c, v)
    if best: heapq.heappush(heap, (best[0], u, best[1], stamp[u], stamp[best[1]]))
for u in range(nv): push(u)
def fits(u, v):
    if len(nb[u] & nb[v]) > 2: return False
    fs = [faces[f] for f in vf[u] if v not in faces[f]]
    if not fs: return False
    a = np.array(fs); b = np.where(a == u, v, a)
    for k in (0, 1, 4):
        X, Y = P[k][a], P[k][b]; n0 = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); n1 = np.cross(Y[:, 1] - Y[:, 0], Y[:, 2] - Y[:, 0])
        l0, l1 = np.linalg.norm(n0, axis=1), np.linalg.norm(n1, axis=1)
        if ((n0 * n1).sum(1) < 0.25 * l0 * l1 - 1e-9).any() or (l1 < 1e-5).any(): return False
    return True
want = list(LODS)
while want and heap:
    c, u, v, su, sv = heapq.heappop(heap)
    if dead[u] or dead[v] or su != stamp[u]: continue
    if sv != stamp[v] : push(u); continue
    if not fits(u, v):
        # try the next best neighbour once
        alt = sorted((x for x in ((cost(u, w), w) for w in nb[u] if w != v) if x[0] is not None)); done = False
        for cc, w in alt[:4 if not lods else None]:
            if (lods or cc < c * 6 + 1e-3) and fits(u, w): v = w; done = True; break
        if not done: continue
    for f in list(vf[u]):
        t = faces[f]
        if v in t:
            for x in t: vf[x].discard(f)
            del faces[f]
        else: faces[f] = tuple(v if x == u else x for x in t); vf[v].add(f)
    for x in nb[u]:
        nb[x].discard(u)
        if x != v: nb[x].add(v); nb[v].add(x)
    dead[u] = True; Quad[v] += Quad[u]; Far[v] += Far[u]; stamp[v] += 1; push(v)
    for x in nb[v]: push(x)
    while want and len(faces) <= want[0]:
        lods.append(np.array(list(faces.values()))); print('lod', len(faces), round(time.time() - t0, 1)); want.pop(0)
        if len(lods) == 1: # further off the face stops mattering more than the figure
            Quad = Far; imp = impFar; heap = []
            for f in [f for f, t in faces.items() if eye[t[0]]]:
                for x in faces[f]: vf[x].discard(f); dead[x] = True
                del faces[f]
            nxt = {}
            for t in faces.values():
                for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): nxt[(a, b)] = 1
            open_ = {b: a for a, b in nxt if (b, a) not in nxt}; new = max(faces) + 1 # each hole's edge, walked the other way round
            while open_:
                a, b = open_.popitem(); loop = [a]
                while b in open_ and b != a: loop.append(b); b = open_.pop(b)
                for i in range(1, len(loop) - 1):
                    t = (loop[0], loop[i], loop[i + 1]); faces[new] = t
                    for x in t: vf[x].add(new); nb[x] |= set(t) - {x}
                    new += 1
            for x in range(nv):
                if not dead[x]: push(x)
assert not want, want
vid = np.unique(lods[0]); r2 = np.full(nv, -1); r2[vid] = np.arange(len(vid)); lods = [r2[l] for l in lods]
print('verts', len(vid), 'head', (head[vid] > .5).sum(), 'hands', (hand[vid] > .5).sum())

# ---------- face map: shading, lips, brows and beard, laid round the head by angle and height
hi = (W[:, 4] > 0.5) & (AO > 0.03) & ~eye; R = ref[:nv]; eyeL = ref[nv + names.index('eye.L____head')]; cz = eyeL[2] - 0.75
ang = np.arctan2(R[:, 0], R[:, 2] - cz); y0, y1 = eyeL[1] - 1.45, eyeL[1] + 1.15; S = 128
gx, gy = np.meshgrid((np.arange(S) + .5) / S * np.pi - np.pi / 2, y0 + (np.arange(S) + .5) / S * (y1 - y0))
N = normals(R, T); outer = hi & ((N[:, 0] * np.sin(ang) + N[:, 2] * np.cos(ang)) > -0.1)
lipT = lambda n: np.r_[np.linalg.norm(target('mouth/mouth-' + n + '-volume-incr')[ids], axis=1), np.zeros(SH)]
lip = np.maximum(lipT('upperlip') / lipT('upperlip').max(), lipT('lowerlip') / lipT('lowerlip').max())
AOh = AO.copy(); near = ~hi; AOh[near] = 0.0
pts = np.c_[ang, R[:, 1]][outer]
itp = lambda a: np.nan_to_num(LinearNDInterpolator(pts, a[outer], fill_value=0)(gx, gy))
shade = np.clip(itp(AOh) * 1.12, 0, 1); lips = np.clip(itp(lip) * 2.0 - 0.45, 0, 1)
ex = abs(np.arctan2(eyeL[0], eyeL[2] - cz)); ey = eyeL[1]; ax = np.abs(gx); mouthY = (R[:, 1] * lip**4).sum() / (lip**4).sum()
# brow: an arch that starts thick by the nose and thins outward
s = (ax - ex * 0.42) / (ex * 1.42); arch = ey + 0.25 + 0.05 * np.sin(np.clip(s, 0, 1) * 2.3); th = 0.06 * (1 - 0.65 * np.clip(s, 0, 1)); brow = np.clip(1.25 - np.abs(gy - arch) / th, 0, 1) * np.clip(s * 9 + .6, 0, 1) * np.clip((1 - s) * 6, 0, 1)
beard = np.clip((mouthY + 0.42 + np.clip(ax - 0.75, 0, 9) * 1.35 - gy) / 0.24, 0, 1) * np.clip((gy - (mouthY - 1.15)) / 0.2, 0, 1) * (1 - lips) * np.clip((1.5 - ax) / 0.1, 0, 1)
beard *= np.where((gy > mouthY + 0.05) & (ax < 0.2) & (gy > mouthY + 0.27), 0, 1)
tex = (np.stack([shade, lips, brow, beard], 2) * 255).astype(np.uint8)
np.savez(OUT, vid=vid, eye=eye[vid], AO=AO[vid], W=W[vid], lods=np.array(lods, dtype=object), nb=len(names), names=names, face=tex, faceInfo=np.array([cz, y0, y1, mouthY]), bones=BONES, **{'S.' + k: np.vstack([v[:nv][vid], v[nv:]]) for k, v in shapes.items()}, ref=np.vstack([ref[:nv][vid], ref[nv:]]))
print('done', round(time.time() - t0, 1))
