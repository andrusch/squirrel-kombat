import struct,zlib
def png(w,h,rgba):
    raw=b''.join(b'\x00'+bytes(rgba[y*w*4:(y+1)*w*4]) for y in range(h))
    def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+ch(b'IDAT',zlib.compress(raw,9))+ch(b'IEND',b'')
def ctab(b,p):
    seed,flags,size=struct.unpack('>IHH',b[p:p+8]); p+=8; t={}
    for i in range(size+1):
        v,r,g,bb=struct.unpack('>HHHH',b[p:p+8]); p+=8
        t[i if flags&0x8000 else v]=(r>>8,g>>8,bb>>8)
    return t,p
def unpackbits(src,n):
    out=bytearray(); i=0
    while len(out)<n and i<len(src):
        c=src[i]; i+=1
        if c<128: out+=src[i:i+c+1]; i+=c+1
        elif c>128: out+=bytes([src[i]])*(257-c); i+=1
    return out
def unpackbits16(src,n):
    out=bytearray(); i=0
    while len(out)<n and i<len(src):
        c=src[i]; i+=1
        if c<128: out+=src[i:i+2*(c+1)]; i+=2*(c+1)
        elif c>128: out+=src[i:i+2]*(257-c); i+=2
    return out
def pix_index(row,x,depth):
    if depth==8: return row[x]
    per=8//depth; byte=row[x//per]; sh=8-depth*(x%per+1)
    return (byte>>sh)&((1<<depth)-1)
def cicn(b):
    rb,t,l,bt,r=struct.unpack('>Hhhhh',b[4:14]); rb&=0x3fff
    depth=struct.unpack('>H',b[32:34])[0]
    mrb=struct.unpack('>H',b[54:56])[0]
    brb=struct.unpack('>H',b[68:70])[0]
    w=r-l; h=bt-t; p=82
    mask=b[p:p+mrb*h]; p+=mrb*h; p+=brb*h
    tab,p=ctab(b,p); data=b[p:p+rb*h]
    out=bytearray(w*h*4)
    for y in range(h):
        row=data[y*rb:(y+1)*rb]; mrow=mask[y*mrb:(y+1)*mrb]
        for x in range(w):
            c=tab.get(pix_index(row,x,depth),(0,0,0)); m=(mrow[x>>3]>>(7-(x&7)))&1
            o=(y*w+x)*4; out[o:o+4]=bytes((c[0],c[1],c[2],255 if m else 0))
    return w,h,out
def pict(b):
    t,l,bt,r=struct.unpack('>hhhh',b[2:10]); W=r-l; H=bt-t
    canvas=bytearray(W*H*4)
    p=10; ops=[]
    def rd16():
        nonlocal p; v=struct.unpack('>H',b[p:p+2])[0]; p+=2; return v
    while p<len(b):
        if p&1: p+=1
        op=rd16(); ops.append(hex(op))
        if op==0xff: break
        elif op==0: pass
        elif op==0x11: p+=2
        elif op==0xc00: p+=24
        elif op==0x1e: pass
        elif op==1: n=rd16(); p+=n-2
        elif op==0xa0: p+=2
        elif op==0xa1: p+=2; n=rd16(); p+=n
        elif op in (0x1a,0x1b,0x1d,0x1f): p+=6
        elif op in (7,): p+=4
        elif op in (8,3,0xd,5,0x15,0x16): p+=2
        elif op==4: p+=1
        elif op in (9,0xa,2): p+=8
        elif 0x30<=op<=0x34 or 0x40<=op<=0x44 or 0x50<=op<=0x54: p+=8
        elif 0x38<=op<=0x3c: pass
        elif op in (0x98,0x99,0x9a,0x9b):
            direct=op>=0x9a
            if direct: p+=4
            rbv=rd16(); ispm=rbv&0x8000; rb=rbv&0x3fff
            bt_,bl,bb_,br=struct.unpack('>hhhh',b[p:p+8]); p+=8
            depth=1; ptype=0; ncmp=1; tab={0:(255,255,255),1:(0,0,0)}
            if ispm:
                ver,ptype,psize=struct.unpack('>HHI',b[p:p+8]); p+=8+8
                _,depth,ncmp,csize=struct.unpack('>HHHH',b[p:p+8]); p+=8+12
                if not direct: tab,p=ctab(b,p)
            st,sl,sb,sr=struct.unpack('>hhhh',b[p:p+8]); p+=8
            dt,dl,db,dr=struct.unpack('>hhhh',b[p:p+8]); p+=8
            p+=2
            if op in (0x99,0x9b): n=rd16(); p+=n-2
            w=br-bl; h=bb_-bt_
            rows=[]
            for y in range(h):
                if rb<8: rows.append(b[p:p+rb]); p+=rb; continue
                if rb>250: n=rd16()
                else: n=b[p]; p+=1
                src=b[p:p+n]; p+=n
                if depth==16: rows.append(unpackbits16(src,rb))
                elif depth==32 and ptype==4: rows.append(unpackbits(src,w*ncmp))
                else: rows.append(unpackbits(src,rb))
            for y in range(h):
                yy=y+bt_-st+dt-t
                if not 0<=yy<H: continue
                row=rows[y]
                for x in range(w):
                    xx=x+bl-sl+dl-l
                    if not 0<=xx<W: continue
                    if depth==32:
                        if ptype==4:
                            off=0 if ncmp==3 else w
                            c=(row[off+x],row[off+w+x],row[off+2*w+x])
                        else: c=tuple(row[x*4+1:x*4+4]) if ptype!=2 else tuple(row[x*3:x*3+3])
                    elif depth==16:
                        v=(row[2*x]<<8)|row[2*x+1]; c=(((v>>10)&31)*255//31,((v>>5)&31)*255//31,(v&31)*255//31)
                    else: c=tab.get(pix_index(row,x,depth),(0,0,0))
                    o=(yy*W+xx)*4; canvas[o:o+4]=bytes((c[0],c[1],c[2],255))
        elif op==0x8200 or op==0x8201: n=struct.unpack('>I',b[p:p+4])[0]; p+=4+n; print('QT compressed!')
        else: raise Exception('unknown op %x at %d ops %s'%(op,p,ops[-5:]))
    return W,H,canvas
