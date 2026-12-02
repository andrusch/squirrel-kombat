import struct, sys
d=open(sys.argv[1],'rb').read()
def u8(o):return d[o]
def u16(o):return struct.unpack('>H',d[o:o+2])[0]
def u32(o):return struct.unpack('>I',d[o:o+4])[0]
entries=[]
def walk(off,n,path):
    for i in range(n):
        if off==0: break
        assert u32(off)==0xA5A5A5A5, hex(off)
        ver=u8(off+4); hs=u16(off+6); flags=u8(off+9)
        nxt=u32(off+0x16); nl=u16(off+0x1e)
        dl=u32(off+0x22); dcl=u32(off+0x26); dcrc=u16(off+0x2a)
        dm=u8(off+0x2e); pl=u8(off+0x2f)
        if flags&0x40: pl=0; dcrc=u16(off+0x2e)
        name=d[off+0x30+pl:off+0x30+pl+nl].decode('mac_roman').replace('\x00','').replace('\r','')
        p=off+hs
        if flags&0x40:
            if dl==0xffffffff: off=nxt; continue
            print('DIR',path+name, 'children',dcrc, 'first',hex(dl))
            walk(dl,dcrc,path+name+'/')
        else:
            f2=u16(p); ftype=d[p+4:p+8]; creator=d[p+8:p+12]
            p+=12+2+(22 if ver==1 else 18)
            rl=rcl=0;rm=None
            if f2&1:
                rl=u32(p);rcl=u32(p+4);rm=u8(p+12);rpl=u8(p+13);p+=14+rpl
            entries.append(dict(name=path+name,type=ftype,creator=creator,rsrc=(p,rl,rcl,rm),data=(p+rcl,dl,dcl,dm)))
            print('FILE',path+name,ftype,creator,'data',dl,dcl,'m',dm,'rsrc',rl,rcl,'m',rm)
        off=nxt
walk(u32(0x5e),u16(0x5c),'')
import os, arsenic
od=sys.argv[2]
for e in entries:
    for fork in ('data','rsrc'):
        p,l,cl,m=e[fork]
        if l==0: continue
        fn=os.path.join(od,e['name'].replace('/','__')+'.'+fork)
        if m==15:
            out=arsenic.decompress(d[p:p+cl],l)
        elif m==0: out=d[p:p+l]
        else: print('skip method',m); continue
        print(fn,len(out),'expected',l)
        open(fn,'wb').write(out)
