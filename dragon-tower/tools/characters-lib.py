# Library of the figure builder. Every piece of armour or cloth is a Part: a surface over (u, v) in 0..1, a height map in
# metres and paint, all at texel resolution. The low mesh is a subset of that grid; the normal map is the true high
# surface seen from the low one. So lamellae, cords, folds and weave are geometry first and texture second.
import bpy, numpy as np, json, math
from scipy import ndimage as ndi
from mathutils.bvhtree import BVHTree
from mathutils import Vector
QUICK=False; GLOW=None; THIN=1
def thin(a):
    """fewer lines on evenly spaced grids, for the smaller figures"""
    a=np.asarray(a,float); d=np.diff(a); return np.linspace(a[0],a[-1],max(4,int(round(len(d)*THIN)))+1) if THIN<1 and len(a)>6 and np.ptp(d)<1e-6 else a
rs=lambda s: np.random.default_rng(s)
def lerp(a,b,t): return a+(b-a)*t
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def nrm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def noise(shape,cell,seed,wrap=False):
    """smooth value noise -1..1; cell = size of a blob in pixels (y, x)"""
    cy,cx=(cell,cell) if np.isscalar(cell) else cell; h,w=shape; gy,gx=int(h/cy)+3,max(int(round(w/cx)),1)+(0 if wrap else 3)
    g=rs(seed).uniform(-1,1,(gy,gx)); y=np.arange(h)/cy+.5; x=np.arange(w)/w*gx if wrap else np.arange(w)/cx+.5
    Y,X=np.meshgrid(y,x,indexing='ij'); return ndi.map_coordinates(g,[Y,X],order=3,mode='grid-wrap' if wrap else 'nearest')
def fbm(shape,cell,seed,oct=4,gain=.5,wrap=False):
    o=0;a=1;t=0; c=np.array([cell,cell] if np.isscalar(cell) else cell,float)
    for i in range(oct):
        if c.min()<1.2: break
        o=o+a*noise(shape,tuple(c),seed+i*17,wrap); t+=a; a*=gain; c=c/2
    return o/max(t,1e-6)
def grad(P,axis,wrap=False):
    if wrap: return (np.roll(P,-1,axis)-np.roll(P,1,axis))/2
    return np.gradient(P,axis=axis)
def normals(P,flip,wrap=False): return nrm(np.cross(grad(P,1,wrap),grad(P,0)))*(-1 if flip else 1)

class Part:
    """S(U,V)->positions (h,w,3). geo, tex: heights in m or functions(ctx). paint(ctx) -> albedo, rough, metal.
    us, vs: where the low mesh has vertices. weight(P,U,V)-> {bone: array}. mirror: also a left copy with the same texels."""
    def __init__(s,name,S,us,vs,weight,paint,geo=None,tex=None,size=(1,1),flip=False,wrap=False,mirror=False,density=1,hem=0,ao=1,double=True,lod=2):
        s.__dict__.update(name=name,S=S,us=thin(us),vs=thin(vs),weight=weight,paint=paint,geo=geo,tex=tex,size=size,flip=flip,wrap=wrap,mirror=mirror,density=density,hem=hem,aoK=ao,lod=lod)
    def bake(s,w,h,seed):
        U,V=np.meshgrid((np.arange(w)+.5)/w,(np.arange(h)+.5)/h); c=s.c=type('C',(),{})(); c.U,c.V,c.w,c.h,c.seed,c.wrap=U,V,w,h,seed,s.wrap; c.x=U*s.size[0]; c.y=V*s.size[1]; c.px=s.size[0]/w; c.shape=(h,w)
        c.fbm=lambda m,k=0,o=4,g=.5: fbm(c.shape,(max(m/ (s.size[1]/h),1.3),max(m/c.px,1.3)),seed*101+k,o,g,s.wrap)
        P=s.S(U,V); N=normals(P,s.flip,s.wrap)
        c.P0=P; c.H=0*U
        if s.geo is not None: c.H=s.geo(c); P=P+N*c.H[...,None]
        c.Pg=P; c.T=0*U
        if s.tex is not None: c.T=s.tex(c)
        Ph=P+N*c.T[...,None]; Nh=normals(Ph,s.flip,s.wrap); c.N=Nh; c.P=Ph
        # low mesh from the coarse surface
        fy=np.clip(s.vs*h-.5,0,h-1); fx=np.clip(s.us*w-.5,0,w-1); FY,FX=np.meshgrid(fy,fx,indexing='ij')
        ext=lambda A:np.stack([ndi.map_coordinates(A[...,k],[FY,FX],order=1,mode='nearest') for k in range(A.shape[-1])],-1)
        L=ext(P)
        # half a texel to the true border
        if not s.wrap: L[:,0]+=(L[:,0]-ext(P)[:,1])*0
        else: L[:,-1]=L[:,0]
        # normals of the low mesh from its own grid
        du=np.zeros_like(L); du[:,1:-1]=nrm(L[:,2:]-L[:,1:-1])+nrm(L[:,1:-1]-L[:,:-2]); du[:,0]=L[:,1]-L[:,0]; du[:,-1]=L[:,-1]-L[:,-2]
        if s.wrap: du[:,0]=du[:,-1]=nrm(L[:,1]-L[:,0])+nrm(L[:,-1]-L[:,-2])
        dv=np.zeros_like(L); dv[1:-1]=nrm(L[2:]-L[1:-1])+nrm(L[1:-1]-L[:-2]); dv[0]=L[1]-L[0]; dv[-1]=L[-1]-L[-2]
        n=np.cross(du,dv); bad=np.linalg.norm(n,axis=-1)<1e-7; n=nrm(n)*(-1 if s.flip else 1); n[bad]=ext(N)[bad]; s.L,s.N=L,n
        # tangent space at each texel, as the shader will see it
        iu=np.interp(U[0],s.us,np.arange(len(s.us))); iv=np.interp(V[:,0],s.vs,np.arange(len(s.vs))); IV,IU=np.meshgrid(iv,iu,indexing='ij')
        up=lambda A:np.stack([ndi.map_coordinates(A[...,k],[IV,IU],order=1,mode='nearest') for k in range(3)],-1)
        n0=nrm(up(n)); T=grad(up(L),1); B=grad(up(L),0); T=nrm(T-n0*(T*n0).sum(-1,keepdims=True)); B=nrm(B-n0*(B*n0).sum(-1,keepdims=True))
        t=np.stack([(Nh*T).sum(-1),(Nh*B).sum(-1),(Nh*n0).sum(-1)],-1); t[...,2]=np.maximum(t[...,2],.12); c.n=nrm(t)
        # cavity from both height maps: narrow and wide
        H=(c.H+c.T); d=c.px; k1=np.clip((ndi.gaussian_filter(H,.0012/d+.6)-H)/.0009,-1,1); k2=np.clip((ndi.gaussian_filter(H,.006/d)-H)/.0035,-1,1); c.cav=np.clip(1-.55*np.maximum(k1,0)-.6*np.maximum(k2,0),0,1); c.edge=np.clip(-(k1*.6+k2*.8),0,1)
        c.alb,c.rough,c.metal=s.paint(c); return c
    def quads(s,W,H):
        """vertices, normals, uv, quads incl. the turned-in hem"""
        nv,nu=s.L.shape[:2]; x,y,w,h=s.rect; uu=(x+np.clip(s.us*w,.6,w-.6))/W; vv=(y+np.clip(s.vs*h,.6,h-.6))/H; UV=np.stack(np.meshgrid(uu,vv),-1); V=[s.L.reshape(-1,3)];N=[s.N.reshape(-1,3)];T=[UV.reshape(-1,2)]
        G=np.stack(np.meshgrid(s.us,s.vs),-1).reshape(-1,2); GG=[G]; lev=[]
        id=np.arange(nv*nu).reshape(nv,nu); q=np.stack([id[:-1,:-1],id[:-1,1:],id[1:,1:],id[1:,:-1]],-1).reshape(-1,4)
        if s.flip is False: pass
        F=[q if not s.flip else q[:,::-1]]
        # coarser copy: every second line where that keeps the borders
        pick=lambda n:sorted(set(range(0,n,s.lod))|{n-1}); a,b=pick(nv),pick(nu); idl=id[np.ix_(a,b)]; ql=np.stack([idl[:-1,:-1],idl[:-1,1:],idl[1:,1:],idl[1:,:-1]],-1).reshape(-1,4); FL=[ql if not s.flip else ql[:,::-1]]
        if s.hem:
            ring=(list(id[0,:-1])+list(id[:-1,-1])+list(id[-1,:0:-1])+list(id[:0:-1,0])) if not s.wrap else None
            rings=[ring] if ring else [list(id[0]),list(id[-1][::-1])]
            for r in rings:
                r=np.array(r); base=sum(map(len,V)); inn=V[0][r]-N[0][r]*s.hem; 
                c=V[0].mean(0); side=np.roll(V[0][r],-1,0)-np.roll(V[0][r],1,0); on=nrm(np.cross(side,N[0][r])); 
                V+= [V[0][r],inn]; N+=[nrm(on+N[0][r]*.3)]*2; T+=[T[0][r]]*2; GG+=[G[r]]*2; m=len(r); i=np.arange(m); j=(i+1)%m
                if s.wrap: i=i[:-1]; j=j[:-1]
                Q=np.stack([base+i,base+m+i,base+m+j,base+j],-1); Q=Q if not s.flip else Q[:,::-1]; F.append(Q)
        return np.concatenate(V),np.concatenate(N),np.concatenate(T),np.concatenate(F),np.concatenate(FL),np.concatenate(GG)

class MeshPart:
    """A piece of the CC0 body (hand, foot, face): own uv, paint as a function of place."""
    def __init__(s,name,V,F,weight,paint,mirror=False,density=1,tex=None,lod=1): s.__dict__.update(name=name,V=V,F=F,weight=weight,paint=paint,mirror=mirror,density=density,texf=tex,aoK=1); s.unwrap()
    def unwrap(s):
        import bpy
        m=bpy.data.meshes.new('u'); m.from_pydata(s.V.tolist(),[],[list(map(int,f)) for f in s.F]); o=bpy.data.objects.new('u',m); bpy.context.scene.collection.objects.link(o); [q.select_set(False) for q in bpy.context.selected_objects]; bpy.context.view_layer.objects.active=o; o.select_set(True); m.uv_layers.new()
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.012); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.012); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        uv=np.zeros(len(m.loops)*2,'f4'); m.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); vi=np.zeros(len(m.loops),'i4'); m.loops.foreach_get('vertex_index',vi); m.polygons.foreach_set('use_smooth',[True]*len(m.polygons)); nn=np.zeros(len(m.vertices)*3,'f4'); m.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3); T=vi.reshape(-1,3)
        key=np.round(np.column_stack([vi,uv*8192]),0).astype(int); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
        s.vid=vi[first]; s.LV=s.V[s.vid]; s.LN=nn[s.vid]; s.LU=uv[first]; s.T=inv.reshape(-1,3); bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
        a=np.linalg.norm(np.cross(s.V[T[:,1]]-s.V[T[:,0]],s.V[T[:,2]]-s.V[T[:,0]]),axis=1).sum()/2; d1=s.LU[s.T[:,1]]-s.LU[s.T[:,0]]; d2=s.LU[s.T[:,2]]-s.LU[s.T[:,0]]; b=abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()/2; k=math.sqrt(a/max(b,1e-9)); s.size=(k,k)
    def bake(s,w,h,seed):
        c=s.c=type('C',(),{})(); P=np.zeros((h,w,3)); N=np.zeros((h,w,3)); M=np.zeros((h,w),bool)
        for t in s.T: # small raster loop
            a=s.LU[t]*[w,h]-.5; x0,y0=np.maximum(np.floor(a.min(0)).astype(int)-1,0); x1,y1=np.minimum(np.ceil(a.max(0)).astype(int)+2,[w,h])
            if x1<=x0 or y1<=y0: continue
            X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); d=(a[1,0]-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(a[1,1]-a[0,1])
            if abs(d)<1e-9: continue
            b=((X-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(Y-a[0,1]))/d; g=((a[1,0]-a[0,0])*(Y-a[0,1])-(X-a[0,0])*(a[1,1]-a[0,1]))/d; k=(b>-.05)&(g>-.05)&(b+g<1.05); W=np.stack([1-b-g,b,g],-1)[k]
            P[Y[k],X[k]]=W@s.LV[t]; N[Y[k],X[k]]=W@s.LN[t]; M[Y[k],X[k]]=True
        i=ndi.distance_transform_edt(~M,return_distances=False,return_indices=True); P=P[i[0],i[1]]; N=nrm(N[i[0],i[1]])
        c.P=c.Pg=P; c.N=N; c.shape=(h,w); c.w,c.h=w,h; c.px=s.size[0]/w; c.seed=seed; c.U,c.V=np.meshgrid((np.arange(w)+.5)/w,(np.arange(h)+.5)/h); c.x=c.U*s.size[0]; c.y=c.V*s.size[1]; c.H=0*c.U
        c.fbm=lambda m,k=0,o=4,g=.5: fbm(c.shape,max(m/c.px,1.3),seed*101+k,o,g)
        c.T=s.texf(c) if s.texf else c.fbm(.004,3,3)*.0003; gx,gy=np.gradient(c.T,axis=1)/c.px,np.gradient(c.T,axis=0)/c.px; c.n=nrm(np.stack([-gx,-gy,np.ones_like(gx)],-1)); H=c.T; k1=np.clip((ndi.gaussian_filter(H,.0012/c.px+.6)-H)/.0009,-1,1); c.cav=np.clip(1-.6*np.maximum(k1,0),0,1); c.edge=np.clip(-k1,0,1)
        c.alb,c.rough,c.metal=s.paint(c); return c
    def quads(s,W,H):
        x,y,w,h=s.rect; T=np.concatenate([s.T,s.T[:,2:]],1); return s.LV,s.LN,np.stack([(x+s.LU[:,0]*w)/W,(y+s.LU[:,1]*h)/H],-1),T,T,s.LU

# ---- packing and baking of a whole figure
def pack(parts,size):
    lo,hi=100,6000
    def tryit(d):
        R=[]; 
        for p in parts: R.append((max(8,int(p.size[0]*d*p.density)),max(8,int(p.size[1]*d*p.density)),p))
        # skyline
        R.sort(key=lambda r:(-r[1],-r[0])); sky=[(0,0,size)]; out=[]; g=6
        for w,h,p in R:
            if w+g>size: return None
            best=None
            for i,(x,y,l) in enumerate(sky):
                if x+w+g>size: continue
                yy=y; j=i; need=w+g
                while need>0:
                    if j>=len(sky): yy=1e9; break
                    yy=max(yy,sky[j][1]); need-=sky[j][2]-(max(x-sky[j][0],0)); j+=1
                if yy+h+g<=size and (best is None or yy+h<best[0]): best=(yy+h,x,yy)
            if best is None: return None
            _,x,yy=best; out.append((p,(x+3,yy+3,w,h))); ns=[]; 
            for sx,sy,sl in sky:
                if sx+sl<=x or sx>=x+w+g: ns.append((sx,sy,sl)); continue
                if sx<x: ns.append((sx,sy,x-sx))
                if sx+sl>x+w+g: ns.append((x+w+g,sy,sx+sl-x-w-g))
            ns.append((x,yy+h+g,w+g)); ns.sort(); sky=ns
        return out
    for _ in range(18):
        m=(lo+hi)/2; r=tryit(m)
        if r: lo=m; best=r
        else: hi=m
    if 'best' not in locals():
        print([(p.name,p.size) for p in parts])
    for p,r in best: p.rect=r
    print('  texels per metre',round(lo)); return lo

def hemisphere(n,seed=3):
    r=rs(seed); i=np.arange(n)+.5; ph=np.arccos(np.sqrt(1-i/n)); th=math.pi*(1+5**.5)*i; return np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],-1)
def build(name,parts,size,bones,out,extra,scale=1,swap=None,weapon=None,ground=True):
    """parts -> geometry file, three textures, entry for characters.json"""
    from PIL import Image
    allp=parts+(weapon or []); pack(allp,size); W=H=size; alb=np.full((H,W,3),.05); nor=np.zeros((H,W,3)); nor[...,2]=1; orm=np.zeros((H,W,3)); orm[...,0]=1; orm[...,1]=.8; mask=np.zeros((H,W),bool)
    for i,p in enumerate(allp): p.bake(p.rect[2],p.rect[3],i+1)
    names=[b for b in bones]+[e['name'] for e in extra]; ix={b:i for i,b in enumerate(names)}; geo={'body':[[],[],[],[],[],[],[]],'weapon':[[],[],[],[],[],[],[]]}; cnt={'body':0,'weapon':0}; ranges=[]
    other=lambda b:(b[:-1]+('L' if b[-1]=='R' else 'R')) if b[-1] in 'LR' else (swap or {}).get(b,b)
    for p in allp:
        g='weapon' if weapon and p in weapon else 'body'; G=geo[g]
        P,N,T,F,FL,uv=p.quads(W,H); w=p.weight(P,uv[:,0],uv[:,1]) if g=='body' else {'handR':np.ones(len(P))}
        for m in ([0,1] if p.mirror else [0]):
            Wm=np.zeros((len(P),len(names)),'f4')
            for b,x in w.items(): Wm[:,ix[other(b) if m else b]]+=x
            s=np.array([-1,1,1]) if m else np.array([1,1,1]); k=cnt[g]; f=lambda Q:(Q[:,::-1] if m else Q)+k
            for a,b in zip(G,[P*s,N*s,T,Wm,f(F),f(FL)]): a.append(b)
            if not m: p.at=k
            cnt[g]+=len(P)
    tri=lambda Q:np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]])
    B={k:[np.concatenate(a) if a else None for a in v[:6]] for k,v in geo.items() if v[0]}
    # ambient shadow: rays from every vertex against the whole figure (in the rest pose, arms away)
    P,N=B['body'][0],B['body'][1]; T=tri(B['body'][4]); a=np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1)>1e-9; T=T[a]
    bvh=BVHTree.FromPolygons([Vector(p) for p in P],T.tolist()); D=hemisphere(24 if QUICK else 48)
    for p in parts:
        nq=len(p.L.reshape(-1,3)) if isinstance(p,Part) else len(p.LV); v=np.zeros(nq); Pp=P[p.at:p.at+nq]; Np=N[p.at:p.at+nq]
        for i in range(nq):
            n=Np[i]; t=np.cross(n,[0,1,0] if abs(n[1])<.9 else [1,0,0]); t/=np.linalg.norm(t); b=np.cross(n,t); o=Vector(Pp[i]+n*.004); s=0
            for d in D:
                q=t*d[0]+b*d[1]+n*d[2]; h=bvh.ray_cast(o,Vector(q),.35); s+=1 if h[0] is None else min(1,(h[3]/.35))**.6
            v[i]=s/len(D)
        p.ao=v
    for p in allp:
        c=p.c; x,y,w,h=p.rect
        if hasattr(p,'ao'):
            if isinstance(p,Part):
                A=p.ao.reshape(p.L.shape[:2]); iu=np.interp(c.U[0],p.us,np.arange(len(p.us))); iv=np.interp(c.V[:,0],p.vs,np.arange(len(p.vs))); IV,IU=np.meshgrid(iv,iu,indexing='ij'); ao=ndi.gaussian_filter(ndi.map_coordinates(A,[IV,IU],order=1,mode='nearest'),2)
            else:
                from scipy.spatial import cKDTree
                d,i=cKDTree(p.LV).query(c.P.reshape(-1,3),k=4); ww=1/(d+1e-4); ao=((p.ao[i]*ww).sum(1)/ww.sum(1)).reshape(c.shape)
        else: ao=np.ones(c.shape)
        ao=np.clip(ao*1.08,0,1)**1.15*p.aoK+(1-p.aoK); al=np.clip(c.alb,.004,.8)
        # dust and dirt sit in corners and low down, whatever the material
        dirt=np.clip((1-ao)*.55+(1-c.cav)*.35+sm(.55,.0,c.P[...,1])*.5*(.5+.5*c.fbm(.05,91)) if p not in (weapon or []) else 0*ao,0,.75)[...,None]*(1-.0); al=lerp(al,np.array([.085,.066,.047]),dirt*.55); ro=np.clip(c.rough+dirt[...,0]*.25,.12,1); me=c.metal*(1-dirt[...,0]*.7)
        sl=(slice(y,y+h),slice(x,x+w)); alb[sl]=al*lerp(.72,1,c.cav)[...,None]; nor[sl]=c.n; orm[sl]=np.stack([ao*c.cav,ro,me],-1); mask[sl]=True
    i=ndi.distance_transform_edt(~mask,return_distances=False,return_indices=True); alb,nor,orm=[a[i[0],i[1]] for a in (alb,nor,orm)]
    srgb=np.where(alb<.0031308,alb*12.92,1.055*np.clip(alb,1e-5,1)**(1/2.4)-.055); dith=rs(1).uniform(-.5,.5,srgb.shape)
    Image.fromarray(np.clip(srgb*255+dith+.5,0,255).astype('u1')).save(f'{out}/{name}-colour.webp',quality=86,method=6); Image.fromarray(np.clip(nor*127.5+127.5,0,255).astype('u1')).save(f'{out}/{name}-normal.webp',quality=88,method=6); Image.fromarray(np.clip(orm*255,0,255).astype('u1')).save(f'{out}/{name}-orm.webp',quality=82,method=6)
    if GLOW: # the eyes only, small
        g=np.zeros((H,W)); 
        for p in parts:
            if p.name==GLOW: x,y,w,h=p.rect; g[y:y+h,x:x+w]=1
        k=size//512; Image.fromarray((np.clip(ndi.zoom(ndi.gaussian_filter(g,k),1/k,order=1),0,1)*255).astype('u1')).convert('RGB').save(f'{out}/{name}-glow.webp',quality=70)
    # geometry: positions 16 bit in a box, normals 8 bit, uv 16 bit, 4 weights
    blob=b''; meta={'size':size,'extra':extra}
    for g,(P,N,T,Wm,F,FL) in B.items():
        lo,hi=P.min(0),P.max(0); q=np.round((P-lo)/(hi-lo)*65535).astype('<u2'); q=np.column_stack([q,np.zeros(len(q),'<u2')]); n=np.column_stack([np.clip(np.round(N*127),-127,127),np.zeros(len(N))]).astype('i1'); t=np.round(np.clip(T,0,1)*65535).astype('<u2')
        top=np.argsort(-Wm,axis=1)[:,:4]; ww=np.take_along_axis(Wm,top,1); ww/=np.maximum(ww.sum(1,keepdims=True),1e-6); wi=np.round(ww*255).astype(int); wi[:,0]+=255-wi.sum(1); top=np.where(wi>0,top,0)
        def clean(Q):
            t3=tri(Q); a=np.linalg.norm(np.cross(P[t3[:,1]]-P[t3[:,0]],P[t3[:,2]]-P[t3[:,0]]),axis=1)>1e-10; return t3[a]
        full,low=clean(F),clean(FL); big=len(P)>65535; I=np.concatenate([full,low]).astype('<u4' if big else '<u2')
        m={'verts':len(P),'full':int(full.size),'low':int(low.size),'wide':big,'lo':lo.tolist(),'span':(hi-lo).tolist(),'at':len(blob)}
        for a in (q,n,t)+((top.astype('u1'),wi.astype('u1')) if g=='body' else ())+(I,): b=a.tobytes(); blob+=b+b'\0'*(-len(b)%4)
        meta[g]=m; print('  ',g,len(P),'vertices',full.shape[0],'triangles, coarse',low.shape[0])
    open(f'{out}/{name}.bin','wb').write(blob); return meta
