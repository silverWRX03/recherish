// The people in the stands from above, as a tile without a seam: twelve rows of sixteen seats, a few of them empty.
// The shirts of most are in the team's colors, which are put on later. KIND: 0 they sit, 1 the same people have got up
// and hold an arm or both of them up, 2 they hold them the other way.
#define STEPS 200
#define EPS .06
#define NEAR .25
#define PACE .7
#define FAR 420.
#define BOUNCES 5
#define LIMIT 4.
#define DIST 150.
#define CATCH false
//+day.glsl
const float SIDE=960.; const vec2 CELL=vec2(60.,80.);
vec3 floorOf(vec3 p){ float edge=smoothstep(2.,4.,abs(mod(p.z,CELL.y)-4.)); return vec3(.17,.165,.16)*mix(.75,1.,edge)*(.92+.16*vn(mod(p.xz,SIDE)*.5)); }
vec2 idOf(vec2 q){ return mod(floor(q/CELL),SIDE/CELL); }
// One of them, looking down the picture. `h` and `g` are all that is their own.
vec2 person(vec3 p,vec3 h,vec3 g,float shirt){
  p.x-=(h.x-.5)*8.; p.z-=(h.y-.5)*6.; float big_=mix(.86,1.06,h.z); p/=big_;
#if KIND==0
  p.xz=rot((g.x-.5)*.5)*p.xz;
#else
  p.z-=9.; p.xz=rot((g.x-.5)*.3)*p.xz;
#endif
  vec3 q=vec3(abs(p.x),p.yz); bool up=g.y>.80; float one=sign(p.x);
  float body=limb(p,vec3(0,18,-3),vec3(0,43,-1),12.,12.5,1.); body=smin(body,cone(q,vec3(4,47,-1),vec3(15,45,-1),7.,6.2),4.);
#if KIND==0
  vec3 elbow=up?vec3(24,58,3):vec3(20.5,30,6),hand=up?vec3(19.+3.*one*(g.z-.5),82,7):vec3(9.,24,19);
#else
  float arms=g.y*3.; up=arms>2.||(arms>1.)==((KIND==1)==(one>0.));
  vec3 elbow=up?(KIND==1?vec3(23,60,-3):vec3(21,61,-9)):vec3(20.5,30,8),hand=up?(KIND==1?vec3(25.,82,-17):vec3(17.,84,-24)):vec3(10.,25,19);
#endif
  float sleeve=cone(q,vec3(16,45,-1),mix(vec3(16,45,-1),elbow,.92),5.8,4.8); body=smin(body,sleeve,2.);
  float arm=min(cone(q,elbow,hand,3.9,3.),length(q-hand-(up?vec3(0,4,0):vec3(-1,0,3)))-3.9);
  vec3 k=p-vec3((g.z-.5)*3.,63,2.5); float face=length(k*vec3(1.1,.92,1.))-9.3; float neck=cone(p,vec3(0,48,-.5),vec3(0,58,1),4.6,4.4);
  float cap_=max(length(k*vec3(1.05,.93,.98)-vec3(0,1.,-1.2))-10.,-(length(k-vec3(0,-3.,11.5))-10.5)); if(h.x>.55) cap_=smin(cap_,cone(k,vec3(0,1,-7),vec3(0,-16,-9),6.5,5.),4.);
#if KIND==0
  float legs=min(cone(q,vec3(6,17,0),vec3(8,19,25),7.6,6.2),cone(q,vec3(8,18,26),vec3(8,3,28),5.6,4.2)); float shoe=cone(q,vec3(8,3,28),vec3(8.6,2.4,37),4.,3.6);
#else
  float legs=cone(q,vec3(6.5,5,2),vec3(6,22,-1),6.4,8.),shoe=cone(q,vec3(7,3,2),vec3(8.4,2.4,15),4.2,3.8);
#endif
  vec2 r=vec2(body,shirt); r=U(r,vec2(min(min(arm,face),neck),3.)); r=U(r,vec2(cap_,2.)); r=U(r,vec2(legs,5.)); r=U(r,vec2(shoe,6.)); r.x*=big_; return r;
}
float shirtOf(vec3 h){ return h.y<.42?float(FIRST):h.y<.66?float(SECOND):4.; }
vec2 map(vec3 w){
  vec2 r=vec2(w.y,0.); if(w.y>100.) return vec2(w.y-96.,0.);
  vec2 cell=floor(w.xz/CELL); vec3 p=vec3(w.x-(cell.x+.5)*CELL.x,w.y,w.z-(cell.y+.5)*CELL.y+4.); vec2 id=idOf(w.xz); vec3 h=h3(id*1.7+3.),g=h3(id*2.3+31.);
  float back=box(p-vec3(0,24,-21),vec3(21,15,2.2),2.),seat=box(p-vec3(0,13,-5),vec3(21,2.4,16),2.); r=U(r,vec2(min(back,seat),1.));
  if(g.z<.90) r=U(r,person(p,h,g,shirtOf(h3(id*3.1+9.))));
  // Whoever sits beside them is another one: no further than to the edge of this seat at once.
  vec2 e=CELL*.5-abs(vec2(w.x-(cell.x+.5)*CELL.x,w.z-(cell.y+.5)*CELL.y)); r.x=min(r.x,min(e.x,e.y)+1.5); return r;
}
Mat matter(int m,vec3 p,vec3 n){
  vec2 id=idOf(p.xz); vec3 g=h3(id*5.3+2.); float t=g.x;
  if(m==1) return Mat(vec3(.10,.14,.20),0.,.25,1.,0.);
  if(m==2){ vec3 c=t<.3?vec3(.02,.016,.014):t<.55?vec3(.06,.03,.016):t<.72?vec3(.10,.05,.02):t<.86?vec3(.30,.19,.08):t<.94?vec3(.30,.29,.28):vec3(.15,.05,.02); return Mat(c,0.,.35,.7,0.); }
  if(m==3){ float s=t<.3?g.y*.35:.35+g.y*.65; return Mat(mix(vec3(.12,.055,.03),vec3(.66,.40,.28),s),0.,.45,.4,.1); }
  if(m==4){ float s=g.z; vec3 c=s<.3?vec3(.70,.69,.66):s<.5?vec3(.12,.13,.15):s<.65?vec3(.25,.33,.42):s<.8?vec3(.35,.28,.2):s<.9?vec3(.42,.08,.06):vec3(.28,.33,.18); return Mat(c,0.,.7,.1,0.); }
  if(m==5){ return Mat(g.y<.6?vec3(.045,.075,.15):g.y<.8?vec3(.03,.03,.035):vec3(.38,.31,.22),0.,.7,.1,0.); }
  if(m==6) return Mat(g.z<.5?vec3(.6):vec3(.06),0.,.5,.5,0.);
  return Mat(WHITE,0.,.7,.15,0.);
}
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(SUN+ball()*.05); c=vec3(1.,.93,.78)*2.3; far=260.; }
