# python3 tools/land-preview.py folder : hill shade pictures of the maps
import sys,numpy as np
from PIL import Image
f=sys.argv[1]
for n,c in((2048,2),(1024,12),(1024,24)):
    h=np.fromfile(f'{f}/land-{c}.f32',np.float32).reshape(n,n)
    gz,gx=np.gradient(h,c); s=np.array([-.6,.35,-.72]); s/=np.linalg.norm(s)
    l=np.clip((-gx*s[0]+s[1]-gz*s[2])/np.sqrt(1+gx*gx+gz*gz),0,1)
    b=(h-h.min())/(h.max()-h.min()); rgb=np.stack([.25+.6*b,.35+.45*b,.3+.5*b],-1)*(.25+l[...,None]*1.0)
    rgb[h<-85]=[.2,.35,.6]
    Image.fromarray((np.clip(rgb,0,1)*255).astype('u1')).save(f'{f}/land-{c}.png')
    print(c,h.min(),h.max(),'slope p50/95',np.percentile(np.hypot(gx,gz),[50,95,99]))
