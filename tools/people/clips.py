"""Picks and trims the clips. Writes clips.npz for pack.py."""
import sys, numpy as np
from motion import *
d = np.load(sys.argv[1], allow_pickle=True); n = len(d['vid']); J = {b: d['ref'][n + i] for i, b in enumerate(BONES)}
# name: take, how to cut it, shortest and longest length in frames, where to look
PICK = {
    'walk': ('07_01', 'walk', 12, 20, 3, 90), 'stroll': ('35_01', 'walk', 12, 20, 3, 90), 'swagger': ('91_23', 'walk', 12, 24, 20, 260), 'run': ('09_06', 'walk', 9, 14, 1, 40),
    'idle': ('77_02', 'idle', 60, 90, 0, 400), 'idleLady': ('137_37', 'idle', 60, 90, 0, 400), 'idleTough': ('137_41', 'idle', 60, 90, 0, 400), 'wait': ('137_28', 'idle', 60, 90, 0, 400), 'fidget': ('111_28', 'idle', 60, 90, 0, 400),
    'talk': ('19_08', 'idle', 60, 90, 0, 400), 'argue': ('18_10', 'idle', 60, 90, 0, 400), 'phone': ('79_36', 'idle', 14, 24, 25, 40), 'scared': ('142_16', 'idle', 30, 60, 0, 400),
    'box': ('13_17', 'idle', 24, 48, 0, 500), 'dance': ('55_02', 'idle', 40, 80, 0, 400), 'fall': ('90_18', 'once', 0, 0, 9, 32),
}
def far(t, a0, a1, lo):
    """Walks that begin standing still: only look where they travel."""
    v = np.linalg.norm(t.hip[lo:, [0, 2]] - t.hip[:-lo, [0, 2]], axis=1) / lo * FPS; ok = np.where(v > 7)[0]; return (max(a0, ok.min()), min(a1, ok.max())) if len(ok) else (a0, a1)
out = {}
for name, (take, kind, lo, hi, a0, a1) in PICK.items():
    t = Take(take, J)
    if kind == 'once':
        a1 = min(a1, len(t.R) - 1); R, h = t.face(False, a0, a1); y = np.arctan2(R[0, 0][0, 2], R[0, 0][2, 2]); T = euler(np.array(-y), 1); Q, h = cont(local(T @ R)), (h - h[0] * [1, 0, 1]) @ T.T; travel = 0; c = 0; a = a0
    else:
        if kind == 'walk': a0, a1 = far(t, a0, a1, lo)
        c, a, k = bestLoop(t, lo, hi, a0, a1); Q, h = loop(t, a, k, kind == 'walk', 7); travel = t.travel if kind == 'walk' else 0
    print(f'{name:9} {take} from {a} for {len(Q)} frames, mismatch {c:.2f}, travel {travel / 10:.2f} m'); out[name] = Q; out[name + '.hip'] = h; out[name + '.travel'] = travel
# One punch: the right hand's fastest reach in the boxing take.
t = Take('13_17', J); reach = np.linalg.norm(t.hand[:, [0, 2]], axis=1); g = reach[4:] - reach[:-4]; p = int(np.argmax(g[20:-20])) + 24; a = p - 7; R, h = t.face(False, a, a + 14)
v = t.hand[p] - t.hand[p - 6]; y = np.arctan2(v[0], v[2]); T = euler(np.array(-y), 1); R = T @ t.R[a:a + 15]; h = (t.hip[a:a + 15] - t.hip[a] * [1, 0, 1]) @ T.T; out['punch'] = cont(local(R)); out['punch.hip'] = h; out['punch.travel'] = 0; print('punch peak', p)
np.savez(sys.argv[2], **out)
