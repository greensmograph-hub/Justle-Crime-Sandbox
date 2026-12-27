"""Picks and trims the clips. Writes clips.npz for pack.py."""
import sys, numpy as np
from motion import *

def _load_joints(path):
    d = np.load(path, allow_pickle=True)
    n = len(d['vid'])
    return {b: d['ref'][n + i] for i, b in enumerate(BONES)}

# name: take, how to cut it, shortest and longest length in frames, where to look
PICK = {
    # Existing core clips
    'walk': ('07_01', 'walk', 12, 20, 3, 90),
    'stroll': ('35_01', 'walk', 12, 20, 3, 90),
    'swagger': ('91_23', 'walk', 12, 24, 20, 260),
    'run': ('09_06', 'walk', 9, 14, 1, 40),
    'idle': ('77_02', 'idle', 60, 90, 0, 400),
    'idleLady': ('137_37', 'idle', 60, 90, 0, 400),
    'idleTough': ('137_41', 'idle', 60, 90, 0, 400),
    'wait': ('137_28', 'idle', 60, 90, 0, 400),
    'fidget': ('111_28', 'idle', 60, 90, 0, 400),
    'talk': ('19_08', 'idle', 60, 90, 0, 400),
    'argue': ('18_10', 'idle', 60, 90, 0, 400),
    'phone': ('79_36', 'idle', 14, 24, 25, 40),
    'scared': ('142_16', 'idle', 30, 60, 0, 400),
    'box': ('13_17', 'idle', 24, 48, 0, 500),
    'dance': ('55_02', 'idle', 40, 80, 0, 400),
    'fall': ('90_18', 'once', 0, 0, 9, 32),
    # More dancing for a block that has turned into a party: salsa, the Charleston, and the twist and its friends
    'salsa': ('60_01', 'idle', 48, 80, 150, 282),
    'charleston': ('93_03', 'idle', 24, 52, 0, 56),
    'twist': ('15_12', 'idle', 40, 72, 760, 1060),
    # Upper-body gestures & variants (layered across spine)
    'talk2': ('18_08', 'idle', 36, 60, 145, 225),
    'talk3': ('18_09', 'idle', 14, 24, 0, 28),
    'point': ('14_24', 'once', 0, 0, 162, 202),
    'shrug': ('141_21', 'once', 0, 0, 0, 33),
    'wave': ('143_25', 'once', 0, 0, 8, 52),
    'crossArms': ('137_23', 'idle', 40, 72, 60, 400),
    'drink': ('79_38', 'once', 0, 0, 10, 56),
    'handOver': ('22_13', 'once', 0, 0, 12, 60),
    # Lower-body locomotion & turns
    'walkBrisk': ('91_22', 'walk', 12, 20, 20, 220),
    'walkCasual': ('82_08', 'walk', 14, 24, 30, 200),
    'turnSpot': ('69_39', 'turn', 20, 30, 60, 92),
    'stepBack': ('113_01', 'backwalk', 14, 24, 15, 95),
    # Full-body poses & reactions
    'crouchTend': ('69_70', 'idle', 18, 22, 41, 65),
    'leanTable': ('22_18', 'idle', 24, 48, 8, 64),
    'leanWall': ('40_10', 'idle', 36, 56, 40, 102),
    'stagger': ('22_12', 'once', 0, 0, 0, 34),
    # Trade work for the apartment building's repairs (CMU subjects 62, 13, 14 and 15)
    'hammer': ('62_07', 'idle', 30, 48, 30, 110),
    'screwdrive': ('62_04', 'idle', 30, 48, 48, 130),
    'wrench': ('62_02', 'idle', 36, 56, 36, 105),
    'pryNail': ('62_09', 'idle', 30, 50, 40, 100),
    'saw': ('62_03', 'idle', 30, 48, 62, 150),
    'mop': ('14_15', 'idle', 40, 64, 30, 160),
    'sweep': ('13_23', 'idle', 36, 60, 30, 200),
    'wipeWall': ('13_20', 'idle', 36, 60, 340, 470),
    'paintWall': ('15_11', 'idle', 36, 60, 540, 700),
}

def far(t, a0, a1, lo):
    """Walks that begin standing still: only look where they travel."""
    v = np.linalg.norm(t.hip[lo:, [0, 2]] - t.hip[:-lo, [0, 2]], axis=1) / lo * FPS
    ok = np.where(v > 7)[0]
    return (max(a0, ok.min()), min(a1, ok.max())) if len(ok) else (a0, a1)

def best_turn(t, lo, hi, a0, a1):
    """Find a smooth turning-in-place window (high yaw change, low XZ travel)."""
    fwd = t.R[:, 0] @ np.array([0.0, 0.0, 1.0])
    yaws = np.unwrap(np.arctan2(fwd[:, 0], fwd[:, 2]))
    best = None
    a1 = min(a1, len(yaws) - lo - 1)
    for a in range(a0, a1, 2):
        for n in range(lo, min(hi, len(yaws) - a - 1) + 1, 2):
            dy = abs(yaws[a + n] - yaws[a])
            if dy < 0.7:
                continue
            disp = np.linalg.norm((t.hip[a + n] - t.hip[a])[[0, 2]]) / 10.0
            score = disp * 4.0 + 0.5 / (dy + 0.1)
            if best is None or score < best[0]:
                best = (score, a, n)
    return (0.0, best[1], best[2]) if best else (0.0, a0, lo)

def backwalk_loop(t, a, n, fade=5):
    """Loop a backward walk while keeping the body facing forward (+z), not along travel."""
    fwd = (t.R[a:a + n + 1, 0] @ np.array([0.0, 0.0, 1.0])).mean(0)
    y = np.arctan2(fwd[0], fwd[2])
    T = euler(np.array(-y), 1)
    R = T @ t.R[a:a + n + 1]
    h = t.hip[a:a + n + 1] @ T.T
    h = h - h[0] * [1, 0, 1]
    travel = np.linalg.norm((t.hip[a + n] - t.hip[a])[[0, 2]])
    s = np.arange(len(h))[:, None] / (len(h) - 1)
    h = h - s * (h[-1] - h[0]) * [1, 0, 1]
    h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    Q = cont(local(R))
    sign = np.where((Q[-1] * Q[0]).sum(-1, keepdims=True) < 0, -1, 1)
    w = np.linspace(0, 1, n + 1)[:, None, None]
    Q = Q + (Q[0] * sign - Q[-1]) * w
    Q /= np.linalg.norm(Q, axis=-1, keepdims=True)
    h = h + (h[0] - h[-1]) * w[:, 0]
    return Q[:-1], h[:-1], travel

def build_clips(J):
    out = {}
    for name, (take, kind, lo, hi, a0, a1) in PICK.items():
        t = Take(take, J)
        if kind == 'once':
            a1 = min(a1, len(t.R) - 1)
            R, h = t.face(False, a0, a1)
            y = np.arctan2(R[0, 0][0, 2], R[0, 0][2, 2])
            T = euler(np.array(-y), 1)
            Q, h = cont(local(T @ R)), (h - h[0] * [1, 0, 1]) @ T.T
            travel = 0.0
            c = 0.0
            a = a0
        elif kind == 'turn':
            c, a, k = best_turn(t, lo, hi, a0, a1)
            R = t.R[a:a + k + 1]
            h = t.hip[a:a + k + 1]
            # Turn each frame so hips keep facing +z (feet step underneath to rotate on the spot)
            fwd = R[:, 0] @ np.array([0.0, 0.0, 1.0])
            yaws = np.arctan2(fwd[:, 0], fwd[:, 2])
            R2 = np.array([euler(np.array(-yaws[i]), 1) @ R[i] for i in range(len(R))])
            h2 = np.array([(h[i] - h[0] * [1, 0, 1]) @ euler(np.array(-yaws[i]), 1).T for i in range(len(R))])
            h2[:, [0, 2]] -= h2[:, [0, 2]].mean(0)
            Q = cont(local(R2))
            w = np.clip((np.arange(k + 1) - (k - 5)) / 5, 0, 1)[:, None, None]
            sign = np.where((Q[-1] * Q[0]).sum(-1, keepdims=True) < 0, -1, 1)
            Q = Q + (Q[0] * sign - Q[-1]) * w
            Q /= np.linalg.norm(Q, axis=-1, keepdims=True)
            h2 = h2 + (h2[0] - h2[-1]) * w[:, 0]
            Q, h, travel = Q[:-1], h2[:-1], 0.0
        elif kind == 'backwalk':
            a0, a1 = far(t, a0, a1, lo)
            c, a, k = bestLoop(t, lo, hi, a0, a1)
            Q, h, travel = backwalk_loop(t, a, k)
        else:
            if kind == 'walk':
                a0, a1 = far(t, a0, a1, lo)
            c, a, k = bestLoop(t, lo, hi, a0, a1)
            Q, h = loop(t, a, k, kind == 'walk', 7)
            travel = t.travel if kind == 'walk' else 0.0
        print(f'{name:11} {take} from {a:3d} for {len(Q):2d} frames, mismatch {c:.2f}, travel {travel / 10:.2f} m')
        out[name] = Q
        out[name + '.hip'] = h
        out[name + '.travel'] = travel
    # One punch: the right hand's fastest reach in the boxing take.
    t = Take('13_17', J)
    reach = np.linalg.norm(t.hand[:, [0, 2]], axis=1)
    g = reach[4:] - reach[:-4]
    p = int(np.argmax(g[20:-20])) + 24
    a = p - 7
    R, h = t.face(False, a, a + 14)
    v = t.hand[p] - t.hand[p - 6]
    y = np.arctan2(v[0], v[2])
    T = euler(np.array(-y), 1)
    R = T @ t.R[a:a + 15]
    h = (t.hip[a:a + 15] - t.hip[a] * [1, 0, 1]) @ T.T
    out['punch'] = cont(local(R))
    out['punch.hip'] = h
    out['punch.travel'] = 0.0
    print('punch peak', p)
    return out

if __name__ == '__main__':
    np.savez(sys.argv[2], **build_clips(_load_joints(sys.argv[1])))
