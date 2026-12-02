import struct,sys,re
code=open(sys.argv[1],'rb').read()
N=len(code)//4
W=[struct.unpack('>I',code[i*4:i*4+4])[0] for i in range(N)]
# find functions via traceback tables: word 0 after blr, then tb, name
funcs=[]  # (start,end,name)
start=0; i=0
while i<N:
    if W[i]==0x4e800020 and i+1<N and W[i+1]==0:
        # traceback at i+2
        tb=i+2; w1=W[tb]; w2=W[tb+1]
        has_name=(w2>>6)&1 if False else None
        # parse: fixed part 8 bytes. flags in byte 2/3; optional fields. Simplest: search for name len+name within next 40 bytes
        p=(tb+2)*4; name=None
        for q in range(p,p+40,2):
            l=struct.unpack('>H',code[q:q+2])[0]
            if 2<=l<64:
                s=code[q+2:q+2+l]
                if re.fullmatch(rb'\.?[A-Za-z_][A-Za-z0-9_]*',s):
                    name=s.decode().lstrip('.'); end=q+2+l; break
        funcs.append((start,(i+1)*4,name))
        if name:
            e=(end+3)//4
            # skip padding zeros
            while e<N and W[e]==0: e+=1
            start=e*4; i=e; continue
    i+=1
def sx(v,b): return v-(1<<b) if v&(1<<(b-1)) else v
fn_at={s:n for s,e,n in funcs}
SPR={8:'lr',9:'ctr',1:'xer'}
def dis(addr,w):
    op=w>>26; rD=(w>>21)&31; rA=(w>>16)&31; rB=(w>>11)&31; imm=sx(w&0xffff,16); uimm=w&0xffff
    if op==14: return f'li r{rD},{imm}' if rA==0 else f'addi r{rD},r{rA},{imm}'
    if op==15: return f'lis r{rD},{imm:#x}' if rA==0 else f'addis r{rD},r{rA},{imm:#x}'
    if op==12: return f'addic r{rD},r{rA},{imm}'
    if op==13: return f'addic. r{rD},r{rA},{imm}'
    if op==7: return f'mulli r{rD},r{rA},{imm}'
    if op==8: return f'subfic r{rD},r{rA},{imm}'
    if op==11: return f'cmpwi cr{rD>>2},r{rA},{imm}'
    if op==10: return f'cmplwi cr{rD>>2},r{rA},{uimm}'
    if op==24: return 'nop' if w==0x60000000 else f'ori r{rA},r{rD},{uimm:#x}'
    if op==25: return f'oris r{rA},r{rD},{uimm:#x}'
    if op==26: return f'xori r{rA},r{rD},{uimm:#x}'
    if op==28: return f'andi. r{rA},r{rD},{uimm:#x}'
    if op==21:
        sh=rB; mb=(w>>6)&31; me=(w>>1)&31; return f'rlwinm{"." if w&1 else ""} r{rA},r{rD},{sh},{mb},{me}'
    if op==20: return f'rlwimi r{rA},r{rD},{rB},{(w>>6)&31},{(w>>1)&31}'
    if op==18:
        li=sx(w&0x3fffffc,26); t=(li if w&2 else addr+li)
        nm=fn_at.get(t,f'{t:#x}'); return f'b{"l" if w&1 else ""} {nm}'
    if op==16:
        bo=rD; bi=rA; bd=sx(w&0xfffc,16); t=addr+bd
        cond=['lt','gt','eq','so'][bi&3]
        if bo&0x14==0x14: m='b'
        elif bo&0x1c==0x0c: m='b'+cond
        elif bo&0x1c==0x04: m='b'+{'lt':'ge','gt':'le','eq':'ne','so':'ns'}[cond]
        elif bo==16: m='bdnz'
        elif bo==18: m='bdz'
        else: m=f'bc{bo},{bi}'
        return f'{m}{"l" if w&1 else ""} cr{bi>>2},{t:#x}'
    if op==19:
        xo=(w>>1)&0x3ff
        if xo==16: return 'blr' if w==0x4e800020 else f'bclr {rD},{rA}'
        if xo==528: return 'bctr'+('l' if w&1 else '')
        return f'op19.{xo}'
    if op==17: return 'sc'
    mem={32:'lwz',33:'lwzu',34:'lbz',35:'lbzu',36:'stw',37:'stwu',38:'stb',39:'stbu',40:'lhz',41:'lhzu',42:'lha',43:'lhau',44:'sth',45:'sthu',46:'lmw',47:'stmw',48:'lfs',49:'lfsu',50:'lfd',51:'lfdu',52:'stfs',53:'stfsu',54:'stfd',55:'stfdu'}
    if op in mem:
        f='f' if op>=48 else 'r'
        return f'{mem[op]} {f}{rD},{imm}(r{rA})'
    if op==31:
        xo=(w>>1)&0x3ff; xo9=xo&0x1ff; rc='.' if w&1 else ''
        names={266:'add',40:'subf',8:'subfc',138:'adde',136:'subfe',235:'mullw',491:'divw',459:'divwu',104:'neg',10:'addc',202:'addze',234:'addme',75:'mulhw',11:'mulhwu',200:'subfze'}
        if xo9 in names: return f'{names[xo9]}{rc} r{rD},r{rA}' + (f',r{rB}' if xo9 not in (104,202,234,200) else '')
        if xo==444: return f'mr r{rA},r{rD}' if rD==rB else f'or r{rA},r{rD},r{rB}'
        l2={28:'and',60:'andc',316:'xor',476:'nand',124:'nor',24:'slw',536:'srw',792:'sraw',412:'orc'}
        if xo in l2: return f'{l2[xo]}{rc} r{rA},r{rD},r{rB}'
        if xo==824: return f'srawi{rc} r{rA},r{rD},{rB}'
        if xo==922: return f'extsh{rc} r{rA},r{rD}'
        if xo==954: return f'extsb{rc} r{rA},r{rD}'
        if xo==26: return f'cntlzw r{rA},r{rD}'
        if xo==0: return f'cmpw cr{rD>>2},r{rA},r{rB}'
        if xo==32: return f'cmplw cr{rD>>2},r{rA},r{rB}'
        if xo==339: return f'mf{SPR.get(((w>>16)&31)|(((w>>11)&31)<<5),"spr")} r{rD}'
        if xo==467: return f'mt{SPR.get(((w>>16)&31)|(((w>>11)&31)<<5),"spr")} r{rD}'
        if xo==19: return f'mfcr r{rD}'
        if xo==144: return f'mtcrf r{rD}'
        x={23:'lwzx',87:'lbzx',279:'lhzx',343:'lhax',151:'stwx',215:'stbx',407:'sthx',535:'lfsx',599:'lfdx',663:'stfsx',727:'stfdx',55:'lwzux',183:'stwux'}
        if xo in x: return f'{x[xo]} r{rD},r{rA},r{rB}'
        return f'op31.{xo}'
    if op in (59,63):
        xo5=(w>>1)&31; xo=(w>>1)&0x3ff; s='s' if op==59 else ''
        rC=(w>>6)&31
        f5={18:'fdiv',20:'fsub',21:'fadd',25:'fmul',28:'fmsub',29:'fmadd',30:'fnmsub',31:'fnmadd',22:'fsqrt',23:'fsel'}
        if xo5 in f5:
            if xo5==25: return f'fmul{s} f{rD},f{rA},f{rC}'
            if xo5 in (28,29,30,31): return f'{f5[xo5]}{s} f{rD},f{rA},f{rC},f{rB}'
            return f'{f5[xo5]}{s} f{rD},f{rA},f{rB}'
        if op==63:
            g={0:'fcmpu',32:'fcmpo',72:'fmr',40:'fneg',264:'fabs',12:'frsp',14:'fctiw',15:'fctiwz',583:'mffs',711:'mtfsf',70:'mtfsb0',38:'mtfsb1'}
            if xo in g:
                if xo in (0,32): return f'{g[xo]} cr{rD>>2},f{rA},f{rB}'
                return f'{g[xo]} f{rD},f{rB}'
        return f'fp{op}.{xo}'
    return f'.long {w:#010x}'
if __name__=='__main__':
    import json
    json.dump(funcs,open(sys.argv[2]+'/funcs.json','w'))
    with open(sys.argv[2]+'/code.asm','w') as f:
        for s,e,n in funcs:
            f.write(f'\n;===== {n} @{s:#x} size {e-s}\n')
            for a in range(s,e,4):
                f.write(f'{a:06x}: {dis(a,W[a//4])}\n')
    for s,e,n in sorted(funcs,key=lambda x:-(x[1]-x[0]))[:40]: print(n,s,e-s)
    print(len(funcs))
