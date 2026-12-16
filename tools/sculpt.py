"""Sculpts the creature as signed distance fields, then saves raw meshes for finish.py (Blender).
Axes: x right, y up, z forward (the creature looks along +z). Units are metres.
Run: python tools/sculpt.py art/raw [cells]   (needs numpy, scipy, scikit-image)"""
import sys, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
out, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 260
rng = np.random.default_rng(7)
EYE = np.array([0, .62, .93]); EYE_R = .78

def smin(a, b, k):
    h = np.clip(.5 + .5*(b-a)/k, 0, 1); return b*(1-h) + a*h - k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(P, c, r):
    q = [(P[i]-c[i])/r[i] for i in range(3)]; g = [(P[i]-c[i])/r[i]**2 for i in range(3)]
    k0 = np.sqrt(sum(a*a for a in q)); k1 = np.sqrt(sum(a*a for a in g)) + 1e-6
    return k0*(k0-1)/k1
def cap(P, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); ba = b-a
    h = np.clip(sum((P[i]-a[i])*ba[i] for i in range(3))/ba.dot(ba), 0, 1)
    return np.sqrt(sum((P[i]-a[i]-ba[i]*h)**2 for i in range(3))) - (ra+(rb-ra)*h)
def chain(P, pts, rad, k):
    d = None
    for i in range(len(pts)-1):
        c = cap(P, pts[i], pts[i+1], rad[i], rad[i+1]); d = c if d is None else smin(d, c, k)
    return d
_n = [gaussian_filter(rng.standard_normal((64,)*3), 1.0, mode='wrap') for _ in range(4)]
_n = [a/a.std() for a in _n]
def noise(V, f, i=0):
    return map_coordinates(_n[i], (V*f*4 % 64).T, order=1, mode='grid-wrap')
def fbm(V, f, o=4, i=0): return sum(noise(V, f*2**k, (i+k) % 4)*.5**k for k in range(o))

def mesh(fn, lo, hi, n):
    lo, hi = np.array(lo, float), np.array(hi, float); s = (hi-lo).max()/n
    ax = [np.arange(lo[i], hi[i]+s, s, dtype=np.float32) for i in range(3)]
    P = np.meshgrid(*ax, indexing='ij', sparse=True)
    F = np.array(np.broadcast_to(fn(P), [len(a) for a in ax]), dtype=np.float32)
    v, f, g, _ = marching_cubes(F, 0, spacing=(s,)*3)
    return v+lo, f[:, ::-1], F

def normals(v, f):
    n = np.zeros_like(v); fn = np.cross(v[f[:,1]]-v[f[:,0]], v[f[:,2]]-v[f[:,0]])
    for i in range(3): np.add.at(n, f[:,i], fn)
    return n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-9)

# ---- upper head and body -------------------------------------------------
def head(P):
    x, y, z = P; ax = np.abs(x)
    d = ell(P, (0, .45, -.25), (1.25, 1.22, 1.55))
    d = smin(d, ell(P, (0, .1, -1.6), (1.12, 1.1, 1.9)), .5)                   # neck
    d = smin(d, chain(P, [(0,.1,-2.6),(.15,.15,-4.2),(-.25,.0,-6.),(.2,-.2,-7.8),(0,0,-9.6)], [.98,.8,.58,.36,.1], .4), .4)
    d = smin(d, ell(P, (0, -.28, .95), (1.02, .38, .85)), .28)                 # upper jaw
    M = [ax, y, z]
    d = smin(d, ell(M, (.95, .0, .2), (.42, .62, .6)), .22)                    # cheeks
    d = smin(d, chain(M, [(0,1.52,1.08),(.55,1.38,1.1),(.93,.95,1.0),(1.02,.5,.9)], [.2,.2,.17,.12], .12), .12)  # brow
    d = smin(d, chain(M, [(1.0,.35,.92),(.75,-.05,1.2),(.3,-.2,1.5),(0,-.22,1.55)], [.11,.14,.13,.12], .1), .09)  # bag under the eye
    e = np.sqrt((x-EYE[0])**2+(y-EYE[1])**2+(z-EYE[2])**2)
    for r, w, a in ((.93,.05,.03),(1.04,.05,.035),(1.17,.06,.03)):             # wrinkles ringing the socket
        d = d - a*np.exp(-((e-r)/w)**2)*(z > .2)
    d = smax(d, -(e-EYE_R-.015), .05)                                          # socket
    d = smax(d, -ell(P, (0, -.78, .85), (.83, .46, 1.25)), .1)                 # mouth roof
    d = smax(d, -ell(P, (0, -.5, -.2), (.5, .45, 1.3)), .12)                   # throat
    for i in range(5):                                                        # gill slits
        z0 = -1.15-.3*i
        s = np.sqrt(((z-z0+.22*(y-.1)**2)/.045)**2+((y-.05)/.62)**2+((ax-1.12)/.42)**2)
        d = smax(d, -(s-1)*.045, .05)
    for i in range(16):                                                       # spine knuckles
        zz = -.4-.42*i; h = max(.1, 1.5-.13*i)
        d = smin(d, ell(P, (0, h*.98, zz), (.07, .17, .15)), .1)
    return d
def jaw(P):
    x, y, z = P; ax = np.abs(x); M = [ax, y, z]
    d = chain(M, [(1.0,.1,-.35),(1.02,-.2,.35),(.82,-.32,1.1),(.42,-.36,1.68),(0,-.38,1.86)], [.2,.19,.17,.17,.2], .18)
    d = smin(d, ell(P, (0, -.5, .75), (.8, .2, 1.1)), .2)
    d = smin(d, chain(P, [(0,-.36,.0),(.03,-.28,.6),(-.02,-.3,1.15),(.04,-.22,1.4)], [.24,.25,.2,.11], .12), .06)  # tongue
    for i in range(7):                                                        # warts hanging off the chin
        a = -.7+i*.23
        d = smin(d, ell(P, (a, -.62-.05*(i % 2), 1.35-.5*a*a), (.05, .16, .05)), .07)
    return d
def lid(P, up):
    x, y, z = P; q = np.sqrt(x*x+y*y+z*z)
    d = np.abs(q-EYE_R-.045)-.035
    d = smax(d, -(y if up else -y)+.0, .05)
    d = smax(d, -z-.35, .05)
    rim = np.sqrt((np.sqrt(x*x+z*z)-EYE_R-.04)**2+y*y)-.06                      # fat wet rim
    d = smin(d, smax(rim, -z-.3, .04), .05)
    for a, w in ((.22,.03),(.36,.035),(.52,.04)):
        yy = y if up else -y
        d = d+.018*np.exp(-((yy-a)/w)**2)
    return d

def skin(v, f, name, amp=1.):
    n = normals(v, f)
    big = fbm(v, .7, 3, 0); mid = fbm(v, 3., 4, 1); fine = fbm(v, 12., 3, 2)
    ridg = 1-np.abs(fbm(v*[1,1,.6], 1.7, 3, 3))                                 # raised veins and folds
    vein = np.clip((ridg-.86)/.14, 0, 1)**2
    pit = np.clip(noise(v, 5.5, 2)-1.5, 0, 1)
    wart = np.clip(noise(v, 4., 1)-1.9, 0, 1)
    h = .014*big+.009*mid+.006*fine+.004*fbm(v, 30., 2, 0)+.018*vein-.03*pit+.06*wart
    v2 = v+n*(h*amp)[:, None]
    # painted colour: sickly grey flesh, dark folds, bruising, yellow warts (linear values)
    t = np.clip(.5+.28*big+.22*mid, 0, 1)[:, None]
    c = np.array([.03,.034,.034])*(1-t)+np.array([.17,.155,.13])*t
    c = c*(1-.55*vein[:,None])+np.array([.12,.02,.035])*.55*vein[:,None]
    br = np.clip(noise(v, .9, 3)-.5, 0, 1)[:, None]*.6
    c = c*(1-br)+np.array([.075,.022,.045])*br
    c = c*(1-np.clip(wart*2,0,1)[:,None])+np.array([.24,.2,.09])*np.clip(wart*2,0,1)[:,None]
    c *= (1-.75*np.clip(pit*2,0,1))[:,None]*(1+.16*np.clip(fine,-2,2))[:,None]
    c *= np.where(v2[:,1:2] < 0, 1.12, np.clip(1.05-.2*v2[:,1:2], .62, 1))       # pale belly, dark back
    e = np.linalg.norm(v-EYE, axis=1) if name == 'head' else np.full(len(v), 9.)
    raw = np.clip(1-(e-EYE_R)/.22, 0, 1)[:, None]                               # raw red flesh at the socket
    c = c*(1-.75*raw)+np.array([.17,.014,.012])*.75*raw
    if name == 'head':  mouth = (np.abs(v[:,0])<.84)&(v[:,1]<-.22)&(v[:,2]>-1.4)&(n[:,1]<.15)
    elif name == 'jaw': mouth = (np.abs(v[:,0])<.78)&(n[:,1]>.05)&(v[:,1]>-.5)&(v[:,2]<1.8)
    else: mouth = np.abs(v[:,1]) < .05
    m = gaussish(mouth.astype(float), f, len(v), 6)[:, None]
    c = c*(1-m)+np.array([.12,.008,.01])*(1+.35*mid[:,None])*m
    np.savez(f'{out}/{name}.npz', v=v2.astype('f4'), f=f.astype('i4'), c=np.clip(c, .004, 1).astype('f4'), wet=m[:,0].astype('f4'))
    print(name, len(v), len(f))
def gaussish(a, f, n, k):
    e = np.concatenate([f[:,[0,1]], f[:,[1,2]], f[:,[2,0]]]); cnt = np.bincount(e.ravel(), minlength=n)+1.
    for _ in range(k):
        s = a.copy(); np.add.at(s, e[:,0], a[e[:,1]]); np.add.at(s, e[:,1], a[e[:,0]]); a = s/cnt
    return a

def keep(v, f):  # largest connected piece only
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, l = connected_components(coo_matrix((np.ones(len(f)*2), (np.r_[f[:,0],f[:,1]], np.r_[f[:,1],f[:,2]])), shape=(len(v),)*2))
    b = np.bincount(l).argmax(); k = l == b; m = np.cumsum(k)-1; return v[k], m[f[k[f[:,0]]]]
parts = {'head': (head, (-1.75,-1.5,-2.6), (1.75,2.1,2.1), N), 'body': (head, (-1.6,-1.5,-9.8), (1.6,2.,-2.5), N),
         'jaw': (jaw, (-1.35,-1.05,-.7), (1.35,.45,2.2), int(N*.75)),
         'lidU': (lambda P: lid(P, True), (-1,-.15,-.5), (1,1,1), int(N*.5)), 'lidL': (lambda P: lid(P, False), (-1,-1,-.5), (1,.15,1), int(N*.5))}
for k, (fn, lo, hi, n) in parts.items():
    v, f, _ = mesh(fn, lo, hi, n); v, f = keep(v, f); skin(v, f, k, .5 if k.startswith('lid') else 1.)
