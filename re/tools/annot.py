import sys,struct,re,json
sys.argv=[sys.argv[0],sys.argv[1]+'/sec0_k0.bin',sys.argv[1]]
import ppc, loader
D,imports,tags,tvec=loader.load(sys.argv[2])
W=ppc.W
def dword(o): return struct.unpack('>I',D[o:o+4])[0] if o+4<=len(D) else 0
def toc(off):
    o=0x8000+off; t=tags.get(o//4)
    if not t: return f'toc[{off}]=?{dword(o):#x}'
    k,v=t
    if k=='I': return f'&{v}'
    if k=='D':
        a=dword(o); s=''
        if a<len(D):
            e=D.find(b'\0',a); txt=D[a:e]
            if 2<len(txt)<80 and all(32<=c<127 or c==13 for c in txt): s=' "'+txt.decode('latin1').replace('\r','\\r')+'"'
            elif 1<D[a]<80 and all(32<=c<127 for c in D[a+1:a+1+D[a]]): s=' p"'+D[a+1:a+1+D[a]].decode('latin1')+'"'
        return f'g_{a:x}'+s
    if k=='C': a=dword(o); return 'fn:'+ppc.fn_at.get(a,f'{a:#x}')
    return str(t)
# glue detection: lwz r12,X(r2) ; stw r2,20(r1); lwz r0,0(r12)
for s,e,n in ppc.funcs:
    pass
glue={}
for i in range(len(W)-5):
    w=W[i]
    if w>>16==0x8182 and W[i+1]==0x90410014:
        off=ppc.sx(w&0xffff,16); glue[i*4]=toc(off).lstrip('&')
ppc.fn_at.update({a:'@'+n for a,n in glue.items()})
out=open(sys.argv[2]+'/code_annot.asm','w')
for s,e,n in ppc.funcs:
    out.write(f'\n;===== {n} @{s:#x} size {e-s}\n')
    regs={}
    for a in range(s,e,4):
        w=W[a//4]; t=ppc.dis(a,w); op=w>>26; rD=(w>>21)&31; rA=(w>>16)&31; imm=ppc.sx(w&0xffff,16)
        c=''
        if op in range(32,56) and rA==2:
            c=toc(imm)
            if op==32: regs[rD]=c.split(' ')[0]
        elif op in range(32,56) and rA in regs and rA!=1:
            c=f'{regs[rA]}+{imm}'
            if op in (32,34,40,42,48,50) and rD!=rA: regs.pop(rD,None)
            elif op in (32,34,40,42) : regs.pop(rD,None)
        else:
            if op in (14,15,21,24,31,7) and op!=31: regs.pop(rA if op in (21,24) else rD,None)
            if op==31: regs.pop(rA,None); regs.pop(rD,None)
        if op==18 and w&1: regs={k:v for k,v in regs.items() if k>=13}
        out.write(f'{a:06x}: {t}' + (f'    ; {c}' if c else '') + '\n')
