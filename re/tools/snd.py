import sys,os,struct,rsrc,wave
IDX=[-1,-1,-1,-1,2,4,6,8]
STEP=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767]
S=sys.argv[1]; out=sys.argv[2]; os.makedirs(out,exist_ok=True)
r=rsrc.parse(S+'/ex/Squirrel Kombat__Squirrel Kombat.rsrc')
for k,(nm,b) in sorted(r['snd '].items()):
    fmt=struct.unpack('>H',b[:2])[0]
    if fmt==1:
        nmods=struct.unpack('>H',b[2:4])[0]; p=4+6*nmods
    else: p=6
    ncmd=struct.unpack('>H',b[p:p+2])[0]; p+=2
    cmd,p1,p2=struct.unpack('>HHI',b[p:p+8])
    h=p2
    ptr,length,rate,ls,le,enc,base=struct.unpack('>IIIIIBB',b[h:h+22])
    rate=rate/65536
    if enc==0:
        data=b[h+22:h+22+length]; ch=1; bits=8; frames=length
    elif enc==0xff:
        ch=length; rate2=rate
        frames=struct.unpack('>I',b[h+22:h+26])[0]
        bits=struct.unpack('>H',b[h+48:h+50])[0]
        data=b[h+64:h+64+frames*ch*bits//8]
    elif enc==0xfe:
        ch=length; frames=struct.unpack('>I',b[h+22:h+26])[0]; bits=16
        src=b[h+64:]; data=bytearray()
        for f in range(frames):
            pk=src[f*34:f*34+34]
            hdr=(pk[0]<<8)|pk[1]; pred=hdr&0xff80
            if pred&0x8000: pred-=0x10000
            idx=min(hdr&0x7f,88)
            for i in range(64):
                nib=(pk[2+i//2]>>(4*(i&1)))&15
                st=STEP[idx]; diff=st>>3
                if nib&4: diff+=st
                if nib&2: diff+=st>>1
                if nib&1: diff+=st>>2
                pred=pred-diff if nib&8 else pred+diff
                pred=max(-32768,min(32767,pred))
                idx=max(0,min(88,idx+IDX[nib&7]))
                data+=struct.pack('>h',pred)
        data=bytes(data); frames*=64
        if rate>60000: rate=22050
    if bits==16: data=b''.join(data[i+1:i+2]+data[i:i+1] for i in range(0,len(data),2))
    w=wave.open(f'{out}/{k}.wav','wb'); w.setnchannels(ch); w.setsampwidth(bits//8); w.setframerate(int(round(rate))); w.writeframes(data); w.close()
    print(k,nm,'ch',ch,'bits',bits,'rate',round(rate),'secs',round(frames/rate,2))
