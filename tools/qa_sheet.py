import glob, os, sys
from PIL import Image
bgc = tuple(int(sys.argv[2][i:i+2],16) for i in (0,2,4)) if len(sys.argv)>2 else (246,238,226)
ids = sorted(os.listdir("src/assets/frames"))
rows=[]
for pid in ids:
    fs = sorted(glob.glob(f"src/assets/frames/{pid}/*.webp"))
    ims=[Image.open(f).convert("RGBA") for f in fs]
    h=260
    ims=[im.resize((int(im.width*h/im.height),h)) for im in ims]
    w=sum(i.width for i in ims)+10*len(ims)
    row=Image.new("RGB",(w,h),bgc); x=0
    for im in ims: row.paste(im,(x,0),im); x+=im.width+10
    rows.append(row)
# duas colunas
half=(len(rows)+1)//2
cols=[rows[:half],rows[half:]]
W=[max(r.width for r in c) for c in cols]
sheet=Image.new("RGB",(sum(W)+20,half*270),bgc)
for ci,c in enumerate(cols):
    for ri,r in enumerate(c): sheet.paste(r,(sum(W[:ci])+ci*20,ri*270))
sheet.thumbnail((1800,1800)); sheet.save(sys.argv[1],quality=88)
print(ids)
