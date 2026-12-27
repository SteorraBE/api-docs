from pathlib import Path
import random, math
rng=random.Random(142)
out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-235 -200 470 377" fill="none" stroke-linejoin="round">']
def poly(points,fill,stroke='.45'):
    out.append('<polygon points="'+' '.join(f'{x:.1f},{y:.1f}' for x,y in points)+f'" fill="{fill}" stroke="{fill}" stroke-width="{stroke}"/>')
def color(c,k=1):
    return '#'+''.join(f'{min(255,round(int(c[i:i+2],16)*k)):02x}' for i in (0,2,4))
def iso(x,y,z):return (x-z)*19,(x+z)*9-y*21
def box(x,y,z,c,w=1,h=1,d=None,grain=0):
    if d==None:d=w
    for face,shade in [(0,.58),(1,.8),(2,1.13)]:
        def at(a,b):
            if face==0:return iso(x+w,y+h*b,z+d*a)
            if face==1:return iso(x+w*a,y+h*b,z+d)
            return iso(x+a*w,y+h,z+d*b)
        def rect(a,b,u,v,k,stroke):
            poly([at(a,b),at(a+u,b),at(a+u,b+v),at(a,b+v)],color(c,k*shade),stroke)
        rect(0,0,1,1,1,'.6')
        for i in range(grain):
            a,b=rng.randrange(7),rng.randrange(7)
            rect(a/8,b/8,rng.choice([1,1,2])/8,rng.choice([1,2])/8,rng.choice([.78,.88,1.15,1.24]),'0')
def cube2(x,y,w,c):
    for i,p in enumerate([[(0,0),(1,-.48),(1,.57),(0,1.05)],[(0,0),(-1,-.48),(-1,.57),(0,1.05)],[(0,0),(-1,-.48),(0,-.96),(1,-.48)]]):
        poly([(x+u*w,y+v*w) for u,v in p],color(c,[.57,.82,1.15][i]))
for x,y,w,c in [(-170,-60,14,'2dba92'),(173,-68,21,'3ed4b1'),(-123,85,12,'486582'),(151,59,12,'4c7691'),(112,-116,8,'89e6b3'),(-104,-136,6,'399982'),(-197,19,6,'517697'),(203,0,5,'36c19e'),(101,115,6,'5990ac')]:
    cube2(x,y,w,c)
for x,y,r in [(-134,-94,4),(192,35,4),(-151,36,4),(63,-142,5),(-83,123,3),(143,-100,3),(-206,-35,3),(-32,-173,3),(137,87,2)]:
    out.append(f'<path d="M{x-r} {y}h{2*r}M{x} {y-r}v{2*r}" stroke="#80ebcd" stroke-width="1.8"/>')
world={}
grasses=['65bf65','51ba68','62c875','54b766','63c45c']
rocks=['3b5167','384b64','49586a','416079','485975','34465e']
for x in range(-5,5):
 for z in range(-5,5):
    r=math.hypot(x+.5,z+.5)
    if r>5.35+rng.uniform(-.5,.45):continue
    top=0 if x+z>=-2 else 1
    if x<0 and z<0:top=1
    if x in (-1,0) and z>=0:top=0
    floor=-int((5.7-r)*.7+rng.uniform(1,3))
    if x in (-1,0) and z>=3:floor=-4
    for y in range(floor,top):
        world[x,y,z]='grass' if y==top-1 else ('soil' if y==top-2 else 'rock')
for (x,y,z),kind in sorted(world.items(), key=lambda v:sum(v[0])):
    if all((x+dx,y+dy,z+dz) in world for dx,dy,dz in [(1,0,0),(0,1,0),(0,0,1)]):continue
    if kind=='grass':
        if x in (-1,0) and z>=0:
            box(x,y,z,'32c5de',grain=9)
        else:
            box(x,y,z,rng.choice(['916043','966345','83513f']),grain=9)
            box(x,y+.72,z,rng.choice(grasses),1,.28,1,3)
            for a in range(4):
                h=rng.choice([0,.12,.25])
                if h:box(x+a*.25,y+.73-h,z+.99,'50ac55',.25,h,.02)
    elif kind=='soil':box(x,y,z,rng.choice(['805343','764b42','875439']),grain=11)
    else:
        box(x,y,z,rng.choice(rocks),grain=8)
        if rng.random()<.22:
            for i in range(4):
                box(x+1,y+rng.randrange(5)*.16,z+rng.randrange(5)*.16,'37dabe',.016,.15,.16)
for i in range(12):
    h=rng.uniform(3.8,5.75)
    box(-1+i/6,-h,5,'259ad3' if i%2 else '2eacdc',1/6,h+.01,.12)
    for j in range(3):
        box(-1+i/6,-rng.uniform(.65,h),5.13,'80edf4' if j==0 else '4fcdee',1/6,rng.uniform(.16,.6),.01)
    if i%2==0:box(-1+i/6,-h-.34,5.1,'4fbcea',.12,.17,.12)
def tree(x,y,z,k):
    box(x-k*.34,y,z-k*.34,'835338',.68*k,3.55*k,.68*k,20)
    for j,(width,a) in enumerate([(3.45,1.55),(2.85,2.55),(2.12,3.55),(1.22,4.55)]):
        w=width*k/3
        for i,l in sorted([(i,l) for i in range(3) for l in range(3) if not (i!=1 and l!=1 and j<3)],key=sum):
            c=rng.choice(['1a9964','23a862','259f62','31a560']) if j<2 else rng.choice(['46b852','59c967','46c171'])
            box(x+(i-1.5)*w,y+a*k,z+(l-1.5)*w,c,w,k*1.01,w,9)
tree(-2.1,1,-2.35,1.02)
tree(1.35,1,-3.6,.72)
tree(-3.5,0,1.2,.68)
for a,b in [(2.3,-.1),(2.8,0),(1.9,1),(3.3,1.3),(-2.5,2),(-2.2,2.6),(-1.7,3.5),(1.4,3.6),(1.6,2.6),(3.5,2.1),(-1.4,.2)]:
    box(a,0,b,'2e9554',.1,.4,.1)
    box(a-.07,.38,b-.07,rng.choice(['ffee8b','ffc144','ff815f','ebfaf2']),.24,.2,.24)
for x,z in [(3,-2),(3,-1),(4,-1),(-4,2),(2,2),(-2,1),(2,3),(1,1)]:
    for i in range(4):
        box(x+rng.random()*.7,0,z+rng.random()*.7,rng.choice(['329c42','429f44','9ac741']),.09,rng.uniform(.15,.48),.09)
out.append('</svg>')
Path('public/assets/island.svg').write_text(''.join(out))
