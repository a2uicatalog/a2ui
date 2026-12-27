# observatory.py : the orrery in a dark room. One drawing of the brass frame; the planets and arms are moved along
# their true paths, projected with the same camera (solved from marker cubes drawn by the same engine).
import json,re,math,random,numpy as np
random.seed(5);K=.4
def points(d):
    T=re.findall(r'[MLHVCZmlhvcz]|-?(?:\d+\.?\d*|\.\d+)',d);i=0;x=y=sx=sy=0;c='M';out=[]
    while i<len(T):
        if T[i].isalpha():
            c=T[i];i+=1
            if c in 'zZ':x,y=sx,sy;continue
        k=c.lower();n={'m':2,'l':2,'h':1,'v':1,'c':6}[k];a=[float(v) for v in T[i:i+n]];i+=n;r=c.islower()
        if k=='h':x=a[0]+(x if r else 0)
        elif k=='v':y=a[0]+(y if r else 0)
        else:x,y=a[-2]+(x if r else 0),a[-1]+(y if r else 0)
        if k=='m':sx,sy=x,y;c='l' if r else 'L'
        out.append((x,y))
    return out
A=[]
for m in json.load(open('marks.json')):
    pts=[]
    for d,f in re.findall(r'<path d="([^"]*)" fill="(#[0-9a-f]{6})"',m['svg']):
        r,g,b=(int(f[i:i+2],16) for i in (1,3,5))
        if r>50 and g<30 and b>50:pts+=points(d)
    a=np.array(pts);u,v=(a.min(0)+a.max(0))/2;X=[*(np.array(m['p'])/K),1]
    A.append(X+[0,0,0,0]+[-u*q for q in X]);A.append([0,0,0,0]+X+[-v*q for q in X])
P=np.linalg.svd(np.array(A))[2][-1].reshape(3,4)
def proj(x,y,z):
    h=P@[x,y,z,1];return h[0]/h[2],h[1]/h[2],h[2]
err=max(math.dist(proj(*(np.array(m['p'])/K))[:2],((np.array(a:=[p for d,f in re.findall(r'<path d="([^"]*)" fill="(#[0-9a-f]{6})"',m['svg']) if int(f[1:3],16)>50 and int(f[3:5],16)<30 and int(f[5:7],16)>50 for p in points(d)]).min(0)+np.array(a).max(0))/2)) for m in json.load(open('marks.json')))
sun=proj(0,2.45,0);D0=sun[2];sr=abs(proj(.46,2.45,0)[0]-sun[0]) or 40
def size(r,x,y,z):
    a=proj(x,y,z);b=proj(x,y+r,z);return math.dist(a[:2],b[:2])/math.cos(math.radians(21))
sr=size(.46,0,2.45,0)
frame=open('frame.frag').read()
frame=frame[frame.index('/>')+2:]                                   # the floor
def sunfill(m):
    r,g,b=(int(m.group(0)[i:i+2],16) for i in (1,3,5))
    return 'url(#sun)' if (r>60 and .34<g/r<.54 and b/r<.2) or (r>215 and .4<g/r<.75 and b/r<.55) else m.group(0)
frame=re.sub(r'#[0-9a-f]{6}\b',sunfill,frame)
f=lambda v:f'{v:.1f}'
N=64;layers={'back':'','front':''};trails={'back':'','front':''};still=''
planets=[(1.65,1.05,.5,.1,'#b9b2ab',9,None),(1.35,1.5,2.4,.16,'#e59a5e',14,None),(1.05,1.95,4.2,.19,'#5f9fbd',21,'moon'),(.75,2.4,5.7,.16,'#dd5a42',30,None),(1.35,2.3,1.2,.28,'#ecd095',40,'ring')]
def anim(attr,vals,dur,extra=''):return f'<animate attributeName="{attr}" values="{";".join(vals)}" dur="{dur}s" repeatCount="indefinite" {extra}/>'
def move(vals,dur,kind='translate'):return f'<animateTransform attributeName="transform" type="{kind}" values="{";".join(vals)}" dur="{dur}s" repeatCount="indefinite"/>'
DISCRETE='calcMode="discrete"'
for n,(y,r,a0,s,col,T,extra) in enumerate(planets):
    hub=proj(0,y,0);zc=proj(0,y+.55,0)
    ang=[a0+2*math.pi*i/N for i in range(N+1)]
    end=[proj(r*math.cos(a),y,-r*math.sin(a)) for a in ang];top=[proj(r*math.cos(a),y+.55,-r*math.sin(a)) for a in ang]
    rad=[size(s,r*math.cos(a),y+.55,-r*math.sin(a)) for a in ang]
    isf=[t[2]<zc[2] if P[2,:3]@P[2,:3]>0 else True for t in top]
    if np.sign(proj(0,0,0)[2])<0:isf=[not q for q in isf]
    arm=[f'M{f(hub[0])} {f(hub[1])}L{f(e[0])} {f(e[1])}L{f(t[0])} {f(t[1])}' for e,t in zip(end,top)]
    ndc=[math.degrees(math.atan2(sun[1]-t[1],sun[0]-t[0])) for t in top]
    for k in range(1,len(ndc)):
        while ndc[k]-ndc[k-1]>180:ndc[k]-=360
        while ndc[k]-ndc[k-1]<-180:ndc[k]+=360
    for lay in ('back','front'):
        on=['1' if (q==(lay=='front')) else '0' for q in isf]
        g=(f'<g opacity="{on[0]}">{anim("opacity",on,T,DISCRETE)}'
           f'<path d="{arm[0]}" fill="none" stroke="#14101f" stroke-width="7" stroke-linejoin="round">{anim("d",arm,T)}</path>'
           f'<path d="{arm[0]}" fill="none" stroke="#c99a45" stroke-width="3.6" stroke-linejoin="round">{anim("d",arm,T)}</path>'
           f'<g>{move([f(t[0])+" "+f(t[1]) for t in top],T)}<g>{move([f(q/rad[0]) for q in rad],T,"scale")}')
        R=rad[0];ring=lambda h:f'<path d="M{f(-R*1.9)} 0A{f(R*1.9)} {f(R*.62)} 0 0 {h} {f(R*1.9)} 0" fill="none" stroke="#c7a25c" stroke-width="{f(R*.2)}"/>'
        if extra=='ring':g+=ring(1)
        g+=(f'<circle r="{f(R)}" fill="{col}" stroke="#14101f" stroke-width="1.5"/>'
            f'<g>{move([f(q) for q in ndc],T,"rotate")}<circle r="{f(R)}" fill="url(#dark)"/></g>')
        if extra=='ring':g+=ring(0)
        if extra=='moon':
            orb=[f'{f(2.1*R*math.cos(t))} {f(.8*R*math.sin(t))}' for t in [2*math.pi*i/24 for i in range(25)]]
            g+=f'<g>{move(orb,4)}<circle r="{f(R*.34)}" fill="#e9e4da" stroke="#14101f"/></g>'
        layers[lay]+=g+'</g></g></g>'
    # the orbit, faint, split front and back
    for lay in ('back','front'):
        d='';pen=False
        for t,q in zip(top,isf):
            if q==(lay=='front'):d+=('L' if pen else 'M')+f'{f(t[0])} {f(t[1])}';pen=True
            else:pen=False
        trails[lay]+=f'<path d="{d}" fill="none" stroke="{col}" stroke-width="1.2" opacity=".28"/>'
    still+=f'<path d="{arm[0]}" fill="none" stroke="#c99a45" stroke-width="3.6"/><circle cx="{f(top[0][0])}" cy="{f(top[0][1])}" r="{f(rad[0])}" fill="{col}"/>'
stars=''.join(f'<circle class="st" cx="{random.uniform(0,1280):.0f}" cy="{random.uniform(0,720):.0f}" r="{random.choice([.7,.7,1,1.5])}" style="animation-delay:-{random.uniform(0,4):.1f}s"/>' for _ in range(170))
rg=lambda i,stops,x='':f'<radialGradient id="{i}" {x}>'+''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{p}"/>' for o,c,p in stops)+'</radialGradient>'
css='''.st{fill:#e8ecff;animation:tw 4s ease-in-out infinite}@keyframes tw{50%{opacity:.15}}
.co{animation:co 5s ease-in-out infinite;mix-blend-mode:screen}@keyframes co{50%{opacity:.65}}
.ray{animation:sp 60s linear infinite;mix-blend-mode:screen}@keyframes sp{to{transform:rotate(360deg)}}
.still{display:none}@media (prefers-reduced-motion:reduce){*{animation:none!important}.live{display:none}.still{display:inline}}'''
rays=''.join(f'<path d="M0 0L{f(sr*4.2*math.cos(a-.03))} {f(sr*4.2*math.sin(a-.03))}L{f(sr*4.2*math.cos(a+.03))} {f(sr*4.2*math.sin(a+.03))}z" fill="url(#ray)"/>' for a in [i*math.pi/7+random.uniform(-.12,.12) for i in range(14)])
defs=('<defs>'+rg('room',[(0,'#3a2450',1),(.5,'#171334',1),(1,'#05060f',1)],'cx=".5" cy=".42" r=".7"')+rg('neb',[(0,'#3d6c8f',.35),(1,'#3d6c8f',0)])
 +rg('sun',[(0,'#fffbe0',1),(.45,'#ffd45e',1),(1,'#f08a1d',1)],f'gradientUnits="userSpaceOnUse" cx="{f(sun[0]-sr*.2)}" cy="{f(sun[1]-sr*.2)}" r="{f(sr*1.25)}"')
 +rg('corona',[(0,'#ffcf66',.95),(.28,'#ffab3d',.5),(1,'#ff8a2a',0)])+rg('ray',[(0,'#ffd27a',.5),(1,'#ffd27a',0)],f'gradientUnits="userSpaceOnUse" cx="0" cy="0" r="{f(sr*4.2)}"')+rg('pool',[(0,'#ffb04a',.35),(1,'#ffb04a',0)])
 +'<linearGradient id="dark" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff2c8" stop-opacity=".45"/><stop offset=".45" stop-color="#2a1a40" stop-opacity="0"/><stop offset="1" stop-color="#08061a" stop-opacity=".78"/></linearGradient></defs>')
base=proj(0,0,0)
glow=f'<g transform="translate({f(sun[0])} {f(sun[1])})"><g class="co"><circle r="{f(sr*3.4)}" fill="url(#corona)"/></g><g class="ray">{rays}</g></g>'
svg=(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"><style><![CDATA[{css}]]></style>{defs}<rect width="1280" height="720" fill="url(#room)"/>'
 f'<ellipse cx="220" cy="180" rx="360" ry="220" fill="url(#neb)"/><ellipse cx="1100" cy="560" rx="380" ry="200" fill="url(#neb)"/>{stars}'
 f'<ellipse cx="{f(base[0])}" cy="{f(base[1]+18)}" rx="470" ry="120" fill="url(#pool)"/>{glow}<g class="live">{trails["back"]}{layers["back"]}</g>{frame}'
 f'<g transform="translate({f(sun[0])} {f(sun[1])})"><g class="co"><circle r="{f(sr*1.7)}" fill="url(#corona)" opacity=".75"/></g></g>'
 f'<g class="live">{trails["front"]}{layers["front"]}</g><g class="still">{still}</g></svg>')
open('night_orrery.svg','w').write(svg)
print('camera fit error px',round(err,1),'| sun',round(sun[0]),round(sun[1]),round(sr),'| svg',len(svg))
