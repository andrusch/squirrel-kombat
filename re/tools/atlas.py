import sys,json,rsrc,imgs
S,W=sys.argv[1],sys.argv[2]
r=rsrc.parse(S+'/ex/Squirrel Kombat__Squirrel Kombat.rsrc')
items=[]
for k,(nm,b) in sorted(r['cicn'].items()):
    w,h,px=imgs.cicn(b)
    for i in range(0,len(px),4):
        if px[i]==255 and px[i+1]==255 and px[i+2]==255: px[i+3]=0
    items.append((k,w,h,px))
AW=2048; x=y=rowh=0; pos={}
for k,w,h,px in sorted(items,key=lambda t:(-t[2],t[0])):
    if x+w>AW: x=0; y+=rowh+1; rowh=0
    pos[k]=(x,y,w,h); x+=w+1; rowh=max(rowh,h)
AH=y+rowh
can=bytearray(AW*AH*4)
for k,w,h,px in items:
    X,Y,_,_=pos[k]
    for yy in range(h):
        can[((Y+yy)*AW+X)*4:((Y+yy)*AW+X+w)*4]=px[yy*w*4:(yy+1)*w*4]
open(W+'/assets/sprites.png','wb').write(imgs.png(AW,AH,can))
json.dump({str(k):v for k,v in pos.items()},open(W+'/assets/sprites.json','w'),separators=(',',':'))
print(AW,AH)
