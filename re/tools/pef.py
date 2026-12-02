import struct,sys
d=open(sys.argv[1],'rb').read()
assert d[:8]==b'Joy!peff',d[:8]
nsec=struct.unpack('>H',d[32:34])[0]
secs=[]
for i in range(nsec):
    h=d[40+i*28:68+i*28]
    no,da,tl,ul,cl,co,kind,share,al,_=struct.unpack('>iIIIIIBBBB',h)
    secs.append((kind,da,tl,ul,cl,co)); print('sec',i,'kind',kind,'total',tl,'unpacked',ul,'container',cl,'off',co)
def arg(b,p):
    v=0
    while True:
        c=b[p];p+=1;v=(v<<7)|(c&0x7f)
        if not c&0x80: return v,p
def pidata(b):
    o=bytearray();p=0
    while p<len(b):
        c=b[p];p+=1;op=c>>5;cnt=c&31
        if cnt==0: cnt,p=arg(b,p)
        if op==0: o+=bytes(cnt)
        elif op==1: o+=b[p:p+cnt];p+=cnt
        elif op==2:
            r,p=arg(b,p); blk=b[p:p+cnt];p+=cnt; o+=blk*(r+1)
        elif op==3:
            cs,p=arg(b,p); r,p=arg(b,p); com=b[p:p+cnt];p+=cnt
            for i in range(r): o+=com; o+=b[p:p+cs]; p+=cs
            o+=com
        elif op==4:
            cs,p=arg(b,p); r,p=arg(b,p)
            for i in range(r): o+=bytes(cnt); o+=b[p:p+cs]; p+=cs
            o+=bytes(cnt)
        else: raise Exception(op)
    return bytes(o)
out=sys.argv[2]
for i,(kind,da,tl,ul,cl,co) in enumerate(secs):
    raw=d[co:co+cl]
    if kind==2: raw=pidata(raw)
    open(f'{out}/sec{i}_k{kind}.bin','wb').write(raw); print(i,len(raw))
