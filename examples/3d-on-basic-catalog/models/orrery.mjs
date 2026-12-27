// A brass orrery, made for this demo in three.js: node orrery.mjs ../node_modules/three [hero] writes orrery.glb.
import fs from 'node:fs';
const T=process.argv[2],THREE=await import(T+'/build/three.module.js'),{GLTFExporter}=await import(T+'/examples/jsm/exporters/GLTFExporter.js');
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(r=>{this.result=r;this.onloadend?.()})}};
const hero=process.argv[3]==='hero'; // hero: no planets or arms (the scene moves those), and a sun colour that can be picked out
const S=new THREE.Scene(),M={},mat=c=>M[c]??=new THREE.MeshStandardMaterial({color:c}),TAU=Math.PI*2;
const add=(g,c,x=0,y=0,z=0,p=S)=>{const m=new THREE.Mesh(g,mat(c));m.position.set(x,y,z);p.add(m);return m};
const cyl=(r0,r1,h,n=24)=>new THREE.CylinderGeometry(r1,r0,h,n),ball=(r,d=2)=>new THREE.IcosahedronGeometry(r,d);
const brass=0xd9a441,dark=0x8a6a2f,wood=0x6b3f2a,ink=0x2d3440;
add(cyl(1.55,1.5,.22,36),wood,0,.2);add(cyl(1.25,1.15,.18,36),dark,0,.4);
for(let i=0;i<4;i++){const a=i/4*TAU+TAU/8;add(ball(.17,1),brass,Math.cos(a)*1.35,.09,Math.sin(a)*1.35)}
const gear=(r,teeth,c,x,y,z)=>{const s=new THREE.Shape(),n=teeth*4;for(let i=0;i<=n;i++){const a=i/n*TAU,q=(i%4<2)?r:r*.86;i?s.lineTo(Math.cos(a)*q,Math.sin(a)*q):s.moveTo(q,0)}
 const h=new THREE.Path();h.absarc(0,0,r*.28,0,TAU,true);s.holes.push(h);const m=add(new THREE.ExtrudeGeometry(s,{depth:.09,bevelEnabled:false,curveSegments:8}),c,x,y,z);m.rotation.x=-Math.PI/2;return m};
gear(.82,18,brass,0,.52,0);gear(.34,9,dark,.92,.52,.55);gear(.27,8,brass,-.98,.52,-.3);
for(const[x,z]of[[.92,.55],[-.98,-.3]])add(cyl(.07,.07,.28,10),ink,x,.62,z);
add(cyl(.2,.13,1.5,16),dark,0,1.28);
for(const y of[.75,1.05,1.35,1.65])add(cyl(.26,.26,.07,24),brass,0,y);
add(ball(.46,3),hero?0xff7010:0xf2b33d,0,2.45);add(cyl(.05,.05,.45,8),brass,0,2.0);
const ring=(r,tilt,turn,c)=>{const m=add(new THREE.TorusGeometry(r,.028,6,72),c,0,2.45,0);m.rotation.set(Math.PI/2+tilt,turn,0)};
ring(.82,.45,0,brass);ring(.82,-.45,0,brass);ring(.82,Math.PI/2,0,dark);
// planets on their arms: height of the arm, reach, angle, size, colour
for(const[y,r,a,s,c,extra]of[[1.65,1.05,.5,.1,0x9a9590],[1.35,1.5,2.4,.16,0xd9925b],[1.05,1.95,4.2,.19,0x4f7d8c,'moon'],[.75,2.4,5.7,.16,0xc8543f],[1.35,2.3,1.2,.28,0xe3c48a,'ring']]){
 if(hero)continue;
 const g=new THREE.Group();g.rotation.y=a;S.add(g);
 const arm=add(cyl(.03,.03,r,8),brass,r/2,y,0,g);arm.rotation.z=Math.PI/2;
 const py=y+.55;add(cyl(.022,.022,.55,8),brass,r,y+.27,0,g);add(ball(.05,1),brass,r,y,0,g);add(ball(s,2),c,r,py,0,g);
 if(extra==='moon'){const m=add(cyl(.015,.015,.36,6),dark,r+.18,py,0,g);m.rotation.z=Math.PI/2;add(ball(.07,1),0xf1ece0,r+.38,py,0,g)}
 if(extra==='ring'){const m=add(new THREE.TorusGeometry(s*1.65,.035,4,40),dark,r,py,0,g);m.rotation.x=Math.PI/2.5}}
new GLTFExporter().parse(S,r=>{fs.writeFileSync(hero?'orrery_hero.glb':'orrery.glb',Buffer.from(r))},e=>{console.log('ERR',e);process.exit(1)},{binary:true});
