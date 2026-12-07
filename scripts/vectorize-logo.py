import sys, cv2, numpy as np
im=cv2.imread(sys.argv[1]); S=2
im=cv2.resize(im,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC)
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
h,s,v=[hsv[:,:,i].astype(int) for i in range(3)]
fg=v>120
white=fg&(s<60)
col=fg&~white
core=col&(v>200)&(s>150)
gc=(core&(h<82)).astype(np.uint8); cc=(core&(h>=82)).astype(np.uint8)
dg=cv2.distanceTransform(1-gc,cv2.DIST_L2,5); dc=cv2.distanceTransform(1-cc,cv2.DIST_L2,5)
fgm=(v>120)
col=fgm&~(fgm&(s<60)&(v>150))
white=fgm&~col
green=col&(dg<=dc); cyan=col&(dg>dc)
def med(m): 
    p=im[m]; c=np.median(p,axis=0).astype(int); return '#%02x%02x%02x'%(c[2],c[1],c[0])
out=[]
for name,m in (('green',green),('cyan',cyan),('white',white)):
    mm=cv2.morphologyEx(m.astype(np.uint8)*255,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    mm=cv2.GaussianBlur(mm,(5,5),0); mm=(mm>127).astype(np.uint8)
    cs,hier=cv2.findContours(mm,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    d=[]
    for c in cs:
        if cv2.contourArea(c)<30: continue
        c=cv2.approxPolyDP(c,1.2,True)/S
        if len(c)<3: continue
        d.append('M'+' L'.join('%.1f %.1f'%(p[0][0],p[0][1]) for p in c)+'Z')
    out.append((name,med(m),' '.join(d)))
    print(name,med(m),len(d),file=sys.stderr)
ys,xs=np.where(fg); print('bbox',xs.min()/S,ys.min()/S,xs.max()/S,ys.max()/S,file=sys.stderr)
import json; json.dump(out,open(sys.argv[2],'w'))
