import sys,os,rsrc,imgs
S=sys.argv[1]; out=sys.argv[2]
r=rsrc.parse(S+'/ex/Squirrel Kombat__Squirrel Kombat.rsrc')
os.makedirs(out+'/pict',exist_ok=True); os.makedirs(out+'/cicn',exist_ok=True)
for k,(nm,b) in sorted(r['PICT'].items()):
    try:
        w,h,px=imgs.pict(b); open(f'{out}/pict/{k}.png','wb').write(imgs.png(w,h,px))
    except Exception as e: print('PICT',k,e)
meta=[]
for k,(nm,b) in sorted(r['cicn'].items()):
    try:
        w,h,px=imgs.cicn(b); open(f'{out}/cicn/{k}.png','wb').write(imgs.png(w,h,px)); meta.append((k,nm,w,h))
    except Exception as e: print('cicn',k,e)
import json; json.dump(meta,open(out+'/cicn.json','w'))
