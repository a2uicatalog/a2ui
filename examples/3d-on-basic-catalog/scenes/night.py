# night.py : the living scene around one drawn island. Everything that moves is CSS, so one drawing is enough.
import random,re,sys
random.seed(3)
isle=open('isle.frag').read()
LX,LY=[float(v) for v in sys.argv[1:3]]; HZ=float(sys.argv[3]); WL=float(sys.argv[4])
stars=''.join(f'<circle class="st" cx="{random.uniform(0,1280):.0f}" cy="{random.uniform(0,HZ-90)**1:.0f}" r="{random.choice([.8,.8,1.1,1.6])}" style="animation-delay:-{random.uniform(0,4):.1f}s"/>' for _ in range(110))
waves=''
for i in range(46):
    y=HZ+8+(720-HZ)*(i/46)**1.35; k=(y-HZ)/(720-HZ)
    for x in range(-200,1500,int(150+260*k)):
        xx=x+random.uniform(-60,60);w=20+90*k*random.uniform(.5,1.3)
        waves+=f'<path class="w{i%3}" d="M{xx:.0f} {y:.0f}h{w:.0f}" stroke-width="{.7+1.8*k:.1f}" opacity="{.10+.16*random.random():.2f}"/>'
glint=''.join(f'<path class="gl" d="M{LX-(8+i*2.6)*random.uniform(.6,1.2)+random.uniform(-14,14):.0f} {WL+10+i*9:.0f}h{(16+i*5)*random.uniform(.6,1.1):.0f}" style="animation-delay:-{random.uniform(0,2):.1f}s"/>' for i in range(int((715-WL-10)/9)))
css='''.st{fill:#e8ecff;animation:tw 4s ease-in-out infinite}@keyframes tw{50%{opacity:.18}}
.w0{animation:dr 7s ease-in-out infinite}.w1{animation:dr 9s ease-in-out -3s infinite}.w2{animation:dr 11s ease-in-out -6s infinite}@keyframes dr{50%{transform:translateX(34px)}}
.gl{stroke:#ffd678;stroke-width:2.5;animation:sh 2s ease-in-out infinite}@keyframes sh{0%,100%{opacity:.12;transform:translateX(-5px)}50%{opacity:.6;transform:translateX(7px)}}
.beam{animation:sweep 8s linear infinite;mix-blend-mode:screen}
@keyframes sweep{0%{transform:scaleX(1);opacity:.9}12%{transform:scaleX(.8);opacity:.9}22%{transform:scaleX(.35);opacity:.75}25%{transform:scaleX(.02);opacity:.2}28%{transform:scaleX(-.35);opacity:.75}38%{transform:scaleX(-.8);opacity:.9}50%{transform:scaleX(-1);opacity:.9}62%{transform:scaleX(-.8);opacity:.5}75%{transform:scaleX(.02);opacity:.15}88%{transform:scaleX(.8);opacity:.5}100%{transform:scaleX(1);opacity:.9}}
.flash{animation:fl 8s linear infinite;mix-blend-mode:screen}@keyframes fl{0%,17%,33%,100%{opacity:.35}25%{opacity:1}}
.foam{fill:none;stroke:#cfd8ff;animation:fo 4s ease-out infinite}@keyframes fo{0%{opacity:.45;stroke-dashoffset:0}50%{opacity:.14}100%{opacity:.45;stroke-dashoffset:-120}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}'''
grad=lambda i,stops,a='x1="0" y1="0" x2="0" y2="1"':f'<linearGradient id="{i}" {a}>'+''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{p}"/>' for o,c,p in stops)+'</linearGradient>'
rad=lambda i,stops:f'<radialGradient id="{i}">'+''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{p}"/>' for o,c,p in stops)+'</radialGradient>'
defs=('<defs>'+grad('sky',[(0,'#070b22',1),(.55,'#232257',1),(.82,'#6b3f6e',1),(1,'#e8865c',1)])+grad('sea',[(0,'#4a3560',1),(.18,'#222a58',1),(1,'#090f2a',1)])
 +grad('bm',[(0,'#fff0b8',.85),(.4,'#ffdf8a',.3),(1,'#ffd678',0)],'x1="0" y1="0" x2="760" y2="0" gradientUnits="userSpaceOnUse"')
 +rad('glow',[(0,'#fff6d0',1),(.18,'#ffd678',.75),(1,'#ffd678',0)])+rad('moon',[(0,'#dfe4ff',.5),(1,'#dfe4ff',0)])+rad('sun',[(0,'#ffb071',.75),(1,'#ffb071',0)])+'</defs>')
s=(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"><style><![CDATA[{css}]]></style>{defs}'
 f'<rect width="1280" height="{HZ}" fill="url(#sky)"/>{stars}<circle cx="1060" cy="120" r="90" fill="url(#moon)"/><circle cx="1060" cy="120" r="30" fill="#eef0ff"/><circle cx="1072" cy="112" r="27" fill="#141a40"/>'
 f'<ellipse cx="240" cy="{HZ}" rx="380" ry="90" fill="url(#sun)"/>'
 f'<path d="M0 {HZ}l90 -18 70 6 80 -26 110 30 40 8z" fill="#241c46"/><path d="M880 {HZ}l120 -14 60 -20 90 22 130 -6v18z" fill="#2a2150"/>'
 f'<rect y="{HZ}" width="1280" height="{720-HZ}" fill="url(#sea)"/><g stroke="#8f9be0" fill="none" stroke-linecap="round">{waves}</g><g stroke-linecap="round">{glint}</g>'
 f'<g transform="translate(0 {2*WL}) scale(1 -1)" opacity=".16"><use href="#isle"/></g>'
 f'<ellipse class="foam" cx="{LX:.0f}" cy="{WL-30:.0f}" rx="285" ry="62" stroke-width="3" stroke-dasharray="34 26"/>'
 f'<g id="isle">{isle}</g>'
 f'<g transform="translate({LX} {LY})"><g class="beam"><path d="M0 0L760 -92V70z" fill="url(#bm)"/><path d="M0 0L-520 -34V30z" fill="url(#bm)" transform="scale(-1 1)" opacity="0"/></g>'
 f'<g class="flash"><circle r="120" fill="url(#glow)"/></g></g></svg>')
open('night.svg','w').write(s);print('night.svg',len(s))
