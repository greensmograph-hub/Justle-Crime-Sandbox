"""Turns Carnegie Mellon motion capture (BVH) into short looping clips for our skeleton. See README.md."""
import os, sys, numpy as np
from body_bones import BONES, PARENT, FROM, NEXT
SRC = os.environ.get('CMU', 'cmu'); FPS = 15

def euler(a, ax):
    c, s = np.cos(a), np.sin(a); R = np.zeros(a.shape + (3, 3)); i, j = [(1, 2), (2, 0), (0, 1)][ax]
    R[..., ax, ax] = 1; R[..., i, i] = c; R[..., j, j] = c; R[..., i, j] = -s; R[..., j, i] = s; return R
def read(name, step=8):
    """Global rotation and position of every joint, frame 0 being the T-pose, then 15 frames a second."""
    L = open(f'{SRC}/{name}.bvh').read().split('MOTION'); par, off, names, chan, stack = [], [], [], [], []
    for l in L[0].splitlines():
        p = l.split()
        if not p: continue
        if p[0] in ('ROOT', 'JOINT', 'End'): names.append(p[1] if p[0] != 'End' else names[stack[-1]] + '_end'); par.append(stack[-1] if stack else -1); chan.append(0); off.append(None); cur = len(names) - 1
        elif p[0] == '{': stack.append(cur)
        elif p[0] == '}': stack.pop()
        elif p[0] == 'OFFSET': off[cur] = [float(x) for x in p[1:]]
        elif p[0] == 'CHANNELS': chan[cur] = int(p[1])
    rows = [l for l in L[1].strip().splitlines()[2:] if l.strip()]
    M = np.array([[float(x) for x in l.split()] for l in rows[:1] + rows[1::step]]); at = 0; G, P = [], []
    for i, n in enumerate(names):
        o = np.array(off[i]); R = np.tile(np.eye(3), (len(M), 1, 1)); t = np.tile(o, (len(M), 1))
        if chan[i] == 6: t = M[:, at:at + 3]; at += 3
        if chan[i]: z, y, x = np.radians(M[:, at:at + 3]).T; at += 3; R = euler(z, 2) @ euler(y, 1) @ euler(x, 0)
        if par[i] < 0: G.append(R); P.append(t)
        else: G.append(G[par[i]] @ R); P.append(P[par[i]] + np.einsum('fij,fj->fi', G[par[i]], t))
    ix = {n: i for i, n in enumerate(names)}; return ix, np.stack(G, 1), np.stack(P, 1)
def between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def quat(R):
    w = np.sqrt(np.maximum(0, 1 + R[..., 0, 0] + R[..., 1, 1] + R[..., 2, 2])) / 2; x = np.sqrt(np.maximum(0, 1 + R[..., 0, 0] - R[..., 1, 1] - R[..., 2, 2])) / 2; y = np.sqrt(np.maximum(0, 1 - R[..., 0, 0] + R[..., 1, 1] - R[..., 2, 2])) / 2; z = np.sqrt(np.maximum(0, 1 - R[..., 0, 0] - R[..., 1, 1] + R[..., 2, 2])) / 2
    q = np.stack([np.copysign(x, R[..., 2, 1] - R[..., 1, 2]), np.copysign(y, R[..., 0, 2] - R[..., 2, 0]), np.copysign(z, R[..., 1, 0] - R[..., 0, 1]), w], -1); return q / np.linalg.norm(q, axis=-1, keepdims=True)
def matrix(q):
    x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)

class Take:
    def __init__(self, name, J, step=8):
        """J holds our own joint positions at rest, so limbs can be lined up with the actor's T-pose."""
        ix, G, P = read(name, step); leg = P[0, ix['LeftUpLeg'], 1] - P[0, ix['LeftFoot'], 1]; mineLeg = J['thighL'][1] - J['footL'][1]; self.k = k = mineLeg / leg
        inv = np.swapaxes(G[0], -1, -2); D = np.einsum('fjab,jbc->fjac', G, inv); R = np.zeros((len(G) - 1, len(BONES), 3, 3)); A = {}
        for b in BONES:
            if FROM[b] is None: R[:, BONES.index(b)] = R[:, BONES.index(PARENT[b])]; continue
            a = np.eye(3)
            if b in NEXT:
                mb, vb = NEXT[b]; d0 = J[mb] - J[b]; d1 = P[0, ix[vb]] - P[0, ix[FROM[b]]]
                if b[:4] == 'foot': d0 = d0 * [1, 0, 1]; d1 = d1 * [1, 0, 1]
                a = between(d0, d1)
            elif b[:4] in ('hand', 'toeL', 'toeR'): a = A[PARENT[b]]
            A[b] = a; R[:, BONES.index(b)] = D[1:, ix[FROM[b]]] @ a
        self.R = R; self.hip = (P[1:, ix['Hips']] - P[0, ix['Hips']] * [0, 1, 0]) * k; self.floor = (P[1:, [ix['LeftToeBase'], ix['RightToeBase']], 1].min(1) - P[0, ix['LeftToeBase'], 1]) * k
        self.hand = P[1:, ix['RightHand']] - P[1:, ix['Hips']]
    def face(self, walking, a, b):
        """Turn the whole take so it heads along +z, and drop the travel."""
        d = self.hip[b] - self.hip[a] if walking else (self.R[a:b, 0] @ np.array([0, 0, 1.0])).mean(0); y = np.arctan2(d[0], d[2]); T = euler(np.array(-y), 1); R = T @ self.R[a:b + 1]; h = self.hip[a:b + 1] @ T.T; h = h - h[0] * [1, 0, 1]
        self.travel = np.linalg.norm((self.hip[b] - self.hip[a])[[0, 2]]); n = np.arange(len(h))[:, None] / (len(h) - 1)
        if walking: h = h - n * (h[-1] - h[0]) * [1, 0, 1]
        h[:, [0, 2]] -= h[:, [0, 2]].mean(0); return R, h
def local(R): return quat(np.stack([R[:, i] if PARENT[b] is None else np.swapaxes(R[:, BONES.index(PARENT[b])], -1, -2) @ R[:, i] for i, b in enumerate(BONES)], 1))
def cont(Q):
    for f in range(1, len(Q)): Q[f] *= np.where((Q[f] * Q[f - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    return Q
def bestLoop(t, lo, hi, a0, a1, face=None):
    """The start and length whose ends match best, in pose and in speed."""
    X = np.concatenate([t.R.reshape(len(t.R), -1), t.hip[:, 1:2] * 0.3], 1); V = np.gradient(X, axis=0) * 2; best = None
    for a in range(a0, min(a1, len(X) - lo - 1)):
        for n in range(lo, min(hi, len(X) - a - 1) + 1):
            c = ((X[a] - X[a + n])**2).sum() + ((V[a] - V[a + n])**2).sum()
            if best is None or c < best[0]: best = (c, a, n)
    return best
def loop(t, a, n, walking, fade=4):
    R, h = t.face(walking, a, a + n); Q = cont(local(R)); d = np.linspace(0, 1, n + 1)[:, None, None]; end = Q[-1] * np.where((Q[-1] * Q[0]).sum(-1, keepdims=True) < 0, -1, 1); sign = np.where((Q[-1] * Q[0]).sum(-1, keepdims=True) < 0, -1, 1)
    w = np.clip((np.arange(n + 1) - (n - fade)) / fade, 0, 1)[:, None, None] if not walking else d
    Q = Q + (Q[0] * sign - Q[-1]) * w; Q /= np.linalg.norm(Q, axis=-1, keepdims=True); h = h + (h[0] - h[-1]) * w[:, 0]
    return Q[:-1], h[:-1]
