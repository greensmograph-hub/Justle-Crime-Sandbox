import numpy as np, json, glob, os
D=os.environ.get('MAKEHUMAN','makehuman/makehuman/data').rstrip('/')+'/'
def load_obj():
    V=[];VT=[];F={};g=None
    for l in open(D+'3dobjs/base.obj'):
        p=l.split()
        if not p: continue
        if p[0]=='v': V.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': VT.append([float(x) for x in p[1:3]])
        elif p[0]=='g': g=p[1]
        elif p[0]=='f': F.setdefault(g,[]).append([tuple(int(a) for a in q.split('/')[:2]) for q in p[1:]])
    return np.array(V),np.array(VT),F
_c={}
def target(path,n=19158):
    if path in _c: return _c[path]
    d=np.zeros((n,3))
    for l in open(D+'targets/'+path+'.target'):
        if l[0]=='#' or not l.strip(): continue
        p=l.split(); d[int(p[0])]=[float(x) for x in p[1:4]]
    _c[path]=d; return d
def raster(P,T,C,view=0,w=400,h=700,cx=0,cy=0,s=36,N=None):
    """orthographic preview: P verts, T tris, C per-vertex colour"""
    a=np.radians(view);R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]);Q=P@R.T
    if N is None:
        N=np.zeros_like(P);fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
        for k in range(3): np.add.at(N,T[:,k],fn)
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    M=N@R.T;L=np.clip(M@np.array([.35,.6,.72]),0,1)*.75+.25
    col=C*L[:,None]
    X=(Q[:,0]-cx)*s+w/2;Y=h/2-(Q[:,1]-cy)*s;Z=Q[:,2]
    im=np.full((h,w,3),0.55);zb=np.full((h,w),-1e9)
    for t in T:
        x=X[t];y=Y[t];d=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if d>=0: continue
        x0,x1=int(max(0,np.floor(x.min()))),int(min(w-1,np.ceil(x.max())));y0,y1=int(max(0,np.floor(y.min()))),int(min(h-1,np.ceil(y.max())))
        if x1<x0 or y1<y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        u=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/d;v=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/d
        m=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6);z=Z[t[0]]*(1-u-v)+Z[t[1]]*u+Z[t[2]]*v
        zz=zb[y0:y1+1,x0:x1+1];m&=z>zz
        if not m.any(): continue
        zz[m]=z[m];c=col[t[0]]*(1-u-v)[...,None]+col[t[1]]*u[...,None]+col[t[2]]*v[...,None];im[y0:y1+1,x0:x1+1][m]=c[m]
    return (np.clip(im,0,1)*255).astype(np.uint8)
def tris(faces): return np.array([t for f in faces for t in ([(f[0][0]-1,f[1][0]-1,f[2][0]-1),(f[0][0]-1,f[2][0]-1,f[3][0]-1)] if len(f)==4 else [(f[0][0]-1,f[1][0]-1,f[2][0]-1)])])
def macro(sex,age='young',mus='averagemuscle',wt='averageweight',race=(1/3,1/3,1/3)):
    d=target(f'macrodetails/universal-{sex}-{age}-{mus}-{wt}').copy()
    for r,w in zip(('african','asian','caucasian'),race): d+=w*target(f'macrodetails/{r}-{sex}-{age}')
    return d
