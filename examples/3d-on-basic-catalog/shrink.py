# shrink.py : smaller drawings without changing how they look: path points rounded to whole units (0.65 px on screen) and written as steps
import re,sys,json,gzip,base64,urllib.parse
NUM=re.compile(r'[MmLlHhVvCcQqZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?')
def path(d):
    t=NUM.findall(d)
    if set(x for x in t if x.isalpha())-set('MmLlHhVvCcQqZz') or re.search(r'[AaSsTt]',d):return d
    i=0;x=y=sx=sy=0;cmd=None;out=[];px=py=psx=psy=0;last=None
    def join(c,v):
        nonlocal last
        s=''
        for k,n in enumerate(v):
            q=str(n);s+=('' if q.startswith('-') or (k==0 and c!=last) else ' ')+q
        out.append(('' if c==last and c not in 'm' else c)+s);last=c
    while i<len(t):
        if t[i].isalpha():
            cmd=t[i];i+=1
            if cmd in'Zz':out.append('z');last='z';x,y=sx,sy;px,py=psx,psy;continue
        n={'m':2,'l':2,'h':1,'v':1,'c':6,'q':4}[cmd.lower()];a=[float(v) for v in t[i:i+n]];i+=n;rel=cmd.islower();k=cmd.lower()
        if k=='h':a=[a[0]+(x if rel else 0),y]
        elif k=='v':a=[x,a[0]+(y if rel else 0)]
        elif rel:a=[v+(x if j%2==0 else y) for j,v in enumerate(a)]
        R=[round(v) for v in a];d_=[v-(px if j%2==0 else py) for j,v in enumerate(R)]
        x,y=a[-2],a[-1];px,py=R[-2],R[-1]
        if k=='m':
            join('m',d_);sx,sy,psx,psy=x,y,px,py;cmd='l' if rel else 'L'
        elif k in'hvl':
            if d_!=[0,0]:join('l',d_)
        else:join(k,d_)
    return ''.join(out)
def shrink(s):return re.sub(r' d="([^"]*)"',lambda m:' d="'+path(m.group(1))+'"',s)
uri=lambda v:'data:image/svg+xml,'+urllib.parse.quote(v.replace('"',"'"),safe=" =:/;,.'()[]{}-_!@*+?&$")
