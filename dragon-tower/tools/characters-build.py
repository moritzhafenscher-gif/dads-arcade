# python3 tools/characters-build.py [hero ronin spearman shadow boss] [--quick]  -> assets/characters/<kind>.bin, -colour/-normal/-orm.webp, characters.json
# Needs bpy, scipy and the body from tools/characters-body.py.
import bpy, importlib.util, sys, os
_s=importlib.util.spec_from_file_location('cparts',os.path.join(os.path.dirname(os.path.abspath(__file__)),'characters-parts.py')); X=importlib.util.module_from_spec(_s); _s.loader.exec_module(X); globals().update({k:v for k,v in vars(X).items() if not k.startswith('__')})
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','characters')
GOLD=rgb(.42,.27,.075)
ORDER=['hips','spine','chest','neck','head']+[b+s for s in 'LR' for b in ('clav','uarm','farm','hand')]+[b+s for s in 'LR' for b in ('thigh','shin','foot','toe')] # as BONES in pose.js

def cuirass(s):
    n=s.rows; top=lambda th:np.interp(np.abs((th+pi)%(2*pi)-pi),[0,.55,1.05,1.75,2.3,pi],[1.345,1.345,1.225,1.225,1.375,1.385]); lo=1.005
    def S(U,V): th=2*pi*(U-.5)+pi*0; y=lerp(top(th),lo,V); q=around(th,y,s.out+.016*np.sin(pi*np.clip((y-lo)/.33,0,1))+.016*sm(1.19,1.33,y)); return q
    tex,paint=s.doskin(n)
    P=[Part('do',S,np.linspace(0,1,41),lame_vs(n,2),trunkW,paint,lames(n,.005),tex,(1.12,.33),'auto',True,False,1.15,.004)]
    # shoulder straps
    for sg in (1,):
        zz=np.linspace(-.125,.112,25); xx=np.linspace(.080,.146,6); Y=np.zeros((25,6))
        for i,z in enumerate(zz):
            for j,x in enumerate(xx): Y[i,j]=min(1.452,1.475-ray((x,1.475,z),(0,-1,0),.5))
        Y=ndi.gaussian_filter(np.maximum(Y,1.31),(1.5,1),mode='nearest')+.020
        def St(U,V): return np.stack([lerp(.080,.146,U),ndi.map_coordinates(Y,[V*24,U*5],order=1,mode='nearest'),lerp(-.136,.122,V)],-1)
        P.append(panel(St,(.075,.24),4,np.linspace(0,1,9),rigid('chest'),lambda c:over(lacquer(c,s.plate,.25),(np.broadcast_to(GOLD*.8,c.shape+(3,)),.6+0*c.U,0*c.U),(np.minimum(c.U,1-c.U)<.07)*1.),None,lambda c:.004*np.cos(pi*(c.U-.5)),'strap',.005,True,.8,ref=A([[[.1,1.2,-.01]]])))
    return P
def skirts(s):
    P=[]; n=s.krows; ang=[0,.92,1.85,2.72,-2.72,-1.85,-.92]; hw=[.40,.40,.42,.36,.36,.42,.40]
    tex,paint=lamellar(n,s.plate,s.silk,s.trim,s.cover,rowcol={n-1:s.last} if s.last is not None else None,sparse=s.sparse)
    for i in range(4):
        def S(U,V,i=i):
            th=ang[i]+(U-.5)*2*hw[i]*lerp(.93,1.0,V); y=lerp(1.012,s.klow,V); q=around(th,np.full_like(U,1.0),s.out+.018+V*.05); q=q+np.stack([0*U,0*U,0*U],-1); q[...,1]=y; return q
        P.append(panel(S,(.165,1.012-s.klow),6,lame_vs(n,1),(lambda b:lambda P,u,v:(lambda k:{'hips':1-k,b:k})(sm(.0,.25,v)))('kz%dR'%i if i else 'kz0'),paint,tex,lames(n,.0045),'kusazuri%d'%i,.0035,i>0,1.0))
    ex=[]
    for i,a in enumerate(ang[:4]):
        p=around(A(a),A(1.005),s.out+.015); q=around(A(a),A(1.0),s.out+.066); q[1]=s.klow
        for sd in ([''] if i==0 else 'RL'): k=A([-1,1,1]) if sd=='L' else 1; ex.append(dict(name=f'kz{i}{sd}',parent='hips',at=(p*k).round(4).tolist(),tip=((q-p)*k).round(4).tolist(),stiff=60 ,damp=7,hit='thigh'))
    return P,ex
def shoulders(s):
    n=s.srows; w,h=s.ssize; top=1.432; cx=.268
    def S(U,V): a=(U-.5)*w/.13*lerp(.94,1.03,V); r=.13; return np.stack([cx-r+r*np.cos(a)+.012*np.sin(V*pi)+V*.012,top-V*h+0*a,-.012+r*np.sin(a)*1.04],-1)
    tex,paint=lamellar(n,s.plate,s.silk,s.trim,s.cover,rowcol={n-1:s.last} if s.last is not None else None,sparse=s.sparse)
    P=[panel(S,(w,h),10,[0,.012]+[x*.93+.07 for x in lame_vs(n,1)],rigid('sodeR'),lambda c:over(paint(c),lacquer(c,s.plate,.22,.6),sm(.072,.066,c.V)),lambda c:tex(c)*(c.V>.07),lambda c:lames(n,.005)(NS(V=np.clip((c.V-.07)/.93,0,1)))+.006*sm(.07,.055,c.V)*sm(0,.03,c.V),'sode',.0045,True,1.05,ref=A([[[.10,1.3,-.012]]]),ao=.7)]
    ex=[dict(name='sode'+k,parent='clav'+k,at=[g*.225,1.430,-.014],tip=[g*.050,-h*.92,0],stiff=70,damp=9,hit='arm') for k,g in (('R',1),('L',-1))]
    P.append(cord([[.150,1.438,-.055],[.19,1.452,-.05],[.255,1.436,-.045]],.0045,GOLD,rigid('clavR'),name='sodecord',mirror=True,density=.6)); P.append(cord([[.140,1.440,.03],[.185,1.455,.025],[.255,1.436,.02]],.0045,GOLD,rigid('clavR'),name='sodecord',mirror=True,density=.6))
    return P,ex
def splints(n,plate,strap):
    """long thin iron plates side by side, joined by mail"""
    def tex(c): f=(c.U*n)%1; m=sm(.40,.34,np.abs(f-.5))*sm(.0,.03,c.V)*sm(1,.97,c.V); c.m=m; q=c.px*2.6; k=max(.0042,q*1.6); ring=np.abs(np.sin(c.x/k*pi)*np.sin(c.y/k*pi)); rv=np.exp(-(((f-.5)*c.size0/n)**2+((c.V*5%1-.5)*c.size1/5)**2)/.0025**2); return m*(.0030*np.sqrt(np.clip(1-(2*f-1)**2*.9,0,1))+.0008*rv)+(1-m)*.0011*ring
    def paint(c): return over(iron(c,(.20,.20,.20),.5),lacquer(c,plate,.27,.8),c.m)
    return tex,paint
def arms(s):
    P=[sleeve(s.cloth2,folds=1.25)]; t,p=splints(5,s.plate,None); d=nrm(J['handR']-J['farmR'])
    P.append(limbplate(J['farmR']+d*.137,d,BACK,.185,.135,.056,0,armW,p,t,lambda c:.004*np.sin(c.V*pi),8,np.linspace(0,1,9),'kote',.82,density=1.1))
    u=nrm(J['farmR']-J['uarmR']); P.append(limbplate(J['uarmR']+u*.175,u,BACK,.095,.10,.064,.002,armW,p,t,None,6,np.linspace(0,1,5),'upperplate',.95))
    P.append(limbplate(J['farmR']+BACK*.004,nrm(u+d),BACK,.075,.075,.045,lambda V:.012*np.sin(V*pi),lambda P,u,v:{'uarmR':.5+0*u,'farmR':.5+0*u},lambda c:lacquer(c,s.plate,.25,.8),lambda c:.0009*np.cos(np.hypot(c.U-.5,c.V-.5)*40)*sm(.5,.3,np.hypot(c.U-.5,c.V-.5)),None,6,np.linspace(0,1,7),'elbow'))
    # hand: leather glove from the body's own closed fist, iron plate over the back
    P.append(body_hand(lambda c:(lambda n:(s.glove*(1+.35*n)[...,None],.62+.15*n,0*n))(c.fbm(.012,1)),lambda c:.0005*c.fbm(.003,4,3)+.0009*np.maximum(0,np.sin(c.fbm(.02,5)*12))**4*0))
    h=J['handR']+HF*.048+BACK*.0; P.append(limbplate(h-BACK*.022,HF,BACK,.092,.092,.055,0,rigid('handR'),lambda c:lacquer(c,s.plate,.24,.9),lambda c:.0012*(np.abs(c.V-.75)<.02)+.0009*sm(.05,.03,np.minimum(np.minimum(c.U,1-c.U),np.minimum(c.V,1-c.V))),lambda c:.007*np.sin(np.clip(c.V,0,1)*pi)-.010*sm(.8,1,c.V),7,np.linspace(0,1,7),'tekko',1.05))
    return P
def legs(s,name):
    P=[trousers('hakama',lambda c:cloth(c,s.hakama,.25),full=1.18,endr=.066,end=.385,density=.75)]; k,f=J['shinR'],J['footR']; d=nrm(f-k)
    P.append(tube([k+d*.045,k+d*.15,k+d*.30,f+[0,.045,0]],[.066,.066,.052,.045],14,10,lambda c:cloth(c,s.cloth2,.3),lambda c:weave(c)+.0016*np.abs(np.sin(c.V*26+.8*np.sin(2*pi*c.U)))**6,lambda c:.004*c.fbm(.05,4),legW,'kyahan',mirror=True,density=.7))
    t,p=splints(5,s.plate,None); P.append(limbplate(k+d*.185+[0,0,0],d,A([.12,0,-1.]),.27,.165,.064,lambda V:-.013*sm(.35,1,V)+.004,legW,p,t,None,9,np.linspace(0,1,9),'suneate',.80,density=1.1))
    P.append(limbplate(k+d*.035+[0,.0,-.0],d,A([.12,0,-1.]),.105,.12,.076,lambda V:.010*np.sin(V*pi),lambda P,u,v:{'shinR':.75+0*u,'thighR':.25+0*u},lambda c:lacquer(c,s.plate,.24,.9),lambda c:.0014*np.abs(np.sin(c.V*pi*3))**8,None,8,np.linspace(0,1,7),'knee',.95))
    for y in (.12,.27): q=k+d*y; P.append(tube([q+[0,.012,0],q-[0,.012,0]],.069-.05*y,12,2,lambda c:cloth(c,s.cloth2*1.6+.004,.2),weave,None,legW,'strap',mirror=True,density=.5,vs=[0,1]))
    return P+foot(s.tabi,rgb(.34,.25,.13),rgb(.30,.215,.11))
def belt(s,col,ropecol=None):
    th=np.linspace(0,2*pi,25); P=[]
    def S(U,V): q=around(2*pi*(U-.5),lerp(1.035,.965,V)+0*U,s.out+.006); return q
    P.append(Part('sash',S,np.linspace(0,1,33),np.linspace(0,1,5),trunkW,lambda c:cloth(c,col,.2),lambda c:.004*np.sin(c.V*pi)+.0026*np.abs(np.sin(c.V*pi*3+1.2*c.fbm(.12,3)+.5*np.sin(c.U*12))),weave,(1.05,.07),'auto',True,False,.8))
    if ropecol is not None:
        for y,o in ((1.012,.021),(.992,.024)): P.append(cord([around(A(a),A(y+.006*math.sin(a*2+o*90)),s.out+o) for a in th],.0085,ropecol,trunkW,n_v=44,name='rope',density=.9,straw_=True))
        k=around(A(.35),A(1.0),s.out+.032)
        P.append(cord([k+[-.03,.012,0],k+[0,.02,-.014],k+[.026,-.002,-.008],k+[0,-.018,-.013],k+[-.022,.004,-.004],k+[.012,.014,-.018]],.0085,ropecol,rigid('hips'),n_v=16,name='knot',straw_=True))
        for a,b in ((-.012,.21),(.02,.17)): P.append(cord([k+[a,-.01,-.012],k+[a*1.6,-.07,-.022],k+[a*2.6,-b,-.026]],.0075,ropecol,lambda P,u,v:(lambda t:{'hips':1-t,'tail':t})(sm(.99,.95,P[:,1])),n_v=10,name='ropeend',straw_=True))
        return P,[dict(name='tail',parent='hips',at=k.round(4).tolist(),tip=[.02,-.2,-.03],stiff=16,damp=3,hit='thigh')]
    return P,[]
def headrays(th,y,out):
    """distance of the face from a vertical axis, smoothed"""
    o=np.zeros(th.shape); 
    for i in np.ndindex(th.shape): d=(math.sin(th[i]),0,-math.cos(th[i])); q=ray((d[0]*.3,y[i],-.02+d[2]*.3),(-d[0],0,-d[2]),.3); o[i]=min(.3-q,.125) if q else .07
    return o+out
def face(skin,lo=1.535,hi=1.665):
    f=BV[BF].mean(1); k=(BW[:,NAMES.index('head')][BF].min(1)>.5)&(f[:,1]>lo)&(f[:,1]<hi)&(f[:,2]<-.055)&(np.abs(f[:,0])<.075); F=BF[k]; i=np.unique(F); m=-np.ones(len(BV),int); m[i]=np.arange(len(i))
    def paint(c): n=c.fbm(.02,1); eye=np.minimum(np.hypot(np.abs(c.P[...,0])-.032,(c.P[...,1]-1.599)*1.3),1); return skin*(1+.2*n)[...,None]*lerp(.35,1,sm(.012,.026,eye))[...,None],.55+.1*n,0*n
    P=[MeshPart('face',BV[i],m[F],rigid('head'),paint,False,.8,lambda c:.0003*c.fbm(.003,3,3))]
    def S(U,V): a,b=2*pi*U,pi*V; return np.stack([.0319+.0118*np.sin(b)*np.sin(a),1.5992+.0118*np.cos(b),-.1185-.0118*np.sin(b)*np.cos(a)],-1)
    P.append(Part('eye',S,np.linspace(0,1,9),np.linspace(.02,.98,6),rigid('head'),lambda c:(lambda d:(lerp(rgb(.02,.012,.008),rgb(.42,.36,.30),sm(.42,.5,d)[...,None]),.12+0*d,0*d))(np.hypot(((c.U+.5)%1-.5)*2*pi,(c.V-.5)*pi)),None,None,(.05,.03),'auto',True,True,.6,ao=.8)); return P
def mask(s,style='half'):
    """iron half mask: the face below it, stronger: cheek bones, nose folds, open mouth, chin"""
    ylo,yhi=1.478,1.606; g=np.meshgrid(np.linspace(-1.75,1.75,71),np.linspace(1.62,1.47,50)); R=headrays(g[0],g[1],0); R=ndi.gaussian_filter(np.maximum(R,ndi.gaussian_filter(R,2)),.7)
    fr=lambda th,y:ndi.map_coordinates(R,[(1.62-y)/.15*49,(th+1.75)/3.5*70],order=1,mode='nearest')
    def yy(U,V): th=(U-.5)*3.3; a=np.abs(th); t=np.interp(a,[0,.10,.22,.42,.8,1.3,1.65],[1.603,1.600,1.584,1.572,1.574,1.592,1.60]); b=np.interp(a,[0,.5,1.1,1.65],[1.484,1.488,1.512,1.545]); return th,lerp(t,b,V)
    def S(U,V): th,y=yy(U,V); r=fr(th,y)+.007+.005*sm(.35,.1,np.abs(th))+.006*sm(1.525,1.49,y)*np.cos(np.clip(th,-1.5,1.5)); return np.stack([np.sin(th)*r,y,-.02-np.cos(th)*r],-1)
    def geo(c):
        th,y=yy(c.U,c.V); a=np.abs(th); fierce=1.7 if style=='dragon' else 1.; h=.005*np.exp(-((a-.62)/.2)**2-((y-1.562)/.012)**2)*fierce # cheek
        for i,(k,w) in enumerate(((.30,.0026),(.42,.0024),(.54,.002))): h+=fierce*w*np.exp(-((a-k-(1.565-y)*3.2)/.035)**2)*sm(1.50,1.53,y)*sm(1.585,1.565,y) # folds from the nose
        mouth=((a/.40)**2+((y-1.5225-.004*np.cos(a*4))/.0085)**2); h-=.011*sm(1.15,.75,mouth); h+=.0035*np.exp(-((mouth-1.45)/.35)**2); h+=.003*np.exp(-(a/.2)**2-((y-1.497)/.007)**2); h+=.003*sm(.05,.0,np.minimum(c.V,1-c.V))*1.
        if style=='dragon': h+=.007*np.exp(-((a-.16)/.09)**2-((y-1.556)/.008)**2)+.006*np.maximum(0,np.sin(a*9-(y-1.5)*160))**2*sm(.55,1.1,a)
        return h
    def tex(c): return .0009*np.maximum(0,np.sin(c.y/.0042*pi))**3*sm(.35,.1,np.abs((c.U-.5)*3.3))*0+.0003*c.fbm(.004,3,2)
    def paint(c):
        th,y=yy(c.U,c.V); mouth=((th/.40)**2+((y-1.5225-.004*np.cos(th*4))/.0085)**2); b=iron(c,s.maskc,s.maskrust,.4) if style!='dragon' else lacquer(c,s.maskc,.24,.8); teeth=(np.abs(y-1.5275)<.0032)*(mouth<.95)*(np.abs(np.sin(th*26))>.25); d=over(b,flat(c,(.006,.005,.005),.8),sm(1.05,.8,mouth)); return over(d,gold(c),teeth*1.)
    P=[panel(S,(.31,.115),30,np.linspace(0,1,23),rigid('head'),paint,tex,geo,'menpo',.003,False,1.5,ref=A([[[0,1.54,-.02]]]))]
    def T(U,V): th=(U-.5)*2.7; r=lerp(.098,.150,V); return np.stack([np.sin(th)*r*.92,lerp(1.496,1.405,V)+.02*np.abs(th)**1.5*(1-V*.6),-.016-np.cos(th)*r*1.02],-1)
    t,p=lamellar(3,s.plate,s.silk,s.trim,.55); P.append(panel(T,(.33,.095),14,lame_vs(3,1),blend('head','neck',lambda P,u,v:v*.8),p,t,lames(3,.004),'yodare',.003,False,.95,ref=A([[[0,1.45,-.016]]])))
    P.append(cord([[.083,1.553,-.045],[.075,1.50,-.055],[.03,1.474,-.098],[0,1.470,-.105],[-.03,1.474,-.098],[-.075,1.50,-.055],[-.083,1.553,-.045]],.0045,GOLD,rigid('head'),n_v=18,name='chincord'))
    return P
def helmet(s,rib=32):
    cx,cy,cz=0,1.612,-.012; RX,RY,RZ=.110,.150,.134; P=[]
    def S(U,V): a=2*pi*(U-.5); b=lerp(.05,1.03,V)*pi/2; k=np.sin(b); return np.stack([RX*k*np.sin(a),cy+RY*np.cos(b)*(1+0*a),cz-RZ*k*np.cos(a)],-1)
    def tex(c): f=(c.U*rib+.5)%1; r=.0024*np.exp(-((f-.5)/.09)**2)*sm(.06,.14,c.V); rv=np.exp(-(((f-.5)-.28)**2*(.68*np.sin(c.V*pi/2)/rib)**2+((c.V*7%1-.5)*.2/7)**2)/.0022**2); return r+.0012*rv*(c.V>.2)+.0005*c.fbm(.02,3)
    P.append(Part('bowl',S,np.linspace(0,1,41),np.linspace(0,1,13),rigid('head'),lambda c:lacquer(c,s.helm,.24,.75),lambda c:.004*sm(.93,.96,c.V),tex,(.62,.22),'auto',True,False,1.2,.003))
    # crown ornament
    P.append(tube([[0,cy+RY-.004,cz],[0,cy+RY+.004,cz],[0,cy+RY+.010,cz]],[.026,.017,.009],12,3,gold,None,None,rigid('head'),'tehen',caps=True))
    def Vz(U,V): th=(U-.5)*2.5; r0=np.stack([RX*1.03*np.sin(th),cy+.004+0*th,cz-RZ*1.03*np.cos(th)],-1); o=np.stack([np.sin(th)*.7,-.42-.25*np.abs(np.sin(th))**2,-np.cos(th)],-1); return r0+o*(V*.046*(1-.35*np.abs(U-.5)*2))[...,None]
    P.append(panel(Vz,(.27,.046),16,np.linspace(0,1,5),rigid('head'),lambda c:over(lacquer(c,s.helm,.22,.8),(np.broadcast_to(GOLD,c.shape+(3,))*1.,.5+0*c.U,.6+0*c.U),sm(.90,.94,c.V)),None,lambda c:.003*np.sin(c.V*pi),'visor',.004,False,1.1,ref=A([[[0,1.5,-.02]]])))
    n=s.shikoro; lo=s.shlow
    def Sh(U,V): th=pi+(U-.5)*2*2.02; r=lerp(.120,s.shr,V**.85); return np.stack([np.sin(th)*r*.95,lerp(1.622,lo,V)+.03*np.maximum(0,np.cos(th))*1.2,cz+.004-np.cos(th)*r*lerp(1.12,.98,V)],-1)
    t,p=lamellar(n,s.helm,s.silk,s.trim,s.cover,rowcol={n-1:s.last} if s.last is not None else None); P.append(panel(Sh,(.60,.20),32,lame_vs(n,1),rigid('head'),p,t,lames(n,.005),'shikoro',.004,False,1.05,ref=A([[[0,1.62,cz]]])))
    # turned back wings at its front ends
    def Fk(U,V): x=.118+.034*U-.012*U*U; z=-.056+.058*U**1.3; return np.stack([x+.004*V,lerp(1.640,1.575,V)-.014*U,z],-1)
    P.append(panel(Fk,(.062,.066),6,np.linspace(0,1,6),rigid('head'),lambda c:over(over(lacquer(c,s.silk*.9,.35,.3),(np.broadcast_to(GOLD,c.shape+(3,))*1.,.45+0*c.U,.7+0*c.U),1.*(np.minimum(np.minimum(c.U,1-c.U),np.minimum(c.V,1-c.V))<.09)),gold(c),sm(.17,.15,np.hypot(c.U-.5,c.V-.5))),lambda c:.0016*(np.minimum(np.minimum(c.U,1-c.U),np.minimum(c.V,1-c.V))<.09)+.0025*sm(.17,.13,np.hypot(c.U-.5,c.V-.5)),None,'wing',.004,True,.9,ref=A([[[.10,1.6,.05]]])))
    return P
def crest(s,w=.085,h=.085):
    """a plain slim crescent"""
    c0=A([0,1.640,-.165])
    def S(U,V): t=(U-.5)*2; a=t*2.05; r=w; wd=.0125*(1-np.abs(t)**2.2)+.0012; q=np.stack([np.sin(a)*r,-np.cos(a)*r*1.0+w*.62,0*a],-1); o=np.stack([np.sin(a),-np.cos(a),0*a],-1); z=.010*np.abs(t)**2; return c0+q+o*((V-.5)*2*wd)[...,None]+np.stack([0*a,0*a,z-.002],-1)
    return [panel(S,(.34,.024),26,[0,.35,.65,1],rigid('head'),gold,None,lambda c:.0018*np.cos((c.V-.5)*pi),'crest',.003,False,.9,ref=A([[[0,1.68,.0]]])),tube([[0,1.612,-.150],[0,1.632,-.163]],[.008,.006],8,2,gold,None,None,rigid('head'),'crestfoot',caps=True)]
def shell(o,th,el,out,cap=.185):
    """body surface seen from an inner point, by direction; the arms are cut at cap"""
    R=np.zeros(th.shape)
    for i in np.ndindex(th.shape): d=(math.sin(th[i])*math.cos(el[i]),math.sin(el[i]),-math.cos(th[i])*math.cos(el[i])); r=ray(o,d,.5) or .1; R[i]=min(r,cap/max(abs(d[0]),1e-3))
    return R+out
def undershirt(s,col):
    """robe under the armour: chest, back and shoulders up to the neck, crossed collar in front"""
    g=np.meshgrid(np.linspace(-pi,pi,61),np.linspace(1.12,-.45,34)); R=ndi.gaussian_filter(shell((0,1.33,-.01),g[0],g[1],.010),(1,1.3),mode=('nearest','wrap'))
    def S(U,V): th=2*pi*(U-.5); el=lerp(1.12,-.45,V); r=ndi.map_coordinates(R,[V*33,U*60],order=1,mode='nearest'); return np.stack([np.sin(th)*np.cos(el)*r,1.33+np.sin(el)*r,-.01-np.cos(th)*np.cos(el)*r],-1)
    def geo(c): th=2*pi*(c.U-.5); return .006*sm(.12,.0,np.abs(th-.75+c.V*1.5))*sm(.75,.6,c.V)+.006*sm(.12,.0,np.abs(-th-.75+c.V*1.5))*sm(.45,.35,c.V)+.003*c.fbm(.05,2,3)
    return [Part('robe',S,np.linspace(0,1,33),np.linspace(0,1,14),lambda P,u,v:(lambda t:{'neck':1-t,'chest':t})(sm(1.47,1.43,P[:,1])),lambda c:cloth(c,col,.2),geo,weave,(.95,.36),'auto',True,False,.6)]
def neckcloth(s,col): return undershirt(s,col)+[tube([[0,1.395,-.004],[0,1.45,-.006],[0,1.505,-.012]],[[.092,.098],[.075,.076],[.066,.064]],18,6,lambda c:cloth(c,col,.2),weave,lambda c:.004*np.abs(np.sin(c.V*9+1.5*np.sin(c.U*2*pi)+c.fbm(.06,2))),lambda P,u,v:(lambda t:{'chest':1-t,'neck':t})(sm(1.41,1.47,P[:,1])),'neck',density=.7)]
def agemaki(col,z=None,out=.022):
    """the big cord bow between the shoulders, seen from behind all the time"""
    W=rigid('chest'); P=[]; z=float(around(A(pi),A(1.30),out+.03)[2])+.004; c=A([0,1.300,z]); k=.0062
    for sg in (1,-1): P.append(cord([c+[0,0,0],c+[sg*.028,.024,.010],c+[sg*.068,.030,.004],c+[sg*.078,.002,.002],c+[sg*.046,-.014,.008],c+[0,.002,.012]],k,col,W,n_v=20,name='bow'))
    P.append(cord([c+[-.016,.008,.008],c+[0,.018,.016],c+[.016,.006,.012],c+[.004,-.014,.016],c+[-.014,-.004,.014],c+[-.002,.012,.020]],k,col,W,n_v=14,name='bowknot')); P.append(cord([[0,1.392,z-.022],[0,1.35,z-.002],c],k,col,W,n_v=8,name='bowtop'))
    for sg in (1,-1):
        P.append(cord([c+[sg*.006,-.008,.012],c+[sg*.018,-.05,.013],c+[sg*.022,-.10,.012]],k,col,W,n_v=9,name='bowend'))
        P.append(tube([c+[sg*.022,-.095,.012],c+[sg*.023,-.11,.012],c+[sg*.026,-.16,.013]],[.007,.012,.014],8,4,lambda c_:(lambda q:(np.broadcast_to(col,c_.shape+(3,))*(.7+.5*q)[...,None],.8+0*q,0*q))(L.noise(c_.shape,(max(.05/c_.px,2),max(.0016/c_.px,1.3)),4)),lambda c_:.0012*L.noise(c_.shape,(max(.05/c_.px,2),max(.0016/c_.px,1.3)),4),None,W,'tassel',density=.8))
    return P

def samurai(s):
    P,ex=[],[]; P+=cuirass(s); a,e=skirts(s); P+=a; ex+=e
    if s.ssize: a,e=shoulders(s); P+=a; ex+=e
    P+=arms(s)+legs(s,'hero'); a,e=belt(s,s.sash,s.rope); P+=a; ex+=e
    P+=neckcloth(s,s.cloth2)
    return P,ex
SAYA=[[-.186,1.000,-.185],[-.205,.955,-.045],[-.235,.880,.175],[-.262,.795,.385],[-.275,.745,.505]]
def hero():
    s=NS(rows=5,krows=5,srows=6,out=.022,klow=.735,plate=rgb(.0085,.020,.022),helm=rgb(.010,.016,.018),silk=rgb(.015,.047,.052),trim=GOLD,last=rgb(.015,.047,.052),cover=.60,sparse=0,ssize=(.235,.285),cloth2=rgb(.018,.021,.030),glove=rgb(.055,.034,.022),hakama=rgb(.052,.047,.043),tabi=rgb(.03,.03,.034),sash=rgb(.10,.030,.022),rope=rgb(.40,.29,.145),maskc=(.075,.07,.066),maskrust=.42,shikoro=4,shlow=1.448,shr=.188)
    s.doskin=lambda n:lamellar(n,s.plate,s.silk,None,.55)
    P,ex=samurai(s); P+=helmet(s)+crest(s)+mask(s)+face(rgb(.30,.165,.10),1.585,1.622)+agemaki(GOLD*1.05)
    P+=saya(rgb(.010,.009,.010),SAYA); ex+=[dict(name='saya',parent='hips',at=[-.20,.97,-.09],tip=[-.06,-.17,.5],stiff=130,damp=14)]
    # short sword's hilt in the sash
    W=[blade(.735)]+hilt(); return P,ex,W,2048

# ---- cloth figures
def torn(S,amount,seed,cells=26):
    """ragged lower edge: the cloth simply ends earlier here and there"""
    r=rs(seed); a=r.uniform(0,1,cells)**2.2*amount; a[-1]=a[0]; f=lambda U:np.interp(U*(cells-1),np.arange(cells),a); return lambda U,V:S(U,V*(1-f(U)))
def kimono(s,col,out=.018,low=.965):
    """robe over the whole trunk, collar crossed left over right"""
    g=np.meshgrid(np.linspace(-pi,pi,61),np.linspace(1.12,-.45,34)); R=ndi.gaussian_filter(shell((0,1.33,-.01),g[0],g[1],out*.8),(1.2,1.6),mode=('nearest','wrap'))
    def S(U,V):
        th=2*pi*(U-.5); el=np.clip(lerp(1.12,-.45,V/.55),-.45,1.12); r=ndi.map_coordinates(R,[(1.12-el)/1.57*33,U*60],order=1,mode='nearest'); a=np.stack([np.sin(th)*np.cos(el)*r,1.33+np.sin(el)*r,-.01-np.cos(th)*np.cos(el)*r],-1); y=lerp(1.33,low,np.clip((V-.36)/.64,0,1)); b=around(th,y,out+.012*np.sin(pi*np.clip((y-low)/.3,0,1))); return lerp(a,b,sm(.40,.56,V)[...,None])
    def geo(c):
        th=2*pi*(c.U-.5); d=np.abs(th-.70+c.V*1.35); e=np.abs(-th-.70+c.V*1.35); n=c.fbm(.14,2,2); f=1-np.abs(np.sin(th*7+n*4+c.V*5)); return .008*sm(.17,.12,d)*sm(.85,.7,c.V)+.007*sm(.17,.12,e)*sm(.42,.36,c.V)+.010*f**2*sm(.35,.95,c.V)+.005*n
    return [Part('kimono',S,np.linspace(0,1,45),np.linspace(0,1,24),lambda P,u,v:(lambda t,w:{'neck':1-t,**{k:x*t for k,x in w.items()}})(sm(1.47,1.43,P[:,1]),trunkW(P)),lambda c:cloth(c,col,.25),geo,weave,(1.1,.62),'auto',True,False,.75)]
def widesleeve(col,seed=4,long=.17,tear=.08):
    u=nrm(J['farmR']-J['uarmR']); pts=A([[.112,1.368,-.012],armP[0]+u*.05,armP[1]+u*.02,J['farmR'],lerp(J['farmR'],J['handR'],.45),lerp(J['farmR'],J['handR'],.78)]); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; C=CubicSpline(d/d[-1],pts,axis=0)
    def S(U,V):
        a=2*pi*U; q=C(V); t=nrm(C(V,1)); dn=A([0,-1.,0]); dn=nrm(dn-t*(t@dn)[...,None]); sd=np.cross(t,dn); k=np.cos(a); r=lerp(.080,.088,V)*lerp(.58,1,sm(0,.16,V)); q0=q+dn*(k*(r+np.maximum(k,0)**1.3*(long*sm(.30,1,V))))[...,None]+sd*(np.sin(a)*(r*lerp(1,.62,sm(.3,1,V))))[...,None]; return q0
    def geo(c): n=c.fbm(.10,2,2); return .007*(1-np.abs(np.sin(c.V*17+n*3+np.sin(2*pi*c.U)*1.2)))**2+.006*(1-np.abs(np.sin(c.U*2*pi*3+n*3)))**2*sm(.3,1,c.V)+.005*n
    def W(P,u,v): w=armW(P); w={k:x for k,x in w.items()}; w['farmR']=w['farmR']+w.pop('handR'); h=sm(.35,.95,v)*np.clip((np.cos(2*pi*u)+.35)/1.35,0,1); return {**{k:x*(1-h) for k,x in w.items()},'slvR':h}
    return [Part('sleeve',torn(S,tear,seed,30),np.linspace(0,1,33),np.linspace(0,1,18),W,lambda c:cloth(c,col,.28),geo,weave,(.62,.50),'auto',True,True,.75)],[dict(name='slv'+k,parent='farm'+k,at=[g*.375,1.15,-.08],tip=[g*.02,-.20,-.01],stiff=22,damp=4,air=.5) for k,g in (('R',1),('L',-1))]
def wraps(col,limb,n=16):
    """bandage wound round forearm or shin"""
    def geo(c): p=(c.V*n+c.U)%1; c.p=p; return .0024*p+.0012*c.fbm(.03,3)
    def paint(c): b=cloth(c,col,.3); k=np.floor(c.V*n+c.U); return b[0]*(1+.22*np.sin(k*2.4))[...,None]*lerp(.45,1,sm(0,.12,c.p))[...,None],b[1],b[2]
    if limb=='arm': return [tube([armP[2],armP[3],J['handR']+HF*.01],[.050,.045,.036],14,18,paint,weave,geo,armW,'wrap',front=-BACK,mirror=True,density=.8)]
    k,f=J['shinR'],J['footR']; d=nrm(f-k); return [tube([k+d*.02,k+d*.14,k+d*.28,f+[0,.04,0]],[.068,.066,.052,.043],14,18,paint,weave,geo,legW,'wrap',mirror=True,density=.7)]
def headshell(th,y,out):
    R=headrays(th,y,0); return ndi.gaussian_filter(np.maximum(R,ndi.gaussian_filter(R,2.5)),1.2)+out
def scarf(col,top=1.588,thick=.010):
    """cloth over mouth and nose, wound round the neck"""
    g=np.meshgrid(np.linspace(-pi,pi,61),np.linspace(1.62,1.43,40)); R=headshell(g[0],g[1],0); R=np.minimum(R,.13)
    def S(U,V): th=2*pi*(U-.5); y=lerp(top-.012*(1-np.cos(th))-.0*V,1.432,V); r=ndi.map_coordinates(R,[(1.62-y)/.19*39,U*60],order=1,mode='nearest')+thick+.020*sm(1.52,1.45,y); return np.stack([np.sin(th)*r,y,-.02-np.cos(th)*r+.012*sm(1.5,1.44,y)],-1)
    geo=lambda c:(lambda n:.006*(1-np.abs(np.sin(c.V*13+n*3+np.sin(2*pi*c.U)*1.3)))**1.6+.003*n)(c.fbm(.08,2,3))
    return [Part('scarf',S,np.linspace(0,1,33),np.linspace(0,1,15),lambda P,u,v:(lambda t:{'neck':1-t,'head':t})(sm(1.47,1.53,P[:,1])),lambda c:cloth(c,col,.25),geo,weave,(.62,.19),'auto',True,False,1.)]
def hood(col,brow=1.624,down=1.47,out=.008):
    g=np.meshgrid(np.linspace(-pi,pi,49),np.linspace(pi/2,-1.2,40)); o=A([0,1.60,-.005]); R=np.zeros(g[0].shape)
    for i in np.ndindex(R.shape): d=A([math.sin(g[0][i])*math.cos(g[1][i]),math.sin(g[1][i]),-math.cos(g[0][i])*math.cos(g[1][i])]); q=ray(o+d*.2,-d,.2); R[i]=.2-q if q else .07
    R=ndi.gaussian_filter(R,(1.2,1.5),mode=('nearest','wrap'))
    def S(U,V): th=2*pi*(U-.5); a=np.abs(th); lo=np.interp(a,[0,.6,1.0,1.5,2.3,pi],[(brow-1.60)/.12,(brow-1.602)/.11,.02,-.75,-1.05,-1.1]); el=lerp(pi/2-.04,lo,V); r=ndi.map_coordinates(R,[(pi/2-el)/(pi/2+1.2)*39,U*48],order=1,mode='nearest')+out; return np.stack([o[0]+np.sin(th)*np.cos(el)*r,o[1]+np.sin(el)*r,o[2]-np.cos(th)*np.cos(el)*r],-1)
    geo=lambda c:(lambda n:.0045*(1-np.abs(np.sin(c.V*8+n*3.5+np.sin(4*pi*c.U)))**.8)**1.5*sm(.15,.6,c.V)+.003*n+.004*sm(.93,.97,c.V))(c.fbm(.07,2,3))
    return [Part('hood',S,np.linspace(0,1,33),np.linspace(0,1,15),rigid('head'),lambda c:cloth(c,col,.25),geo,weave,(.55,.27),'auto',True,False,.9)]
def cone(r,rim,top,paint,tex,bend=1.15,tilt=.10,ribs=0,name='hat',lip=0.):
    c0=A([0,0,-.012])
    def S(U,V): a=2*pi*(U-.5); k=r*np.clip(V,0,1); y=lerp(top,rim,V**bend)-lip*sm(.93,1,V); z=-np.cos(a)*k; return np.stack([np.sin(a)*k,y+z*tilt*.9,c0[2]+z],-1)
    P=[Part(name,S,np.linspace(0,1,37),np.r_[.012,.05,np.linspace(.12,.9,8),.94,.97,1],rigid('head'),paint,None,tex,(2*pi*r*.62,r*1.08),'auto',True,False,.95,.004)]
    P.append(cord([[.074,1.60,-.02],[.078,1.55,-.045],[.045,1.487,-.085],[0,1.472,-.098],[-.045,1.487,-.085],[-.078,1.55,-.045],[-.074,1.60,-.02]],.004,rgb(.10,.07,.05),rigid('head'),n_v=16,name='hatcord',density=.8)); return P
def strawhat():
    def tex(c): a=c.U*150; ring=c.V*46; b=(np.floor(ring)%2)*.5; h=np.abs(np.sin((a+b)*pi)); c.k=h; return .0014*h+.0016*sm(.80,1.,(c.V*9)%1)*sm(0,.05,c.V)
    def paint(c): b=straw(c,rgb(.33,.245,.13)); st=sm(.85,.98,(c.V*9)%1); return b[0]*(.55+.45*c.k)[...,None]*lerp(1,.45,st)[...,None],b[1],b[2]
    return cone(.265,1.612,1.800,paint,tex,1.05,.12)
def ironhat(col):
    seg=12
    def tex(c): f=(c.U*seg+.5)%1; rv=np.exp(-(((f-.5)*2*pi*.2*c.V/seg)**2+((c.V*5%1-.5)*.23/5)**2)/.0028**2); return .0018*np.exp(-((f-.02)/.035)**2)*(c.V>.1)+.0012*rv*(c.V>.25)+.0012*sm(.955,.97,c.V)+.0010*c.fbm(.05,3,2)
    return cone(.215,1.618,1.782,lambda c:lacquer(c,col,.27,1.05),tex,1.35,.07,name='jingasa',lip=.006)
def pouch(at,size,col,b='hips'):
    c0=A(at,float); a=A(size)
    def S(U,V): t,q=2*pi*U,pi*lerp(.03,.97,V); f=lambda x:np.sign(x)*np.abs(x)**.45; return c0+np.stack([f(np.sin(q))*f(np.sin(t))*a[0],f(np.cos(q))*a[1],-f(np.sin(q))*f(np.cos(t))*a[2]],-1)
    return [Part('pouch',S,np.linspace(0,1,15),np.linspace(0,1,9),rigid(b),lambda c:over(cloth(c,col,.3,.7),cloth(c,A(col)*.6,.3,.7),1.*(np.abs(c.V-.42)<.02)),lambda c:.003*c.fbm(.03,2)-.003*(np.abs(c.V-.42)<.02),lambda c:.0005*c.fbm(.004,3,3),(.25,.12),'auto',True,False,.7)]
def ronin():
    col=rgb(.105,.088,.070); dark=rgb(.045,.040,.036); s=NS(out=.022,cloth2=dark); P=kimono(s,col); a,e=widesleeve(col); P+=a; ex=e; P+=wraps(rgb(.17,.145,.11),'arm')
    P+=[body_hand(lambda c:(lambda n:(rgb(.29,.165,.10)*(1+.25*n)[...,None],.55+.1*n,0*n))(c.fbm(.012,1)))]
    S0=trousers('longhakama',lambda c:cloth(c,rgb(.060,.056,.054),.25),full=1.25,end=.075,nv=40,density=.75,extra=.10,loose=True); S0.S=torn(S0.S,.09,8,34); P.append(S0)
    ex+=[dict(name='hem'+k,parent='shin'+k,at=[g*.164,.440,-.033],tip=[g*.04,-.34,.02],stiff=45,damp=6,air=.35,limit=.93) for k,g in (('R',1),('L',-1))]
    P+=foot(rgb(.13,.115,.09),rgb(.30,.22,.115),rgb(.26,.185,.095)); a,e=belt(s,rgb(.030,.026,.028),None); P+=a
    P+=scarf(rgb(.060,.030,.026))+hood(rgb(.028,.026,.028))+face(rgb(.29,.165,.105),1.575,1.622)+strawhat()
    P+=saya(rgb(.030,.014,.010),SAYA,cordc=rgb(.09,.08,.07)); ex+=[dict(name='saya',parent='hips',at=[-.20,.97,-.09],tip=[-.06,-.17,.5],stiff=130,damp=14)]
    return P,ex,[blade(.735)]+hilt(wrapc=rgb(.045,.033,.025)),1024
def plain(plate,laces):
    """riveted plates, a few cross stitches"""
    def tex(c): f=(c.V*5)%1; k=(c.x/.055)%1; x=np.minimum(np.abs((k-.5)*.055-(f-.86)*.066),np.abs((k-.5)*.055+(f-.86)*.066)); c.s=sm(.0032,.0022,x)*(np.abs(f-.86)<.14)*(np.abs(k-.5)<.17); rv=np.exp(-(((k)-.0)**2*.055**2+((f-.5)*.066)**2)/.0025**2); return .0014*c.s+.0012*rv+.0009*c.fbm(.05,3,2)
    return tex,lambda c:over(lacquer(c,plate,.27,.9),(np.broadcast_to(laces,c.shape+(3,))*1.,.75+0*c.U,0*c.U),c.s)
def spearman():
    pl=rgb(.030,.013,.009); s=NS(rows=5,krows=4,out=.018,klow=.775,plate=pl,helm=pl,silk=rgb(.040,.036,.030),trim=None,last=None,cover=.66,sparse=.05,ssize=None,cloth2=rgb(.030,.040,.062),glove=rgb(.07,.045,.028),hakama=rgb(.062,.052,.040),tabi=rgb(.05,.048,.046),sash=rgb(.075,.065,.05),rope=None); s.doskin=lambda n:plain(pl,rgb(.10,.085,.06))
    P,ex=samurai(s); P+=ironhat(pl)+scarf(rgb(.030,.040,.062))+hood(rgb(.075,.066,.055))+face(rgb(.28,.155,.095),1.575,1.622)
    def Sb(U,V): # spear head: diamond section
        a=2*pi*U; w=np.interp(V,[0,.06,.12,.3,.9,1],[.011,.012,.0185,.0165,.011,.0006]); t=np.interp(V,[0,.06,.3,1],[.010,.009,.0055,.0005]); d=np.abs(np.cos(a))+np.abs(np.sin(a)); return np.stack([np.sin(a)/d*t,1.425+V*.295,-np.cos(a)/d*w],-1)
    W=[Part('spearhead',Sb,np.linspace(0,1,9),[0,.03,.06,.1,.14,.2,.35,.6,.85,.95,1],None,lambda c:over(iron(c,(.55,.55,.55),.12,.24),iron(c,(.2,.2,.2),.4),sm(.07,.05,c.V)),None,None,(.06,.295),'auto',True,False,1.2,ao=0)]
    def shaft(c): n=L.noise(c.shape,(max(.25/c.px,2),max(.004/c.px,1.3)),5); w=(c.V>.60)&(c.V<.72); b=(rgb(.13,.065,.032)*(1+.3*n)[...,None],.42+.1*n+.15*sm(.2,.0,np.abs(c.V-.40)),0*n); return over(over(b,cloth(c,rgb(.05,.018,.014),.2,.8),1.*w),iron(c,(.18,.18,.17),.4),1.*((c.V<.02)|(c.V>.965)))
    W.append(tube([[0,-.74,0],[0,.35,0],[0,1.44,0]],[.0155,.0155,.0138],10,8,shaft,lambda c:.0010*np.abs(np.sin(c.y/.004*pi))*((c.V>.60)&(c.V<.72))+.0008*((c.V<.02)|(c.V>.965)),None,rigid('handR'),'shaft',density=.6,caps=True)); return P,ex,W,1024
def shadow():
    col=rgb(.020,.021,.027); c2=rgb(.032,.031,.036); s=NS(out=.012,cloth2=col); P=kimono(s,col,.010)+[sleeve(col,folds=1.1,r=(.068,.062,.055,.05,.046,.042))]+wraps(c2,'arm')
    P.append(body_hand(lambda c:(lambda n:(rgb(.026,.022,.020)*(1+.35*n)[...,None],.6+.15*n,0*n))(c.fbm(.012,1)),lambda c:.0005*c.fbm(.003,4,3)))
    P.append(trousers('slimhakama',lambda c:cloth(c,col,.25),full=.98,end=.38,endr=.064,density=.7)); P+=wraps(c2,'shin')+foot(col,rgb(.05,.04,.03),rgb(.04,.033,.026)); a,ex=belt(s,rgb(.045,.016,.014),None); P+=a
    P+=scarf(rgb(.024,.024,.030),1.592,.009)+hood(rgb(.020,.020,.026),1.620)+face(rgb(.27,.15,.095),1.572,1.622)+pouch([.125,.975,-.115],[.038,.034,.02],rgb(.06,.035,.02))+pouch([-.150,.970,.085],[.034,.040,.022],rgb(.055,.032,.02))
    # loose ends of the scarf behind
    z0=.085
    def T(U,V): return np.stack([(U-.5)*lerp(.05,.12,V)+.02+.02*np.sin(V*5),1.455-V*.62,z0+.018*np.sin(V*9)+V*.05+.012*np.cos((U-.5)*5)],-1)
    P.append(panel(torn(T,.12,5,9),(.10,.62),5,np.linspace(0,1,14),lambda P_,u,v:(lambda a,b:{'chest':1-a,'scarfa':a*(1-b),'scarfb':b})(sm(0,.12,v),sm(.42,.62,v)),lambda c:cloth(c,rgb(.060,.016,.014),.3),weave,lambda c:.010*np.sin((c.U-.5)*9+c.V*6),'scarfend',.0015,False,.8,ref=A([[[0,1.2,-.1]]])))
    ex+=[dict(name='scarfa',parent='chest',at=[.02,1.45,z0],tip=[0,-.30,.03],stiff=5,damp=1.6,air=1.6,weight=.35,hit='thigh',limit=-.4),dict(name='scarfb',parent='scarfa',at=[.02,1.15,z0+.03],tip=[0,-.30,.02],stiff=5,damp=1.4,air=1.8,weight=.35,limit=0)]
    # short straight sword on the back
    e0,e1=A([-.135,1.500,.150]),A([.165,1.085,.150]); d=nrm(e1-e0); Wc=rigid('chest'); P+=saya(rgb(.012,.012,.014),[e0,lerp(e0,e1,.5),e1],weight=Wc,cordc=rgb(.03,.03,.034)); P.append(tube([e0-d*.012,e0-d*.10,e0-d*.20],[[.015,.0115],[.0145,.011],[.0155,.012]],10,6,lambda c:cloth(c,rgb(.03,.03,.034),.2,.7),lambda c:.002*np.abs(np.sin((c.U*2+c.y/.03)*pi))*np.abs(np.sin((c.U*2-c.y/.03)*pi)),None,Wc,'backhilt',front=(0,0,1))); P.append(tube([e0-d*.004,e0-d*.003,e0+d*.003,e0+d*.004],[.008,.029,.029,.008],4,3,lambda c:iron(c,(.1,.1,.1),.3),None,None,Wc,'guard',front=(1,0,0),vs=[0,.15,.85,1]))
    def St(U,V): a=2*pi*U; r=.0085+.045*np.abs(np.cos(2*a))**5; k=np.where(V<.5,V*2,(1-V)*2); return np.stack([np.where(V<.5,1,-1)*.0016*(1-k**3),np.cos(a)*r*k+.03,np.sin(a)*r*k],-1)
    W=[Part('star',St,np.linspace(0,1,33),[.02,.2,.4,.5,.6,.8,.98],None,lambda c:iron(c,(.35,.35,.36),.3,.35),None,None,(.2,.1),'auto',True,False,.6,ao=0)]; W[0].ref=A([[[0,.03,0]]]); return P,ex,W,1024
def horn(sg):
    q=A([[.088,1.655,-.075],[.150,1.690,-.105],[.205,1.770,-.110],[.215,1.875,-.075],[.180,1.965,-.035]])*[sg,1,1]
    return tube(q,[.024,.0215,.017,.011,.002],10,18,lambda c:(lambda n:(lerp(rgb(.035,.028,.022),rgb(.26,.19,.115),sm(.35,.9,c.V+.15*n)[...,None])*(1+.3*np.sin(c.V*75+n*2))[...,None],.38+.12*n,0*n))(c.fbm(.03,2)),lambda c:.0012*np.sin(c.V*75+c.fbm(.03,2)*2)*sm(1,.5,c.V),None,rigid('head'),'horn',caps=False)
def cloak(col):
    ws=[0,.5,1]
    def S(U,V): th=pi+(U-.5)*lerp(2.9,2.5,V); r=lerp(.180,.41,V**.75); y=lerp(1.445-.05*0,.17,V)-.035*np.cos((U-.5)*pi*1.0)*0; x=np.sin(th)*r*lerp(1.28,1.15,V); z=-.012-np.cos(th)*r*lerp(.92,.88,V)+.03*sm(0,.15,V); return np.stack([x,y-.02*np.abs(U-.5)*2*sm(.2,0,V),z],-1)
    def geo(c): n=c.fbm(.35,2,2); f=np.sin(c.U*2*pi*6.5+n*2.2+c.V*1.2); return (.030*f*sm(.0,.8,c.V)+.012*np.sin(c.U*2*pi*13+n*5)*sm(.1,.9,c.V))*lerp(.35,1,c.V)+.010*n
    def W(P,u,v):
        k=np.clip(u*2,0,2); g=[np.clip(1-np.abs(k-i),0,1) for i in range(3)]; q=np.clip(v*3.05-.12,0,2.999); o={'chest':sm(.10,.0,v)}; left=1-o['chest']
        for r in range(3):
            h=np.clip(1-np.abs(q-r-.5)*1.0,0,1) if 0 else (sm(r-.25,r+.25,q)-sm(r+.75,r+1.25,q) if r<2 else sm(r-.25,r+.25,q)); h=h if r else 1-sm(.75,1.25,q)
            for i in range(3): o[f'cloak{i}{r}']=left*h*g[i]
        return o
    p=panel(torn(S,.22,12,44),(1.15,1.30),44,np.linspace(0,1,30),W,lambda c:(lambda b,n:(lerp(b[0],rgb(.012,.010,.010),sm(.75,1.,c.V+.12*n)[...,None]*.8),b[1],b[2]))(cloth(c,col,.3),c.fbm(.05,5)),weave,geo,'cloak',.002,False,.62,ref=A([[[0,1.,-.2]]]))
    ex=[]; U=A(ws); 
    for i,u in enumerate((.12,.5,.88)):
        for r in range(3): a=S(A(u),A([.04,.36,.68][r])); b=S(A(u),A([.36,.68,1.][r])); ex.append(dict(name=f'cloak{i}{r}',parent='chest' if r==0 else f'cloak{i}{r-1}',at=a.round(4).tolist(),tip=(b-a).round(4).tolist(),stiff=[14,9,6][r],damp=[3.2,2.6,2.2][r],air=.8,weight=.6,limit=.35,**({'hit':'thigh'} if r else {})))
    return [p],ex
def boss():
    pl=rgb(.010,.007,.007); red=rgb(.085,.010,.008); old=rgb(.30,.18,.055)
    s=NS(rows=5,krows=6,srows=7,out=.034,klow=.680,plate=pl,helm=pl,silk=red,trim=rgb(.028,.020,.018),last=rgb(.020,.017,.017),cover=.52,sparse=0,ssize=(.290,.350),cloth2=rgb(.022,.016,.017),glove=rgb(.030,.020,.016),hakama=rgb(.030,.023,.023),tabi=rgb(.02,.018,.018),sash=rgb(.05,.035,.02),rope=rgb(.24,.17,.09),maskc=rgb(.075,.008,.006),maskrust=.2,shikoro=5,shlow=1.415,shr=.225)
    s.doskin=lambda n:lamellar(n,pl,red,None,.42)
    P,ex=samurai(s); P+=helmet(s,24)+mask(s,'dragon')+[horn(1),horn(-1)]
    def E(U,V): a,b=2*pi*U,pi*V; return np.stack([.0319+.0135*np.sin(b)*np.sin(a),1.5985+.0075*np.cos(b)+.0035*np.sin(b)*np.sin(a),-.1195-.0100*np.sin(b)*np.cos(a)],-1)
    P+=face(rgb(.012,.009,.008),1.585,1.622)[:1]; P.append(Part('ember',E,np.linspace(0,1,9),np.linspace(.02,.98,6),rigid('head'),lambda c:flat(c,(.35,.10,.03),.5),None,None,(.05,.03),'auto',True,True,.6,ao=0))
    a,e=cloak(rgb(.040,.011,.010)); P+=a; ex+=e
    return P,ex,[blade(1.045,.034,.045,.055,nodachi=1.25)]+hilt(.36,(.0145,.0195),rgb(.055,.012,.010),.046,.05,disc=(.07,.05,.035)),2048
KINDS={'hero':hero,'ronin':ronin,'spearman':spearman,'shadow':shadow,'boss':boss}

if __name__=='__main__':
    want=[a for a in sys.argv[1:] if a in KINDS] or list(KINDS); quick=L.QUICK='--quick' in sys.argv; fn=f'{OUT}/characters.json'; M=json.load(open(fn)) if os.path.exists(fn) else {}
    import time
    for k in want:
        t=time.time(); print(k); L.THIN=1 if k in('hero','boss') else .78; P,ex,W,size=KINDS[k]()
        L.GLOW='ember' if k=='boss' else None; M[k]=L.build(k,P,size//2 if quick else size,ORDER,OUT,ex,weapon=W); M[k].update({'glow':[2.6,.75,.16]} if k=='boss' else {}); print('  ',round(time.time()-t),'s',[os.path.getsize(f'{OUT}/{k}{e}')//1024 for e in ('.bin','-colour.webp','-normal.webp','-orm.webp')],'kB')
    M['bones']=ORDER; json.dump(M,open(fn,'w'),separators=(',',':'))
