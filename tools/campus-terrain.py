"""生成 js/08-campus-data.js：校园的真实地形、道路、湖岸和边界。
用法：python tools/campus-terrain.py <资料目录> <A 区采样 json> [预览图.png]
资料目录里要有 osm.json（Overpass 导出）、cop30.npz（Copernicus DEM GLO-30 裁片）、spots.json（建成后海拔抽查点）、layout.py（坐标换算）。资料不进仓库。
游戏坐标 = 真实坐标 + (66, 94)，y = 海拔 - 25 m。GLO-30 里含树和楼、也早于部分填挖方，所以只取它的大形状，用抽查点做平滑偏差修正；
湖面、楼地基是水平的，路面沿线平滑、限坡；其余地面用“保留自然起伏的薄膜”接起来。
Contains modified Copernicus DEM GLO-30 data; map data (c) OpenStreetMap contributors (ODbL)."""
import sys, os, json, math, io, contextlib
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.ndimage import gaussian_filter
from scipy.interpolate import RBFInterpolator
real, azf = sys.argv[1], sys.argv[2]
here = os.getcwd(); os.chdir(real)
with contextlib.redirect_stdout(io.StringIO()): exec(open('layout.py').read().split("ns=[n for n")[0])
spots = json.load(open('spots.json', encoding='utf-8'))['spots']; os.chdir(here)
AZ = json.load(open(azf)); FR = AZ['frames']
DX, DZ, SEA = 66, 94, 25
X0, Z0, C, NX, NZ = -656, -572, 4, 331, 208
gx, gz = X0 + np.arange(NX) * C, Z0 + np.arange(NZ) * C; GX, GZ = np.meshgrid(gx, gz)
G = lambda P: [(a + DX, b + DZ) for a, b in P]
WAY = {w['id']: (T(w), G(map(xz, w['nodes'])), w['nodes']) for w in W}
short = lambda s: next(i for i in WAY if str(i).endswith(s) and len(str(i)) >= 9)

# ---- 1. natural ground: smoothed DEM minus a smooth offset fitted at the check points
m = 60; ex, ez = np.arange(X0 - m * C, X0 + (NX + m) * C, C), np.arange(Z0 - m * C, Z0 + (NZ + m) * C, C)
raw = np.array([[at(x - DX, z - DZ) for x in ex] for z in ez]); sm = gaussian_filter(raw, 26 / C)
smp = lambda A, x, z: float(A[int(round((z - ez[0]) / C)), int(round((x - ex[0]) / C))])
P, V = [], []
for s in spots:
    if s['n'] == 'LY1 前': continue   # marked uncertain, and 8 m off every reading round it (LY1 西路, LY2 前, 湖西公园): left out
    x, z = s['real'][0] + DX, s['real'][1] + DZ; P.append((x, z)); V.append(smp(sm, x, z) - s['h'])
# no check points along the west and north roads: assume the offset the untouched hill top shows (about 5 m). This is a guess.
for q in [(-640, 60), (-590, -120), (-540, -330), (-440, -500), (-250, -520), (-50, -520), (150, -520), (350, -500), (580, -520), (-450, 200), (-560, 200)]: P.append(q); V.append(6.0 if q[0] < 300 else 5.0)
rbf = RBFInterpolator(np.array(P, float), np.array(V), kernel='thin_plate_spline', smoothing=40)
nat = sm[m:m + NZ, m:m + NX] - rbf(np.c_[GX.ravel(), GZ.ravel()]).reshape(GX.shape) - SEA
nat = np.maximum(gaussian_filter(nat, 2), -8.6)
sw = np.clip((Z0 + (NZ - 1) * C - GZ) / 120, 0, 1); sw = sw * sw * (3 - 2 * sw); nat = np.where((GX < -120) & (nat > 0), nat * sw, nat)   # south-west: down to the flat land by the old straight road
S = lambda A, x, z: float(A[int(np.clip(round((z - Z0) / C), 0, NZ - 1)), int(np.clip(round((x - X0) / C), 0, NX - 1))])

# ---- 2. level pads: buildings, courts, field (x, z, width, depth, degrees, height above y = 0; None: the mean of the natural ground)
WATER = -7.7
pads = []
def pad(k, w, d, y=None, dx=0, dz=0, r=0):
    x, z, a = FR[k]; a += r; c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); pads.append([k, x + dx, z + dz, w, d, a, y])
for k, y in dict(LY1=None, LY2=3, LY4=-1.8, LY5=-2, LY6=None, LY7=None, LY8=None, LY9=None).items():   # the two arms of the cross, and the corner on the east side where the way in is (js/09-ly.js)
    r = 24 if k == 'LY1' else 45 if k in ('LY5', 'LY9') else 38; t, lx, lz = math.radians(r), *((27, 30.2) if k == 'LY1' else (22.7, 22.7)); h = 14
    if y is None: y = float(np.mean([S(nat, FR[k][0] + a, FR[k][1] + b) for a in (-15, 0, 15) for b in (-15, 0, 15)]))
    pad(k, lx * 2 + 5, 20, y, r=r); pad(k, 20, lz * 2 + 5, y, r=r); pad(k, 20, 20, y, dx=h * math.cos(t) + h * math.sin(t), dz=h * math.sin(t) - h * math.cos(t), r=r)
pad('LY3', 62, 70, 3, r=-7.7); pads.append(['LY3f', 65, -243, 68, 46, -7.7, 3])
# the D blocks: the box round the four wings, in the block's own directions: x0, x1, z0, z1 of js/09-dzone.js, its angle, height
for k, (x0, x1, y0, y1, r, y) in dict(D1=(-40.4, 37.8, -27.1, 27, -18.7, -2), D2=(-40.8, 37.2, -27.3, 27.9, -17.6, -2), D3=(-35.8, 39, -27.2, 29, -14.6, -2), D4=(-44.9, 38.9, -27.3, 28, 7.1, -2), D5=(-39.7, 45.5, -27.5, 27.8, 11.2, None)).items():
    mx, mz, t = (x0 + x1) / 2, (y0 + y1) / 2, math.radians(r); pad(k, x1 - x0 + 5, y1 - y0 + 5, y, dx=mx * math.cos(t) - mz * math.sin(t), dz=mx * math.sin(t) + mz * math.cos(t), r=r)
pads += [['D6', *FR['D6'][:2], 56, 56, 43, -2], ['B1', FR['B1'][0] + 1, FR['B1'][1] + 8, 132, 78, .5, -2.6], ['COURTS', *FR['COURTS'][:2], 131, 77, 0, -4], ['FIELD', *FR['FIELD'][:2], 112, 176, 11.2, -6]]
pads += [['AUDI', *FR['AUDI'][:2], 46, 48, -33.9, 2.6], ['AUDIP', FR['AUDI'][0] + 17.3, FR['AUDI'][1] + 25.7, 52, 44, -33.9, 2.6]]   # the hall and its forecourt
ia = lambda t, r: (-236.2 + r * math.sin(math.radians(t)), 8.3 + r * math.cos(math.radians(t)))
for t in range(-28, 57, 6): p = ia(t, 121); pads.append(['IAEC', p[0], p[1], 17, 44, -t, 6])
pads.append(['HILL', *FR['HILL'][:2], 34, 34, 0, 42])
for i in range(7): pad('P%d' % i, 52, 48, None, r=-FR['P%d' % i][2])
pads.append(['WLOT', -211.5, 198, 41, 19, 0, 1.9])   # the west car park
pads.append(['LYC', 186, -332.5, 34, 21, 0, None])   # the ball court between LY8 and LY9 (seen from the air, not mapped: the exact place is a guess)

# ---- 3. the road network
KEEP = {}   # id -> (kind, width)
def add(kind, w, *ids):
    for i in ids: KEEP[short(i)] = (kind, w)
for i, (t, P, n) in WAY.items():      # Jalan and Persiaran Sunsuria round the campus, with their roundabouts
    if t.get('highway') == 'tertiary' and all(-660 < p[0] < 664 and -572 < p[1] < 300 for p in P) and not str(i).endswith(('42224', '86480', '86481')): KEEP[i] = ('main', 9 if t.get('junction') else 8)
add('road', 8, '34071'); add('prom', 12, '04004')
for i, (t, P, n) in WAY.items():
    if i in KEEP: continue
    h = t.get('highway'); cx, cz = np.mean([p[0] for p in P]), np.mean([p[1] for p in P])
    if not h or not (-600 < cx < 566 and -400 < cz < 250): continue
    if min(p[0] for p in P) < -600 or max(p[1] for p in P) > 256: 
        if h != 'footway': continue
    if h in ('service', 'residential'): KEEP[i] = ('road', 5.5 if t.get('service') == 'parking_aisle' else 6.5)
    elif h in ('footway', 'steps'): KEEP[i] = ('path', 3.2)
for i in list(KEEP):
    if str(i)[-5:] in ('17094', '91440', '34073', '90736'): KEEP.pop(i)      # the bridge has its own deck
LAKEP = {short(k) for k in ('95485', '74424', '17095')}
for i in LAKEP: KEEP[i] = ('lake', 4.4)
use = {}
for i in KEEP:
    for n in set(WAY[i][2]): use[n] = use.get(n, 0) + 1
def spline(P, closed=False, step=4):
    """Catmull-Rom through every node (junctions stay where they are), about `step` metres between samples"""
    out, n = [], len(P)
    g = lambda i: P[i % (n - 1)] if closed else P[min(max(i, 0), n - 1)]
    for i in range(n - 1):
        a, b, c, d = map(np.array, (g(i - 1), g(i), g(i + 1), g(i + 2))); l = math.dist(b, c); m = max(1, round(l / step))
        k0, k1 = min(1, l / max(1e-6, math.dist(a, b))), min(1, l / max(1e-6, math.dist(c, d)))   # short tangents beside long pieces: no overshoot
        t0, t1 = (c - a) / 2 * min(1, k0 + .0), (d - b) / 2 * min(1, k1 + .0)
        ml = l * .9; t0 = t0 * min(1, ml / (np.linalg.norm(t0) + 1e-9)); t1 = t1 * min(1, ml / (np.linalg.norm(t1) + 1e-9))
        for k in range(m):
            t = k / m; out.append(tuple((2*t**3 - 3*t*t + 1) * b + (t**3 - 2*t*t + t) * t0 + (3*t*t - 2*t**3) * c + (t**3 - t*t) * t1))
    out.append(tuple(P[-1])); return out
roads = []
for i, (kind, w) in KEEP.items():
    t, P, n = WAY[i]; closed = n[0] == n[-1]
    if str(i).endswith('852032'):   # past the exchange centre's porch: 4.5 m further out than drawn, or its columns stand in the road
        P = [(x, z + 4.5 * max(0, 1 - max(0, abs(x + 240) - 14) / 22)) if z < 160 else (x, z) for x, z in P]
    roads.append(dict(id=str(i), kind=kind, w=w, p=spline(P, closed)))
roads.append(dict(id='garage', kind='road', w=6, p=spline([tuple(p) for p in AZ['garage']])))
# the graduate centre's own service road (planned, position guessed); '@' ends snap to the nearest sample of a road that is there already
def snap(p): return min((q for r in roads for q in r['p'] if r['kind'] in ('road', 'main')), key=lambda q: math.dist(p, q))
for k, w, P, a, b in [('grad0', 6.5, [(-500, 43), (-480, 24), (-473.5, 4), (-473.5, -10), (-474, -26), (-481, -43), (-500, -50), (-530, -51), (-560, -50)], 1, 1),
                      ('grad1', 6, [(-473.5, -10), (-440, -10), (-414, -10), (-406.5, -3), (-405.5, 14), (-400, 24), (-388, 28), (-372, 28)], 1, 0),
                      ('grad2', 6, [(-476, 16), (-490, 16.5), (-508, 16.5)], 1, 0), ('grad3', 6, [(-462, 65), (-452, 54), (-440, 52)], 1, 0), ('grad4', 6, [(-398, 104), (-388, 95), (-384, 91)], 1, 0)]:
    if a: P[0] = snap(P[0])
    if b: P[-1] = snap(P[-1])
    roads.append(dict(id=k, kind='road', w=w, p=spline(P)))
# the dormitories stand at their full size: where a mapped road runs closer than about a kerb's width to one of their corners, it bends away. (x, z, which way, by how much), the same for every way there, so junctions stay joined
BEND = [(462, -192, .1, -1, 1.5), (490, -187, .26, -.97, .8), (482.5, -248, .3, -.95, 2.8), (10, -209, .43, .9, 2.8), (229, -232, 1, -.2, 1.8), (153, -256, 1, 0, 1.4), (17, -245, 1, -.25, 2), (245, -324, 1, 0, 1.8), (122, -220, .21, .98, 3.8), (-35, -218, 1, -.12, 1.5), (-71, -189, .17, .99, 1.4)]
def bend(p):
    x, z = p
    for bx, bz, dx, dz, m in BEND:
        t = max(0, 1 - math.dist(p, (bx, bz)) / 26); f = m * t * t * (3 - 2 * t); x += dx * f; z += dz * f
    return (x, z)
for r in roads:
    if r['kind'] != 'main': r['p'] = [bend(p) for p in r['p']]
    if r['id'].endswith('495481'): r['w'] = 4.6   # a lane between two blocks about 6 m apart
# paths and the lake walk keep clear of the carriageways they run along, and paths clear of the lake walk (as mapped, some lie on the kerb): pushed out sideways, less and less toward their ends
def clear(movers, others, rim):
    for r in roads:
        if r['kind'] not in movers: continue
        P = [np.array(p, float) for p in r['p']]; n = len(P); s = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(P, P[1:])])]; loop = math.dist(P[0], P[-1]) < .1; off = np.zeros((n, 2))
        for k in range(n):
            t = P[min(n - 1, k + 1)] - P[max(0, k - 1)]; t = t / (np.linalg.norm(t) or 1); best = None
            for o in roads:
                if o['kind'] not in others or o is r: continue
                need = (r['w'] + o['w']) / 2 + rim[o['kind']]
                for a, b in zip(o['p'], o['p'][1:]):
                    a, b = np.array(a), np.array(b); l = np.linalg.norm(b - a) or 1; u = (b - a) / l; q = a + u * min(l, max(0, (P[k] - a) @ u)); d = np.linalg.norm(P[k] - q)
                    if d < need and abs(u @ t) > .85 and d > .3 and (best is None or need - d > best[0]): best = (need - d, (P[k] - q) / d)
            if best: off[k] = best[0] * best[1]
        if not off.any(): continue
        for it in range(6): off = np.array([off[k] if (k in (0, n - 1) and not loop) else .25 * off[k - 1 if k else n - 2] + .5 * off[k] + .25 * off[k + 1 if k < n - 1 else 1] for k in range(n)])
        J = {(round(p[0], 1), round(p[1], 1)) for o in roads if o is not r for p in o['p']}   # points shared with another way stay
        at = [s[k] for k in range(n) if (round(P[k][0], 1), round(P[k][1], 1)) in J] + ([] if loop else [s[0], s[-1]])
        for k in range(n): f = min(1, min([abs(s[k] - q) for q in at] or [99]) / 14); off[k] *= f * f * (3 - 2 * f)
        print('moved', r['kind'], r['id'][-6:], 'by up to', round(float(np.hypot(*off.T).max()), 1)); r['p'] = [tuple(p + o) for p, o in zip(P, off)]
clear(('lake',), ('road', 'main'), dict(road=2.9, main=2.9)); clear(('path',), ('road', 'main', 'lake'), dict(road=2.6, main=2.6, lake=1.6))

# ---- 4. road heights: one height per sample, shared where ways meet; close to the target, smooth, never steeper than GMAX
key = {}; nodes = []
def nid(p):
    k = (round(p[0], 1), round(p[1], 1))
    if k not in key: key[k] = len(nodes); nodes.append(p)
    return key[k]
for r in roads: r['n'] = [nid(p) for p in r['p']]
N = len(nodes); tgt = np.zeros(N); wt = np.full(N, .02)
def padDist(q, x, z, mg=0):
    c, s = math.cos(math.radians(q[5])), math.sin(math.radians(q[5])); dx, dz = x - q[1], z - q[2]
    u, v = dx * c + dz * s, -dx * s + dz * c; return math.hypot(max(0, abs(u) - q[3] / 2 - mg), max(0, abs(v) - q[4] / 2 - mg))
for q in pads:
    if q[6] is None:
        q[6] = float(np.mean([S(nat, q[1] + a, q[2] + b) for a in (-15, 0, 15) for b in (-15, 0, 15)]))
azw = np.zeros((NZ, NX)); azh = np.zeros((NZ, NX))
for x, z, w, h in AZ['A']: azw[int((z - Z0) / C), int((x - X0) / C)] = w; azh[int((z - Z0) / C), int((x - X0) / C)] = h
lake = WAY[544590729][1]
# the lake walk hugs the shore, in places 3 m on the wet side of the outline as mapped: the shore gives way to it
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
_pg = Polygon(lake).buffer(0).difference(unary_union([LineString(r['p']).buffer(3.3) for r in roads if r['id'].endswith('495485')]))
_pg = max(_pg.geoms, key=lambda g: g.area) if hasattr(_pg, 'geoms') else _pg
lake = [tuple(p) for p in _pg.simplify(.35).exterior.coords]; print('lake points', len(lake), 'area', round(_pg.area), 'was', round(Polygon(WAY[544590729][1]).area))
from matplotlib.path import Path
lakeP = Path(lake); inlake = lakeP.contains_points(np.c_[GX.ravel(), GZ.ravel()]).reshape(GX.shape)
L = np.array(lake); seg = lambda x, z: min(math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1])) for a, b in zip(L, L[1:]) for t in [max(0, min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (((b - a) ** 2).sum() or 1)))])
for k, (x, z) in enumerate(nodes):
    tgt[k] = S(nat, x, z)
    if S(azw, x, z) > .5: tgt[k], wt[k] = S(azh, x, z), 5
    for q in pads:
        if padDist(q, x, z) < 3: tgt[k], wt[k] = q[6], 6 if q[0] == 'LY3f' else 1
    if z > 240 and x > -120: tgt[k], wt[k] = (-.8, 1) if x < 400 else (0, 3)
    if z >= 254: tgt[k], wt[k] = 0, 50
for r in roads:
    if r['kind'] == 'lake':
        for k in r['n']:
            if seg(*nodes[k]) < 9: tgt[k], wt[k] = WATER + .9, .3
    if r['id'].endswith('17095'):
        tgt[r['n'][0]], wt[r['n'][0]] = WATER + .5, 5
for s in spots:   # a check point beside a road holds the road there
    if s.get('uncertain') or s['n'] == 'LY1 前': continue
    x, z = s['real'][0] + DX, s['real'][1] + DZ; d, k = min((math.dist(nodes[k], (x, z)), k) for k in range(N))
    if d < 14 and wt[k] < 1: tgt[k], wt[k] = s['h'] - SEA, 1.5; print('held at', s['n'], round(d, 1))
rows, cols, val, rhs = [], [], [], []; e = 0
def eq(idx, co, b, w):
    global e
    for i, c in zip(idx, co): rows.append(e); cols.append(i); val.append(c * w)
    rhs.append(b * w); e += 1
edges = []
for r in roads:
    n = r['n']; k = {'main': 10, 'road': 6, 'prom': 5, 'path': 3, 'lake': 5}[r['kind']]
    for a, b, c in zip(n, n[1:], n[2:]):
        la, lb = math.dist(nodes[a], nodes[b]), math.dist(nodes[b], nodes[c])
        if la > .01 and lb > .01: eq((a, b, c), (4 / la, -4 / la - 4 / lb, 4 / lb), 0, k)
    edges += [(a, b, math.dist(nodes[a], nodes[b]), .3 if r['id'].endswith('18566') else .13 if r['id'].endswith('96691') else .16 if r['kind'] == 'path' else .085 if r['kind'] == 'main' else .10) for a, b in zip(n, n[1:]) if a != b]
base = e
def solve(extra):
    rr, cc, vv, bb, m = list(rows), list(cols), list(val), list(rhs), e
    for i in range(N): rr.append(m); cc.append(i); vv.append(wt[i] ** .5); bb.append(tgt[i] * wt[i] ** .5); m += 1
    for a, b, d, w in extra: rr += [m, m]; cc += [a, b]; vv += [w, -w]; bb.append(d * w); m += 1
    A = sparse.csr_matrix((vv, (rr, cc)), shape=(m, N)); return spsolve((A.T @ A).tocsc(), A.T @ np.array(bb))
hy = solve([]); lim = {}
for it in range(14):   # hold the steep edges to the limit
    bad = 0
    for a, b, d, g in edges:
        dy = hy[a] - hy[b]
        if abs(dy) > g * d * 1.02 or (a, b) in lim:
            if abs(dy) > g * d * 1.02: bad += 1
            o = lim.get((a, b)); w = min(60, (o[1] if o else 1.5) * (1.7 if abs(dy) > g * d * 1.02 else 1)); lim[(a, b)] = (math.copysign(min(abs(dy), g * d), dy), w)
    if not bad: break
    hy = solve([(a, b, v, w) for (a, b), (v, w) in lim.items()])
gr = [(abs(hy[a] - hy[b]) / d, a) for a, b, d, g in edges if d > 1]; print('road nodes', N, 'steepest road', [(round(g, 3), tuple(round(v) for v in nodes[a])) for g, a in sorted(gr, reverse=True)[:6]], 'over limit', bad)

# ---- 5. put it together: fixed cells, then a membrane that keeps the natural bumps between them
fix = np.full((NZ, NX), np.nan); pr = np.zeros((NZ, NX))
def put(j, i, h, p):
    if p > pr[j, i]: fix[j, i], pr[j, i] = h, p
acc, aw, flat, core = (np.zeros((NZ, NX)) for _ in range(4))
RIM = {'main': 1.3, 'road': 1.3, 'lake': .35, 'path': 0, 'prom': 0}
def corners(r):   # the corners of every grid triangle that the road, kerbs included, lies on: all of them take the road's height, so it is level from kerb to kerb and as smooth as its middle
    out = set(); e = r['w'] / 2 + RIM[r['kind']] + .15
    for (xa, za), (xb, zb) in zip(r['p'], r['p'][1:]):
        l = math.dist((xa, za), (xb, zb)); m = max(1, math.ceil(l / .5)); nx, nz = (zb - za) / (l or 1), -(xb - xa) / (l or 1)
        for t in range(m + 1):
            for o in np.linspace(-e, e, 2 * math.ceil(e) + 1):
                fx, fz = (xa + (xb - xa) * t / m + nx * o - X0) / C, (za + (zb - za) * t / m + nz * o - Z0) / C; i, j = int(fx), int(fz)
                if 0 <= i < NX - 1 and 0 <= j < NZ - 1: out |= {(j, i + 1), (j + 1, i), (j, i) if fx - i + fz - j <= 1 else (j + 1, i + 1)}
    return out
for r in roads:
    half = r['w'] / 2 + (2.4 if r['kind'] != 'path' else 1.6)
    mark = corners(r) if r['kind'] != 'prom' else set(); reach = max(half, r['w'] / 2 + RIM[r['kind']] + 5.8) if mark else half
    whole, bays = half, r['id'].endswith('96741')   # the four strips of bays by the courts lie level with their road
    for a, b in zip(r['n'], r['n'][1:]):
        half = 10.6 if bays and 505 < nodes[a][0] < 514 else whole
        (xa, za), (xb, zb) = nodes[a], nodes[b]; l2 = (xb - xa) ** 2 + (zb - za) ** 2 or 1
        for j in range(max(0, math.ceil((min(za, zb) - max(half, reach) - Z0) / C)), min(NZ - 1, math.floor((max(za, zb) + max(half, reach) - Z0) / C)) + 1):
            for i in range(max(0, math.ceil((min(xa, xb) - max(half, reach) - X0) / C)), min(NX - 1, math.floor((max(xa, xb) + max(half, reach) - X0) / C)) + 1):
                x, z = X0 + i * C, Z0 + j * C; t = max(0, min(1, ((x - xa) * (xb - xa) + (z - za) * (zb - za)) / l2)); d = math.hypot(x - xa - t * (xb - xa), z - za - t * (zb - za))
                if d <= half and half > 10: flat[j, i] = 1
                if (j, i) in mark and r['kind'] != 'path': core[j, i] = 2 if r['kind'] == 'lake' else max(core[j, i], 1)
                if d <= half or ((j, i) in mark and d <= reach): w = (1 / (.3 + d / half)) ** 4 * (.15 if r['kind'] == 'path' else 1); acc[j, i] += w * (hy[a] + (hy[b] - hy[a]) * t); aw[j, i] += w
for j, i in zip(*np.nonzero(aw)): put(j, i, acc[j, i] / aw[j, i], 6.5 if core[j, i] == 2 else 5.5 if flat[j, i] else 4.5 if core[j, i] else 3)
for q in pads:
    R = math.hypot(q[3], q[4]) / 2 + 6
    for j in range(max(0, int((q[2] - R - Z0) / C)), min(NZ, int((q[2] + R - Z0) / C) + 2)):
        for i in range(max(0, int((q[1] - R - X0) / C)), min(NX, int((q[1] + R - X0) / C) + 2)):
            d = padDist(q, X0 + i * C, Z0 + j * C)
            if core[j, i] and not flat[j, i] and q[0] != 'WLOT': continue   # a road that clips the corner of a pad keeps its own even slope
            if d < 3.2: put(j, i, q[6], 5 if d < 1 and q[0] not in ('LY3f',) else 2)
def lakeDist(PX, PZ):
    d = np.full(PX.shape, 1e9)
    for a, b in zip(L, L[1:]):
        e2 = ((b - a) ** 2).sum() or 1; t = np.clip(((PX - a[0]) * (b[0] - a[0]) + (PZ - a[1]) * (b[1] - a[1])) / e2, 0, 1); d = np.minimum(d, np.hypot(PX - a[0] - t * (b[0] - a[0]), PZ - a[1] - t * (b[1] - a[1])))
    return d
LD = lakeDist(GX, GZ); print('walk corners in the water', int((inlake & (core == 2)).sum()))
for j in range(NZ):
    for i in range(NX):
        x, z = X0 + i * C, Z0 + j * C
        if 20 < x < 356 and -212 < z < 4:
            if inlake[j, i] or LD[j, i] < 4.6: put(j, i, WATER, 6 if inlake[j, i] or LD[j, i] < 3.4 else 4)
        if azw[j, i] >= .999: put(j, i, azh[j, i], 9)
# rim: the south and east edges meet the old flat land; the north and west ones may stand above it (js/12-terrain.js carries them on outside)
for i in range(NX): put(NZ - 1, i, 0, 20); put(0, i, max(0, nat[0, i] if np.isnan(fix[0, i]) else fix[0, i]), 20)
for j in range(NZ): put(j, NX - 1, 0, 20); put(j, 0, max(0, nat[j, 0]), 20)
# last touch on the corners under the roads: where two ways (or a way and a level pad) share a corner, the step is spread out along the way. Least squares over those corners: an even slope along the
# middle and along both kerbs, hardly any fall across, close to the heights above; the worst places count more each round
mine = ((pr == 3) | (pr == 4.5) | (pr == 6.5)) & (azw < .999); vid = -np.ones((NZ, NX), int); vid[mine] = np.arange(mine.sum()); h0 = fix[mine]; print('road corners', len(h0))
def at_(x, z):   # the drawn ground at a point as [(j, i, weight) x 3]
    fx, fz = (x - X0) / C, (z - Z0) / C; i, j = int(fx), int(fz)
    if not (0 <= i < NX - 1 and 0 <= j < NZ - 1): return None
    u, v = fx - i, fz - j; t = [(j, i, 1 - u - v), (j, i + 1, u), (j + 1, i, v)] if u + v <= 1 else [(j + 1, i + 1, u + v - 1), (j + 1, i, 1 - u), (j, i + 1, 1 - v)]
    return None if any(np.isnan(fix[a, b]) for a, b, c in t) else t
ro, co, va, rh, wq = [], [], [], [], []
def row(parts, w):   # parts: [(at_(..), factor)]
    if any(p is None for p, f in parts): return
    k = len(rh); b = 0; hit = False
    for p, f in parts:
        for j, i, c in p:
            if mine[j, i]: ro.append(k); co.append(vid[j, i]); va.append(c * f); hit = True
            else: b -= c * f * fix[j, i]
    rh.append(b); wq.append(w if hit else 0)
for r in roads:
    if r['kind'] == 'prom' or r['id'][-6:] in ('590725', '404007'): continue   # the two walks over the big lawn belong to the A zone
    P = np.array(r['p']); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    if s[-1] < 6: continue
    t = np.linspace(0, s[-1], max(4, int(s[-1] / 2)) + 1); X, Z = np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1]); q = np.gradient(X), np.gradient(Z); l = np.hypot(*q) + 1e-9; nx, nz = q[1] / l, -q[0] / l
    ins, rim = r['w'] / 2, RIM[r['kind']]; lines = {o: [at_(x + a * o, z + b * o) for x, z, a, b in zip(X, Z, nx, nz)] for o in {0, ins, -ins, ins + rim, -ins - rim}}
    for L_ in lines.values():
        for k in range(2, len(t) - 2): row([(L_[k - 2], .25), (L_[k], -.5), (L_[k + 2], .25)], 4)
    for k in range(len(t)):
        for a in (1, -1):
            row([(lines[a * ins][k], .3), (lines[0][k], -.3)], 1)
            if rim: row([(lines[a * (ins + rim)][k], .6), (lines[a * ins][k], -.6)], 1)
A_ = sparse.csr_matrix((va, (ro, co)), shape=(len(rh), len(h0))); rh, wq = np.array(rh), np.array(wq, float); hc = h0.copy(); KEEP_ = .08
for it in range(6):
    W_ = sparse.diags(wq); M_ = (A_.T @ W_ @ A_ + sparse.identity(len(h0)) * KEEP_).tocsc(); hc = spsolve(M_, A_.T @ (wq * rh) + KEEP_ * h0); e_ = np.abs(A_ @ hc - rh); wq *= np.clip(e_ / .03, 1, 2.5)
fix[mine] = hc; print('corners moved: mean %.2f, 99%% %.2f, most %.2f m' % (np.abs(hc - h0).mean(), np.percentile(np.abs(hc - h0), 99), np.abs(hc - h0).max()))
free = np.isnan(fix); idx = -np.ones((NZ, NX), int); idx[free] = np.arange(free.sum()); M = free.sum()
lap = lambda A: np.pad(4 * A[1:-1, 1:-1] - A[:-2, 1:-1] - A[2:, 1:-1] - A[1:-1, :-2] - A[1:-1, 2:], 1)
LN = lap(nat) * .8; ro, co, va, b = [], [], [], np.zeros(M)
for j, i in zip(*np.nonzero(free)):
    k = idx[j, i]; ro.append(k); co.append(k); va.append(4.0 + .004); b[k] = LN[j, i] + .004 * nat[j, i]
    for a, c in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
        if free[a, c]: ro.append(k); co.append(idx[a, c]); va.append(-1.0)
        else: b[k] += fix[a, c]
H = fix.copy(); H[free] = spsolve(sparse.csc_matrix((va, (ro, co)), shape=(M, M)), b)
soft = gaussian_filter(H, .8); H = np.where(free, soft, H)

# ---- 6. report and write
def ev(x, z):
    if z > Z0 + (NZ - 1) * C - .01: return 0.0
    fx, fz = (x - X0) / C, (z - Z0) / C; i, j = int(fx), int(fz); u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v
err = [(s['n'], s['h'], round(ev(s['real'][0] + DX, s['real'][1] + DZ) + SEA, 1), 'uncertain' if s.get('uncertain') else '') for s in spots]
for r in err: print('%-10s  spot %3d  built %5.1f  diff %+5.1f %s' % (r[0], r[1], r[2], r[2] - r[1], r[3]))
print('pads', [(q[0], round(q[6] + SEA, 1)) for q in pads if q[0][0] in 'LDP'])
q = np.rint(H * 100).astype(int); res = q.copy(); res[:, 1:] -= q[:, :-1]; res[1:, :] -= q[:-1, :]; res[1:, 1:] += q[:-1, :-1]
c1 = lambda v: chr(v + 36 if v + 36 < 92 else v + 37)
txt = ''.join(c1(v + 44) if -44 <= v <= 43 else '#' + c1((v + 3872) // 88) + c1((v + 3872) % 88) for v in map(int, res.ravel()))
f1 = lambda P: '[' + ','.join('[%g,%g]' % (round(a, 1), round(b, 1)) for a, b in P) + ']'
out = "/* 由 tools/campus-terrain.py 生成，不要手改。校园的地面高度（4 m 网格，厘米）、道路中心线、湖岸、校园边界。\n   地形：Contains modified Copernicus DEM GLO-30 data (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA；按建成后的海拔抽查点修正过。\n   道路、湖、边界：(c) OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright)。 */\n"
out += "window.CAMPUS_DATA = {x0:%d, z0:%d, C:%d, nx:%d, nz:%d, water:%g,\nlake:%s,\nedge:%s,\nroads:[\n%s\n],\nh:%s};\n" % (X0, Z0, C, NX, NZ, WATER, f1(lake[:-1]), f1(WAY[544590735][1][:-1]),
    ',\n'.join("{id:'%s', kind:'%s', w:%g, p:%s}" % (r['id'][-6:], r['kind'], r['w'], f1(r['p'])) for r in roads), json.dumps(txt))
open('js/08-campus-data.js', 'w', encoding='utf-8', newline='\n').write(out); print('written', len(out), 'roads', len(roads), 'height', H.min(), H.max())
if len(sys.argv) > 3:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    gy, gxx = np.gradient(H, C); f, a = plt.subplots(2, 1, figsize=(16, 21))
    im = a[0].imshow(H, extent=(X0, X0 + NX * C, Z0 + NZ * C, Z0), cmap='terrain', vmin=-10, vmax=50); a[0].contour(GX, GZ, H, levels=range(-8, 50, 2), colors='k', linewidths=.4); plt.colorbar(im, ax=a[0])
    for r in roads: a[0].plot(*zip(*r['p']), color={'main': 'r', 'road': 'orange', 'prom': 'm', 'path': 'g', 'lake': 'b'}[r['kind']], lw=1)
    im = a[1].imshow(np.hypot(gxx, gy) * 100, extent=(X0, X0 + NX * C, Z0 + NZ * C, Z0), cmap='magma', vmin=0, vmax=60); plt.colorbar(im, ax=a[1])
    for r in roads: a[1].plot(*zip(*r['p']), color='c', lw=.5)
    plt.tight_layout(); plt.savefig(sys.argv[3], dpi=60)
