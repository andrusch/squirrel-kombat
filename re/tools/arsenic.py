import sys
NB=26; ONE=1<<(NB-1); HALF=1<<(NB-2)
class Bits:
    def __init__(s,data): s.d=data; s.p=0
    def bit(s):
        p=s.p; s.p+=1; i=p>>3
        if i>=len(s.d): return 0
        return (s.d[i]>>(7-(p&7)))&1
class Model:
    def __init__(s,first,last,inc,limit):
        s.first=first; s.n=last-first+1; s.inc=inc; s.limit=limit; s.reset()
    def reset(s):
        s.f=[s.inc]*s.n; s.tot=s.inc*s.n
class Dec:
    def __init__(s,data):
        s.b=Bits(data); s.range=ONE; c=0
        for _ in range(NB): c=(c<<1)|s.b.bit()
        s.code=c
    def sym(s,m):
        rf=s.range//m.tot; fr=s.code//rf
        f=m.f; cum=0; n=0; last=m.n-1
        while n<last:
            if cum+f[n]>fr: break
            cum+=f[n]; n+=1
        sf=f[n]; low=rf*cum; s.code-=low
        if cum+sf==m.tot: s.range-=low
        else: s.range=sf*rf
        b=s.b
        while s.range<=HALF:
            s.range<<=1; s.code=(s.code<<1)|b.bit()
        f[n]+=m.inc; m.tot+=m.inc
        if m.tot>m.limit:
            t=0
            for i in range(m.n):
                f[i]=(f[i]+1)>>1; t+=f[i]
            m.tot=t
        return n+m.first
    def bits(s,m,k):
        r=0
        for i in range(k):
            if s.sym(m): r|=1<<i
        return r
def decompress(data, outlen):
    d=Dec(data)
    init=Model(0,1,1,256); sel=Model(0,10,8,1024)
    mtfm=[Model(2,3,8,1024),Model(4,7,4,1024),Model(8,15,4,1024),Model(16,31,4,1024),Model(32,63,2,1024),Model(64,127,2,1024),Model(128,255,1,1024)]
    a=d.bits(init,8); b=d.bits(init,8)
    if (a,b)!=(0x41,0x73): raise Exception('bad magic %x %x'%(a,b))
    bb=d.bits(init,4)+9; bs=1<<bb
    eob=d.sym(init)
    out=bytearray()
    while not eob:
        sel.reset()
        for m in mtfm: m.reset()
        mtf=list(range(256))
        rnd=d.sym(init)
        tidx=d.bits(init,bb)
        block=bytearray()
        while True:
            s=d.sym(sel)
            if s<2:
                zs=1; zc=0
                while s<2:
                    zc+= zs if s==0 else 2*zs
                    zs*=2; s=d.sym(sel)
                block.extend(bytes([mtf[0]])*zc)
            if s==10: break
            sym=1 if s==2 else d.sym(mtfm[s-3])
            v=mtf.pop(sym); mtf.insert(0,v); block.append(v)
        eob=d.sym(init)
        if eob: d.bits(init,32)
        if rnd: raise Exception('randomized block unsupported')
        n=len(block)
        cnt=[0]*256
        for c in block: cnt[c]+=1
        cum=[0]*256; t=0
        for i in range(256): cum[i]=t; t+=cnt[i]
        tr=[0]*n
        for i,c in enumerate(block): tr[cum[c]]=i; cum[c]+=1
        # output with RLE
        idx=tidx; last=-1; cons=0; i=0
        while i<n:
            idx=tr[idx]; c=block[idx]; i+=1
            if cons==4:
                out.extend(bytes([last])*c); cons=0; continue
            if c==last: cons+=1
            else: cons=1; last=c
            out.append(c)
    return bytes(out)
