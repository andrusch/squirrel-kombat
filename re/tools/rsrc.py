import struct,sys
def parse(path):
    d=open(path,'rb').read()
    do,mo,dl,ml=struct.unpack('>IIII',d[:16])
    m=d[mo:mo+ml]
    tlo,nlo=struct.unpack('>HH',m[24:28])
    nt=struct.unpack('>H',m[tlo:tlo+2])[0]+1
    res={}
    for i in range(nt):
        t=m[tlo+2+i*8:tlo+10+i*8]
        ty=t[:4].decode('mac_roman'); n,ro=struct.unpack('>HH',t[4:8]); n+=1
        for j in range(n):
            e=m[tlo+ro+j*12:tlo+ro+j*12+12]
            rid,no,attr=struct.unpack('>hHB',e[:5]); off=int.from_bytes(e[5:8],'big')
            name=None
            if no!=0xffff:
                l=m[nlo+no]; name=m[nlo+no+1:nlo+no+1+l].decode('mac_roman')
            ln=struct.unpack('>I',d[do+off:do+off+4])[0]
            res.setdefault(ty,{})[rid]=(name,d[do+off+4:do+off+4+ln])
    return res
if __name__=='__main__':
    r=parse(sys.argv[1])
    for ty,v in r.items():
        print(repr(ty),len(v),sum(len(x[1]) for x in v.values()), [(k,n) for k,(n,_) in list(v.items())[:12]])
