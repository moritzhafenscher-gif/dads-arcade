# The pieces: armour, cloth, straw, iron, weapons. Figure units: 1.78 m man, sole y 0, front -z, right +x.
import bpy, importlib.util, sys, os, math, numpy as np
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator, CubicSpline
from mathutils.bvhtree import BVHTree
from mathutils import Vector
_s=importlib.util.spec_from_file_location('clib',os.path.join(os.path.dirname(__file__),'characters-lib.py')); L=importlib.util.module_from_spec(_s); _s.loader.exec_module(L)
from types import SimpleNamespace as NS
Part,MeshPart,lerp,sm,nrm,rs=L.Part,L.MeshPart,L.lerp,L.sm,L.nrm,L.rs
import json
D=np.load('/tmp/ch/body.npz'); SK=json.load(open('/tmp/ch/skel.json')); J={k:np.array(v) for k,v in SK['joints'].items()}; NAMES=list(J)
BV,BF,BW=D['V'],D['F'],D['W']; BVH=BVHTree.FromPolygons([Vector(v) for v in BV],BF.tolist())
A=np.array; pi=math.pi
def ray(o,d,far=.6):
    h=BVH.ray_cast(Vector(o),Vector(d),far); return h[3] if h[0] is not None else 0
# ---- trunk: half width, front and back depth of the body by height (rays from the inside)
_y=np.linspace(.9,1.44,28); _t=[]
for y in _y:
    a=max(ray((0,y,-.01),(math.cos(q),0,math.sin(q)))*math.cos(q) for q in np.linspace(-.6,.6,7)); f=ray((0,y,-.01),(0,0,-1)); b=ray((0,y,-.01),(0,0,1)); _t.append((min(a,.185),f,b))
_t=ndi.gaussian_filter1d(A(_t),1.6,axis=0,mode='nearest'); trunk=lambda y:[np.interp(y,_y,_t[:,k]) for k in range(3)]
def around(th,y,out,sq=.86):
    """point on a rounded trunk section, out = clearance"""
    a,f,b=trunk(y); s,c=np.sin(th),np.cos(th); p=lambda q:np.sign(q)*np.abs(q)**sq; a=a+out; d=np.where(c>0,f+out,b+out); return np.stack([a*p(s),y+0*th,-.01-d*p(c)],-1)

# ---- paint: colours in linear light
def rgb(*c): return A(c,float)
def lacquer(c,col,base=.24,wear=.5,under=(.17,.10,.065),scale=1.):
    """urushi: deep and dark, chipped at the edges down to rust, dulled by dust, fine scratches"""
    n=c.fbm(.03*scale,1),c.fbm(.006,2); al=np.broadcast_to(col,c.shape+(3,))*(1+.25*n[0])[...,None]; chip=sm(.38,.75,c.edge*wear*1.25+.32*n[1]+.22*n[0]*wear+wear*.13-(.1)); al=lerp(al,A(under)*(1+.5*n[1])[...,None],chip[...,None]); haze=sm(-.2,.8,n[0]+.4*n[1]); ro=base+.16*haze+.05*n[1]; al=al+haze[...,None]*A([.012,.011,.009])
    s=np.abs(L.noise(c.shape,(max(.0025/c.px,1.3),max(.05/c.px,2)),c.seed+7)); ro=ro+.1*(s<.05); return al,lerp(ro,.78,chip),.25*chip*0+0*ro
def iron(c,col=(.30,.29,.28),rust=.5,base=.42):
    n=c.fbm(.025,1),c.fbm(.005,2); r=sm(.15,.75,n[0]*.8+n[1]*.5+(1-c.cav)*.6+rust-.55); al=lerp(A(col)*(1+.18*n[1])[...,None],rgb(.15,.075,.04)*(1+.6*n[1])[...,None],r[...,None]); return al,lerp(base+.12*n[1],.88,r),lerp(.95,.12,r)
def cloth(c,col,vary=.22,rough=.92,fade=.35):
    n=c.fbm(.09,1),c.fbm(.012,2); al=np.broadcast_to(col,c.shape+(3,))*(1+vary*n[0]+.12*n[1])[...,None]; f=sm(-.1,.9,c.edge*.6+n[0]*.6)*fade; al=lerp(al,al*1.9+.012,f[...,None]); return al,np.full(c.shape,rough)+.04*n[1],0*n[0]
def weave(c,p=.0016,h=.00022):
    q=max(p,c.px*3.2); X,Y=c.x/q*pi,c.y/q*pi; return h*(np.sin(X)*np.cos(Y)*np.sign(np.sin(X/1+0)*1+1e-9)*.5+.5*np.abs(np.sin(X+Y)))
def straw(c,col=(.36,.27,.145)):
    n=L.noise(c.shape,(max(.09/c.px,2),max(.0022/c.px,1.4)),c.seed+3); m=c.fbm(.04,1); al=np.broadcast_to(col,c.shape+(3,))*(1+.35*n+.25*m)[...,None]*lerp(rgb(.8,.72,.6),rgb(1,1,1),sm(-.6,.5,m)[...,None]); return al,.8+0*n,0*n
def gold(c): # gilt copper, worn
    n=c.fbm(.012,1); al=lerp(rgb(.62,.40,.13),rgb(.16,.085,.045),sm(.25,.8,n+(1-c.cav)*.7)[...,None]); return al,.36+.2*sm(-.2,.7,n),.95-.5*sm(.25,.8,n+(1-c.cav)*.7)
def over(base,top,m): m=np.clip(m,0,1); return lerp(base[0],top[0],m[...,None]),lerp(base[1],top[1],m),lerp(base[2],top[2],m)
def flat(c,col,r,m=0): return np.broadcast_to(A(col,float),c.shape+(3,))*1.,np.full(c.shape,float(r)),np.full(c.shape,float(m))

# ---- lamellae: rows of small plates tied with silk
def lame_us(n): return np.linspace(0,1,n+1)
def lame_vs(n,mid=1,e=.004): return sorted(x for k in range(n) for x in [k/n+(e if k else 0)]+[ (k+(j+1)/(mid+1))/n for j in range(mid)]+[(k+1)/n-(e if k<n-1 else 0)])
def lames(n,step=.0045):
    def g(c): f=(c.V*n)%1; return step*(f**.8-.5)-step*.7*sm(.965,1,f)
    return g
def lamellar(n,plate,silk,trim=None,cover=.6,per=.0062,sparse=0,wear=.5,rib=.012,rowcol=None):
    """n rows; the upper `cover` of a row is silk cord, below it the lacquered plates show. sparse: pairs of cords this far apart"""
    def tex(c):
        f=(c.V*n)%1; r=np.floor(c.V*n); jig=.0006*L.noise(c.shape,(max(.008/c.px,1.3),max(.02/c.px,1.3)),c.seed+5); c.f=f
        ph=(c.x+jig)/per; cord=np.sqrt(np.clip(1-(2*(ph%1)-1)**2,0,1)); sag=.03*np.sin(np.floor(ph)*2.4); inb=sm(cover+sag,cover+sag-.05,f)*sm(.0,.02,f)
        if sparse: k=((c.x+per)%sparse)<2*per; inb=inb*k*0+k*sm(.0,.03,f)*sm(.9,.86,f)
        if trim is not None: e=np.minimum(c.x,c.size0-c.x); inb=np.maximum(inb*(e>per*1.7),(e<per*1.5)*1.); 
        braid=.00025*np.sin(c.y/.0028*pi+2.2*np.abs(2*(ph%1)-1)*2)
        row=(c.x/rib+.5*r)%1; pl=.0010*np.sqrt(np.clip(1-((2*row-1)*.98)**2,0,1))+.0014*sm(.90,.985,f)*sm(1,.988,f); hole=((row-.5)**2*rib**2+((f-(cover+.13))*c.size1/n)**2)<.0012**2; pl=pl-.0012*hole
        c.inb=inb; c.hole=hole; c.ph=ph; c.r=r; return lerp(pl+.0*f,.0013*cord+braid+.0010,inb)+.0002*c.fbm(.004,9,2)
    def paint(c):
        base=lacquer(c,plate,.23,wear); n1=c.fbm(.05,11); s=np.broadcast_to(silk,c.shape+(3,))*(1+.3*n1+.15*np.sin(np.floor(c.ph)*7.1))[...,None]
        if rowcol: 
            for k,cc in rowcol.items(): s=np.where((c.r==k)[...,None],np.broadcast_to(cc,s.shape)*(1+.25*n1)[...,None],s)
        if trim is not None: e=np.minimum(c.x,c.size0-c.x); s=np.where((e<per*1.5)[...,None],np.broadcast_to(trim,s.shape)*(1+.3*np.sign(np.sin(c.y/.0035*pi+c.x/.0035*pi)))[...,None],s)
        fade=sm(.2,.9,c.fbm(.08,12)+.3*c.edge); s=lerp(s,s*1.5+.01,fade[...,None]); return over(base,(s,.62+.12*n1,0*n1),c.inb*sm(-.2,.2,c.T*0+1))
    return tex,paint
class LPart(Part):
    def bake(s,w,h,seed): return super().bake(w,h,seed)
_ob=Part.bake
def _bake(s,w,h,seed):
    f0=s.tex
    def t(c): c.size0,c.size1=s.size; return f0(c)
    if f0 is not None: s.tex=t
    if s.flip=='auto':
        U,V=np.meshgrid(np.linspace(.02,.98,9),np.linspace(.02,.98,9)); P=s.S(U,V); N=L.normals(P,False); ref=s.ref if getattr(s,'ref',None) is not None else (P.mean(1,keepdims=True) if s.wrap else P*[0,1,0]+[0,0,-.01]); s.flip=bool(((P-ref)*N).sum()<0)
    r=_ob(s,w,h,seed); s.tex=f0; return r
Part.bake=_bake
def rigid(b): return lambda P,u,v:{b:np.ones(len(P))}
def blend(b1,b2,f): return lambda P,u,v:(lambda k:{b1:1-k,b2:k})(np.clip(f(P,u,v),0,1))
def trunkW(P,u=None,v=None):
    y=P[:,1]; a=sm(1.02,1.13,y); b=sm(.93,1.02,y); return {'chest':a,'spine':(1-a)*b,'hips':(1-a)*(1-b)}

def tube(pts,r,n_u,n_v,paint,tex=None,geo=None,weight=None,name='tube',front=(0,0,-1),shape=None,density=1,mirror=False,turn=0,caps=False,ao=1,vs=None,lod=2,us=None):
    """a pipe along points; r = radius or list; shape(u,v,r)->radius"""
    pts=A(pts,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; ln=d[-1]; C=CubicSpline(d/ln,pts,axis=0) if len(pts)>2 else (lambda t:pts[0]+(pts[1]-pts[0])*np.asarray(t)[...,None]); rr=np.broadcast_to(r,len(pts)) if np.ndim(r)<2 else A(r); 
    R=(lambda t:np.interp(t,d/ln,rr)) if np.ndim(r)<2 else (lambda t:np.stack([np.interp(t,d/ln,rr[:,k]) for k in range(2)],-1))
    # frame carried along the path without twist
    tt=np.linspace(0,1,81); Q=C(tt); T=nrm(np.gradient(Q,axis=0)); F=[]; f=A(front,float)
    for t in T: f=f-t*np.dot(f,t); f/=np.linalg.norm(f); F.append(f)
    F=A(F); G=np.cross(T,F); it=lambda M,v:nrm(np.stack([np.interp(v,tt,M[:,k]) for k in range(3)],-1))
    def S(U,V):
        a=2*pi*U+turn; q=C(np.clip(V,0,1)); k=R(V); k0,k1=(k[...,0],k[...,1]) if k.ndim>V.ndim else (k,k)
        if caps: e=np.sqrt(np.clip(1-(1-np.clip(np.minimum(V,1-V)*ln/np.maximum(k0,1e-4),0,1))**2,0,1)); k0,k1=k0*e,k1*e
        if shape: k0=k1=shape(U,V,k0)
        return q+it(F,V)*(np.cos(a)*k0)[...,None]+it(G,V)*(np.sin(a)*k1)[...,None]
    m=float(np.mean(R(np.linspace(0,1,9)))); return Part(name,S,us if us is not None else np.linspace(0,1,n_u+1),vs if vs is not None else np.linspace(0,1,n_v+1),weight or rigid('hips'),paint,geo,tex,(2*pi*m,ln),'auto',True,mirror,density,ao=ao,lod=lod)
def cord(pts,r,col,weight,n_v=None,name='cord',strands=3,density=1,mirror=False,rough=.6,straw_=False):
    ln=np.linalg.norm(np.diff(A(pts),axis=0),axis=1).sum(); tw=ln/(r*7)
    def tex(c): p=(c.U*strands+c.V*tw*strands/2)%1; c.st=p; return r*.35*np.sqrt(np.clip(1-(2*p-1)**2,0,1))+(.0003*L.noise(c.shape,(max(.02/c.px,1.5),max(.001/c.px,1.3)),c.seed))
    def paint(c):
        if straw_: return straw(c,col)
        n=c.fbm(.03,1); return np.broadcast_to(col,c.shape+(3,))*(1+.35*n)[...,None]*(.55+.45*np.sqrt(np.clip(1-(2*c.st-1)**2,0,1)))[...,None],rough+.1*n,0*n
    return tube(pts,r,8,n_v or max(6,int(ln/(r*2.6))),paint,tex,None,weight,name,density=density,mirror=mirror,caps=True,ao=.8)
def panel(S,size,nu,vs,weight,paint,tex=None,geo=None,name='panel',hem=.003,mirror=False,density=1,ref=None,ao=1,us=None,lod=2):
    p=Part(name,S,us if us is not None else np.linspace(0,1,nu+1),vs,weight,paint,geo,tex,size,'auto',False,mirror,density,hem,ao,lod=lod); p.ref=ref; return p

# ---- limbs
armP=[J['uarmR']+[-.012,.012,0],J['uarmR']*.55+J['farmR']*.45,J['farmR'],J['farmR']*.5+J['handR']*.5,J['handR']]
BACK=-A(SK['grip']['R']['palm']); HF=A(SK['grip']['R']['f']); HAX=A(SK['grip']['R']['axis']); GC=A(SK['grip']['R']['c'])
def armW(P,u=None,v=None):
    a,b,c=J['uarmR'],J['farmR'],J['handR']; d1=nrm(b-a); d2=nrm(c-b); bis=nrm(d1+d2); e=sm(-.035,.035,(P-b)@bis); w=sm(-.025,.02,(P-c)@d2); s=sm(.05,-.035,(P-a)@d1); return {'clavR':s*(1-e),'uarmR':(1-e)*(1-s),'farmR':e*(1-w),'handR':e*w}
legP=[J['thighR'],J['shinR'],J['footR']]
def legW(P,u=None,v=None):
    h,k,f=legP; e=sm(-.05,.05,(k[1]-P[:,1])); w=sm(.10,.05,P[:,1]); t=sm(.98,.80,P[:,1]+.25*np.maximum(0,.05-P[:,0])*4); return {'hips':(1-t)*(1-e),'thighR':t*(1-e),'shinR':e*(1-w),'footR':e*w}
def sleeve(col,name='sleeve',r=(.075,.068,.06,.056,.05,.045),folds=1.,seed=5,upto=1.,density=.8,paint=None,nv=26):
    pts=[armP[0],armP[1],armP[2],armP[3],armP[4]]; pts=[A([.118,1.372,-.012])]+pts; r=(r[0]*.62,)+tuple(r)[1:]
    def geo(c): # wrinkles run round the arm and crowd at the elbow
        t=c.V; w=.004+.006*np.exp(-((t-.52)/.13)**2); a=c.fbm(.05,seed,3); r1=1-np.abs(np.sin((t*22+a*2.2+np.sin(2*pi*c.U)*.8))); r2=1-np.abs(np.sin(t*9+a*3+np.cos(2*pi*c.U+1)*1.6)); return folds*(w*(r1**1.5*.7+r2**2*.9)-.004+.003*a)
    return tube(pts,r,20,nv,paint or (lambda c:cloth(c,col)),weave,geo,armW,name,front=-BACK,density=density,mirror=True)
def body_hand(paint,tex=None,density=1.1):
    k=BW[:,NAMES.index('handR')]>.45; F=BF[k[BF].all(1)]; i=np.unique(F); m=-np.ones(len(BV),int); m[i]=np.arange(len(i)); V=BV[i]+0; return MeshPart('hand',V,m[F],lambda P,u,v:(lambda w:{'farmR':1-w,'handR':w})(sm(-.03,.015,(P-J['handR'])@nrm(J['handR']-J['farmR']))),paint,True,density,tex)
def limbplate(center,ax,out,length,width,curve,rise,weight,paint,tex=None,geo=None,nu=8,vs=None,name='plate',taper=1.,mirror=True,hem=.003,density=1):
    """curved plate: along ax, facing out, bent round the axis through center with radius curve"""
    ax=nrm(A(ax,float)); out=nrm(out-ax*np.dot(out,ax)); s=np.cross(ax,out); c0=A(center,float)
    def S(U,V): a=(U-.5)*width/curve*lerp(1,taper,V); q=c0+(V-.5)[...,None]*length*ax; return q+out*((curve+rise(V) if callable(rise) else curve+rise)*np.cos(a)-curve)[...,None]+s*(curve*np.sin(a))[...,None]
    return panel(S,(width,length),nu,vs if vs is not None else np.linspace(0,1,7),weight,paint,tex,geo,name,hem,mirror,density,ref=c0)

def foot(tabi,strawcol,rope):
    """split sock and straw sandal; sole on y 0"""
    fx=J['footR'][0]; P=[]; path=A([[0,.20,.000],[0,.12,.004],[0,.072,-.012],[0,.052,-.055],[0,.044,-.11],[0,.036,-.16],[0,.033,-.20],[0,.031,-.222]]); path[:,0]=fx
    r=[[.043,.040],[.040,.036],[.047,.037],[.041,.040],[.031,.045],[.021,.047],[.015,.040],[.004,.012]]
    def geo(c): b=np.cos(2*pi*c.U); return .024*np.exp(-((c.V-.31)/.085)**2)*np.clip(-b,0,1)**1.5+.002*c.fbm(.03,3)+.0015*np.sin(c.V*90+2*np.sin(2*pi*c.U))*sm(.35,.1,c.V)
    split=lambda c:-.007*np.exp(-((((c.U+.5)%1-.5)*.26+.012)/.0035)**2)*sm(.72,.86,c.V)
    fw=lambda P,u,v:(lambda t,s:{'shinR':s,'footR':(1-t)*(1-s),'toeR':t})(sm(-.125,-.165,P[:,2]),sm(.10,.17,P[:,1]))
    P.append(tube(path,r,18,20,lambda c:cloth(c,tabi,.25),lambda c:weave(c)+split(c),geo,fw,'tabi',front=(0,0,-1),mirror=True,density=.8))
    def S(U,V):
        a=2*pi*U; z=-np.cos(a); k=np.where(V<.45,V/.45,np.where(V<.55,1.,(1-V)/.45)); y=np.where(V<.45,.024,np.where(V<.55,.024-.02*(V-.45)/.1,.002)); zz=-.078+z*.150; w=.046-.006*z-.007*np.cos(2*a); return np.stack([fx+np.sin(a)*w*k,y+.004*np.maximum(0,-zz-.17)*k*6,-.078+(zz+.078)*k],-1)
    tex=lambda c:.0016*np.abs(np.sin(c.V*70))*1.+.0012*np.abs(np.sin(c.U*2*pi*26+np.floor(c.V*22)*1.6))
    P.append(Part('sandal',S,np.linspace(0,1,19),[.02,.25,.44,.5,.56,.75,.98],fw,lambda c:straw(c,strawcol),None,tex,(.5,.2),'auto',True,True,.55)); P[-1].ref=A([[[fx,.013,-.078]]])
    hw=.052
    for pts in ([[fx-hw,.02,-.03],[fx-.040,.075,-.052],[fx,.098,-.045],[fx+.040,.075,-.052],[fx+hw,.02,-.03]],[[fx-.004,.030,-.182],[fx-.022,.058,-.125],[fx-.047,.045,-.075]],[[fx-.004,.030,-.182],[fx+.024,.057,-.125],[fx+.047,.045,-.075]],[[fx-.046,.09,.0],[fx,.115,-.050],[fx+.046,.09,.0],[fx,.088,.048],[fx-.046,.09,.0]]): P.append(cord(pts,.0055,rope,fw,n_v=10,name='strap',mirror=True,density=.6,straw_=True))
    return P

# ---- cloth that was really hung: Blender's cloth solver on the body, on a grid, so it stays a Part
def drape(name,P0,pins,frames=45,extra=.12,floorx=None,stiff=8,bend=.4,mass=.25,wrap=True,grav=1.):
    fn=f'/tmp/ch/cloth-{name}.npy'
    if os.path.exists(fn): return np.load(fn)
    import bpy, time; t0=time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; h,w=P0.shape[:2]; id=np.arange(h*w).reshape(h,w); nx=np.roll(id,-1,1) if wrap else id[:,1:]; a=id if wrap else id[:,:-1]; F=np.stack([a[:-1],nx[:-1],nx[1:],a[1:]],-1).reshape(-1,4)
    def mk(n,V,F): m=bpy.data.meshes.new(n); m.from_pydata(V.tolist(),[],F.tolist()); o=bpy.data.objects.new(n,m); sc.collection.objects.link(o); return o
    z=lambda V:np.stack([V[...,0],-V[...,2],V[...,1]],-1) # Blender's z is up
    b=mk('body',z(BV),BF); b.modifiers.new('c','COLLISION'); b.collision.thickness_outer=.006; b.collision.cloth_friction=8
    if floorx is not None: q=mk('wall',A([[floorx,-1,-.2],[floorx,1,-.2],[floorx,1,.86],[floorx,-1,.86]],float),A([[0,1,2,3]])); q.modifiers.new('c','COLLISION'); q.collision.thickness_outer=.003
    o=mk('cloth',z(P0.reshape(-1,3)),F); g=o.vertex_groups.new(name='pin'); 
    for i,p in enumerate(pins.reshape(-1)):
        if p>0: g.add([i],float(p),'REPLACE')
    m=o.modifiers.new('cl','CLOTH'); s=m.settings; s.quality=5; s.mass=mass; s.tension_stiffness=s.compression_stiffness=stiff; s.shear_stiffness=stiff*.4; s.bending_stiffness=bend; s.vertex_group_mass='pin'; s.shrink_min=-extra; s.air_damping=2; s.effector_weights.gravity=grav; c=m.collision_settings; c.use_collision=True; c.distance_min=.005; c.collision_quality=2; c.use_self_collision=True; c.self_distance_min=.004
    m.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; V=np.zeros(h*w*3); e.vertices.foreach_get('co',V); V=V.reshape(h,w,3); R=np.stack([V[...,0],V[...,2],-V[...,1]],-1); np.save(fn,R); print('  draped',name,round(time.time()-t0,1),flush=True); return R
def gridS(G,wrap):
    """smooth surface through a grid of points"""
    H,W=G.shape[:2]
    def S(U,V):
        y=np.clip(V*(H-1),0,H-1); x=U*W if wrap else np.clip(U*(W-1),0,W-1); return np.stack([ndi.map_coordinates(np.pad(G[...,k],((0,0),(4,4)),'wrap') if wrap else G[...,k],[y,x+(4 if wrap else 0)],order=3,mode='nearest') for k in range(3)],-1)
    return S
def trousers(name,paint,knee_out=.05,end=.36,endr=.058,full=1.,nu=40,nv=34,density=.8,geo=None,hem=0,extra=.16,loose=False,ends=None):
    """one leg, from the waist to `end`; the other is its mirror"""
    def P0(U,V):
        a=2*pi*U; y=lerp(1.0,end,V); s,c=np.sin(a),np.cos(a); A0,f,b=trunk(np.maximum(y,.93)); wx=A0+.018; q=around(a,np.full_like(U,1.0),.012); top=np.stack([np.maximum(q[...,0],.004),y,q[...,2]],-1)
        t=np.clip((.896-y)/(.896-.463),0,1.4); cx=lerp(.114,.164,np.minimum(t,1))+np.maximum(0,(t-1))*.07; cz=lerp(-.013,-.033,np.minimum(t,1)); r=full*lerp(.112,.098,np.clip(t,0,1)) if loose else np.where(y>.46,full*lerp(.112,.094,np.clip(t,0,1)),lerp(full*.094,endr,sm(.46,end+.01,y))); leg=np.stack([np.maximum(cx+s*r,.004+.004*c),y,cz-c*r*1.08],-1); k=sm(1.0,.84,y)[...,None]; return top*(1-k)+leg*k
    U,V=np.meshgrid(np.arange(80)/80,np.linspace(0,1,84)); G=P0(U,V); pin=np.zeros(U.shape); pin[:3]=1; 
    if not loose: pin[-3:]=1
    G=drape(name,G,pin,32,extra,0.0); S=gridS(G,True); return tube_like(name,S,(.62*full,1.0-end),nu,nv,legW if not loose else hemW,paint,density,geo)
def hemW(P,u=None,v=None): # long hakama: thigh, shin, and a free hem
    w=legW(P); h=sm(.42,.12,P[:,1])*.85; o={k:x*(1-h) for k,x in w.items()}; o['footR']=0*h; o['shinR']=o['shinR']+w['footR']*(1-h); o['hemR']=h; return o
def tube_like(name,S,size,nu,nv,weight,paint,density=1,geo=None,mirror=True,tex=weave,wrap=True): return Part(name,S,np.linspace(0,1,nu+1),np.linspace(0,1,nv+1),weight,paint,geo,tex,size,'auto',wrap,mirror,density)

# ---- blades. Weapon space: y along the blade, edge to -z, first hand at 0
def blade(l,w=.030,curve=.018,base=.045,name='blade',nodachi=1):
    a=np.linspace(0,1,33)
    def S(U,V):
        # section round: back, ridge, edge, ridge
        q=U*2*pi; prof=lambda q:(np.interp(q,[0,.5,2.2,pi,2*pi-2.2,2*pi-.5,2*pi],[0,.0033,.0036,0,-.0036,-.0033,0]),np.interp(q,[0,.5,2.2,pi,2*pi-2.2,2*pi-.5,2*pi],[.5,.48,.10,-.5,.10,.48,.5])); x,z=prof(q); tip=np.clip((V-.955)/.045,0,1); ww=w*(1-.22*V)*nodachi; y=base+V*l; back=curve*4*(V*(1-V))*0+curve*V**2*1.6; zz=z*ww; zz=np.where(zz<0,zz*(1-tip**1.6),zz*(1-tip**3*.98)); zz=lerp(zz,.5*ww*(1-tip**2),tip**6); return np.stack([x*nodachi**.7*(1-.35*V)*(1-tip**2*.97),y,zz+back],-1)
    def paint(c):
        z=(np.interp(c.U*2*pi,[0,.5,2.2,pi,2*pi-2.2,2*pi-.5,2*pi],[.5,.48,.10,-.5,.10,.48,.5])); wav=-.24+.035*np.sin(c.y*170+2*np.sin(c.y*47))+.02*c.fbm(.01,4); h=sm(wav+.02,wav-.02,z); n=c.fbm(.004,2); st=c.fbm(.05,6); al=lerp(rgb(.42,.42,.43),rgb(.66,.66,.66),h[...,None])*(1+.05*n)[...,None]; return al,.20+.13*h+.07*sm(.2,.8,st)+.02*n,np.full(c.shape,1.)
    return Part(name,S,[0,.08,.2,.35,.42,.5,.58,.65,.8,.92,1],np.r_[np.linspace(0,.9,13),.93,.955,.97,.985,.996],None,paint,None,lambda c:0*c.U,(.064*nodachi,l),'auto',True,False,1.,ao=0)
def hilt(l=.245,r=(.0125,.0165),wrapc=(.02,.022,.025),guard=.037,top=.045,name='hilt',disc=(.05,.045,.04)):
    P=[]; per=.032*r[1]/.0165
    def tex(c): a=((c.U*2+c.y/per)%1),((c.U*2-c.y/per)%1); b=lambda q:np.sqrt(np.clip(1-((2*q-1)/.72)**2,0,1)); c.d=np.maximum(b(a[0]),b(a[1])); up=(np.floor(c.y/per*2)%2); return .0022*c.d+.0003*np.sin((c.x+c.y)/.0011)
    def paint(c): ray_=flat(c,(.42,.38,.30),.6); n=c.fbm(.002,5,2); ray_=(ray_[0]*(1+.3*n)[...,None],ray_[1],ray_[2]); return over(ray_,cloth(c,wrapc,.3,.75),sm(.1,.4,c.d))
    P.append(tube([[0,top-.012,0],[0,top-l*.5,.0],[0,top-l-.01,.004]],[[r[1],r[0]],[r[1]*.93,r[0]*.93],[r[1]*1.04,r[0]*1.04]],12,8,paint,tex,None,rigid('handR'),name,front=(0,0,-1)))
    P.append(tube([[0,top-l-.006,.004],[0,top-l-.022,.004]],[[r[1]*1.12,r[0]*1.15],[r[1]*.9,r[0]*.9]],12,3,lambda c:iron(c,(.12,.11,.10),.3),None,None,rigid('handR'),'pommel',front=(0,0,-1),caps=True))
    P.append(tube([[0,top-.002,0],[0,top-.0012,0],[0,top+.0045,0],[0,top+.0055,0]],[guard*.3,guard,guard,guard*.3],20,3,lambda c:iron(c,disc,.35,.5),lambda c:.0006*np.sin(c.U*2*pi*16)*0,None,rigid('handR'),'tsuba',vs=[0,.16,.84,1]))
    P.append(tube([[0,top+.004,0],[0,top+.03,0]],[[r[1]*.98,.0052*r[0]/.0125],[r[1]*.92,.0046*r[0]/.0125]],10,2,gold,None,None,rigid('handR'),'habaki',front=(0,0,-1)))
    return P
def saya(col,path,r=(.0175,.0115),weight=rigid('saya'),cordc=(.4,.27,.09),blunt=1.):
    P=[tube(path,[[r[0],r[1]]]*len(path),12,14,lambda c:over(lacquer(c,col,.2,.35),iron(c,(.12,.11,.1),.3),(sm(.05,.045,c.V)+sm(.965,.97,c.V))),lambda c:.0008*(c.V<.05)+.0008*(c.V>.967),None,weight,'saya',front=(0,1,0),caps=True,vs=[0,.004,.012,.03,.1,.2,.32,.45,.6,.75,.88,.96,.985,.996,1])]; p=A(path,float); c0=p[0]*.8+p[1]*.2; t=nrm(p[1]-p[0]); a=nrm(np.cross(t,[0,1,0])); b=np.cross(a,t)
    for k in range(3): ph=np.linspace(0,2*pi,9); P.append(cord([c0+t*(.012*k)+a*math.cos(q)*(r[1]+.004)+b*math.sin(q)*(r[0]+.004) for q in ph],.0038,cordc,weight,n_v=9,name='sageo',density=.7))
    return P
