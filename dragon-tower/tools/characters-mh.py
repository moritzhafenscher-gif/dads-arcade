import gzip,json,numpy as np
A='/tmp/ara/package/assets/'
def pack(f):
    b=gzip.open(A+f+'.pack').read(); n=int.from_bytes(b[4:8],'little'); h=json.loads(b[8:8+n]); o=8+n
    d={}
    for a in h['arrays']:
        t=a['type'].replace('Array','').lower(); t={'float32':'f4','uint32':'u4','uint8':'u1','int16':'i2','uint16':'u2','int32':'i4','int8':'i1'}[t]
        d[a['name']]=np.frombuffer(b,t,a['length'],o+a['offset'])
    return h['meta'],d
if __name__=='__main__':
    for f in ['base','targets']:
        m,d=pack(f); print(f,{k:(v if not hasattr(v,'__len__') else (type(v).__name__,len(v))) for k,v in m.items()}); print({k:(v.dtype,v.shape) for k,v in d.items()})
        if f=='base':
            print(sorted(k for k in m['joints'])[:400]); print({k:str(v)[:300] for k,v in m.items() if k!='joints'})
        else: print([k for k in m['targets'] if 'macro' in k and ('male' in k)][:200]); print({k:str(v)[:200] for k,v in m.items()})
