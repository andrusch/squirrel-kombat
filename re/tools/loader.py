import struct
def load(pefdir):
    L=open(pefdir+'/sec2_k4.bin','rb').read()
    D=open(pefdir+'/sec1_k2.bin','rb').read()
    (ms,mo,isec,io,ts,to,nlib,nsym,nrs,rio,lso,eho,ehp,nexp)=struct.unpack('>iIiIiIIIIIIIII',L[:56])
    p=56+24*nlib
    imports=[]
    for i in range(nsym):
        w=struct.unpack('>I',L[p+i*4:p+i*4+4])[0]; no=w&0xffffff
        e=L.index(b'\0',lso+no); imports.append(L[lso+no:e].decode())
    rp=p+4*nsym
    # reloc headers
    tags={}
    for r in range(nrs):
        sidx,_,cnt,first=struct.unpack('>HHII',L[rp+r*12:rp+r*12+12])
        ins=L[rio+first:rio+first+cnt*2]
        H=[struct.unpack('>H',ins[i:i+2])[0] for i in range(0,len(ins),2)]
        pos=0; imp=0; i=0; last=None
        def rel(kind,val=None):
            tags[pos//4]=(kind,val)
        while i<len(H):
            h=H[i]; i+=1
            if h>>14==0:
                skip=(h>>6)&0xff; cnt_=h&0x3f; pos+=skip*4
                for _ in range(cnt_): rel('D'); pos+=4
            elif h>>13==2:
                sub=(h>>9)&15; run=(h&0x1ff)+1
                for _ in range(run):
                    if sub==0: rel('C'); pos+=4
                    elif sub==1: rel('D'); pos+=4
                    elif sub==2: rel('C');pos+=4;rel('D');pos+=4;pos+=4
                    elif sub==3: rel('C');pos+=4;rel('D');pos+=4
                    elif sub==4: rel('D');pos+=4;pos+=4
                    elif sub==5: rel('I',imports[imp]); imp+=1; pos+=4
            elif h>>13==3:
                sub=(h>>9)&15; idx=h&0x1ff
                if sub==0: rel('I',imports[idx]); imp=idx+1; pos+=4
                elif sub==3: rel('S',idx); pos+=4
            elif h>>12==8: pos+=(h&0xfff)+1
            elif h>>12==9: raise Exception('repeat')
            elif h>>10==0x28: pos=((h&0x3ff)<<16)|H[i]; i+=1
            elif h>>10==0x29: idx=((h&0x3ff)<<16)|H[i]; i+=1; rel('I',imports[idx]); imp=idx+1; pos+=4
            else: raise Exception(hex(h))
    tvec=struct.unpack('>II',D[mo:mo+8])
    return D,imports,tags,tvec
if __name__=='__main__':
    import sys
    D,imports,tags,tvec=load(sys.argv[1])
    print('main tvec',tvec, 'ntags',len(tags), list(tags.items())[:10])
