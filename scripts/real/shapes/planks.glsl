// A wooden floor seen from above, as a tile without a seam. WHICH.x: 0 a dark stage, 1 a pale room for dancing.
#define STEPS 90
#define EPS .05
#define NEAR .5
#define PACE .7
#define FAR 400.
#define BOUNCES 3
#define LIMIT 4.
#define DIST 60.
#define CATCH false
const float SKY=.9;
const vec2 SIDE=vec2(2400.,1200.); const float WIDE=150.;
vec3 env(vec3 d,bool mirror){ return vec3(.42,.40,.38)+vec3(1.,.95,.88)*1.4*pane(d,vec3(-.62,1.6,-.78),vec3(0,1,0),vec2(.5,.35),.3); }
// The nearest gap, and which plank it is. Two long ones to a row, each row begun somewhere else.
float gap(vec2 q,out vec2 id){ float row=floor(q.y/WIDE); float x=q.x+h1(vec2(mod(row,SIDE.y/WIDE),5.))*SIDE.x; float k=floor(x/1200.); id=vec2(mod(row,SIDE.y/WIDE),mod(k,2.));
  float a=min(fract(q.y/WIDE),1.-fract(q.y/WIDE))*WIDE,b=min(fract(x/1200.),1.-fract(x/1200.))*1200.; return min(a,b); }
float grain(vec2 q,vec2 id,out float fine){ vec3 h=h3(id+4.); vec2 u=q+h.xy*vec2(600.,0); 
  float bend=fbmt(vec2(u.x/200.,u.y/75.),vec2(12.,16.)); float rings=fbmt(vec2(u.x/300.,u.y/12.5+bend*7.+h.z*31.),vec2(8.,96.)); fine=fbmt(vec2(u.x/60.,u.y/3.125),vec2(40.,384.)); return rings; }
vec2 map(vec3 p){ if(p.y>4.) return vec2(p.y-3.,1.); vec2 id; float e=gap(p.xz,id); float f; float g=grain(p.xz,id,f); vec3 h=h3(id+9.);
  float t=(p.z-floor(p.z/WIDE)*WIDE)/WIDE-.5; return vec2(p.y+2.6*exp(-e*e/3.2)+(f-.5)*.22+t*(h.x-.5)*1.2+h.y*.4,1.); }
vec3 floorOf(vec3 p){ return vec3(.1); }
Mat matter(int m,vec3 p,vec3 n){
  vec2 id; float e=gap(p.xz,id); float f; float g=grain(p.xz,id,f); vec3 h=h3(id+2.);
  float k=smoothstep(.28,.72,g*.75+f*.25);
  vec3 c=WHICH.x==1?mix(vec3(.47,.305,.20),vec3(.60,.42,.29),k)*(.86+.24*h.x):mix(vec3(.046,.021,.010),vec3(.108,.050,.023),smoothstep(.12,.88,g*.6+f*.4))*(.74+.56*h.x);
  // Its pores: short dark hairs along the wood.
  float pores=smoothstep(.60,.78,fbmt(vec2(p.x/48.,p.z/1.5),vec2(50.,800.))); c*=1.-.42*pores;
  c*=mix(.22,1.,smoothstep(.4,2.6,e)); return Mat(c,0.,.16+.18*f,1.,0.);
}
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.25); c=vec3(1.,.93,.84)*1.9; far=200.; }
