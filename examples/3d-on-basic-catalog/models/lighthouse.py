# A lighthouse island, made for this demo in Blender's Python module (bpy). Writes lighthouse.glb to the current folder.
import bpy,bmesh,math,random
from mathutils import Vector
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
M={}
def mat(h):
    if h not in M:
        m=bpy.data.materials.new(h);m.use_nodes=True;lin=lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=[lin(int(h[i:i+2],16)/255) for i in (0,2,4)]+[1];M[h]=m
    return M[h]
def obj(name,bm,h):
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();me.materials.append(mat(h));o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);return o
def cone(h,x,y,z0,z1,r0,r1,n=20,name='c'):
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r0,radius2=r1,depth=z1-z0)
    bmesh.ops.translate(bm,verts=bm.verts,vec=(x,y,(z0+z1)/2));return obj(name,bm,h)
def box(h,x,y,z,sx,sy,sz,turn=0,name='b'):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,verts=bm.verts,vec=(sx,sy,sz))
    o=obj(name,bm,h);o.location=(x,y,z);o.rotation_euler=(0,0,turn);return o
def rock(h,x,y,z,sx,sy,sz,jit=.18):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
    for v in bm.verts:v.co*=1+random.uniform(-jit,jit)
    for v in bm.verts:v.co.x=v.co.x*sx+x;v.co.y=v.co.y*sy+y;v.co.z=max(v.co.z*sz+z,.12)
    return obj('rock',bm,h)
import sys
if 'nosea' not in sys.argv: cone('4f7d8c',0,0,0,.16,6.2,6.2,56,'sea')
rock('6f6a66',0,0,.3,3.7,3.2,1.0);rock('87807a',-1.5,1.1,.5,1.7,1.5,1.1);rock('87807a',1.9,-.9,.3,1.3,1.2,.9)
for a,r,s in [(0.4,4.5,.45),(2.3,4.8,.3),(3.5,4.2,.55),(5.1,5.0,.35)]:rock('6f6a66',math.cos(a)*r,math.sin(a)*r,.15,s,s,s*.9,.25)
cone('7c9a55',0,0,.9,1.45,2.4,1.9,14,'grass')
# the tower: five bands, red and white
r0,r1,z0,H=.82,.5,1.4,3.6
for i in range(5):
    a,b=i/5,(i+1)/5;cone('c8543f' if i%2==0 else 'f1ece0',0,0,z0+a*H,z0+b*H,r0+(r1-r0)*a,r0+(r1-r0)*b,24,'tower')
cone('2d3440',0,0,5.0,5.14,.8,.8,24,'gallery')
for i in range(12):
    a=i/12*2*math.pi;box('2d3440',math.cos(a)*.74,math.sin(a)*.74,5.32,.05,.05,.36)
cone('2d3440',0,0,5.48,5.54,.78,.78,24,'rail')
cone('f2c14e',0,0,5.14,5.82,.4,.4,12,'lamp')
for i in range(6):
    a=i/6*2*math.pi+.3;box('2d3440',math.cos(a)*.42,math.sin(a)*.42,5.48,.06,.06,.68,a)
cone('c8543f',0,0,5.82,6.38,.6,.06,24,'roof');cone('2d3440',0,0,6.34,6.62,.05,.02,8,'vane')
box('2d3440',0,-.8,1.75,.36,.1,.7)
for z in (2.6,3.45,4.25):box('2d3440',0,-(r0+(r1-r0)*(z-z0)/H),z,.18,.08,.26)
# the keeper's house
def house(x,y,z,turn):
    box('f1ece0',x,y,z+.45,1.5,1.05,.9,turn)
    bm=bmesh.new();V=[bm.verts.new(p) for p in [(-.85,-.64,0),(.85,-.64,0),(.85,.64,0),(-.85,.64,0),(-.85,0,.6),(.85,0,.6)]]
    for f in [(0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4),(0,3,2,1)]:bm.faces.new([V[i] for i in f])
    o=obj('roof2',bm,'3b4a63');o.location=(x,y,z+.9);o.rotation_euler=(0,0,turn)
    c,s=math.cos(turn),math.sin(turn);at=lambda u,v:(x+u*c-v*s,y+u*s+v*c)
    box('2d3440',*at(0,-.54),z+.3,.28,.05,.56,turn)
    for u in (-.45,.45):box('f2c14e',*at(u,-.54),z+.52,.26,.05,.26,turn)
    box('c8543f',*at(.5,.15),z+1.4,.2,.2,.55,turn)
house(1.45,.55,1.4,.35)
# jetty and boat
for i in range(7):box('a9845a',-.25-.02*i,-2.55-.34*i,.62,.95,.28,.09)
for i in (0,3,6):
    for u in (-.42,.42):box('6b4f35',-.25-.02*i+u,-2.55-.34*i,.36,.11,.11,.68)
def boat(x,y,turn):
    bm=bmesh.new();top=[(-.75,0),(-.45,.33),(.4,.33),(.62,.22),(.62,-.22),(.4,-.33),(-.45,-.33)]
    A=[bm.verts.new((u,v,.42)) for u,v in top];B=[bm.verts.new((u*.75,v*.55,.17)) for u,v in top];n=len(top)
    for i in range(n):bm.faces.new([A[i],A[(i+1)%n],B[(i+1)%n],B[i]])
    bm.faces.new(B[::-1]);o=obj('hull',bm,'c8543f');o.location=(x,y,0);o.rotation_euler=(0,0,turn)
    I=bmesh.new();I.faces.new([I.verts.new((u*.88,v*.8,.36)) for u,v in top][::-1]);p=obj('inside',I,'f1ece0');p.location=(x,y,0);p.rotation_euler=(0,0,turn)
boat(1.25,-3.75,1.15)
for x,y,s in [(-1.55,-.5,1.0),(-1.9,.45,.75),(-.9,1.55,.9),(.4,1.75,.65)]:
    cone('6b4f35',x,y,1.2,1.7,.09*s,.09*s,7,'trunk')
    for k in range(3):cone('3f6b4a',x,y,1.55+k*.38*s,2.2+k*.38*s,(.55-.12*k)*s,0.02,9,'pine')
bpy.ops.export_scene.gltf(filepath='lighthouse_hero.glb' if 'nosea' in sys.argv else 'lighthouse.glb',export_format='GLB',export_apply=True)
