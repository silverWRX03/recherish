// A note of polished brass, lying on the stage.
#define STEPS 160
#define EPS .04
#define NEAR .12
#define PACE .8
#define FAR 1200.
#define BOUNCES 6
#define LIMIT 6.
#define DIST 400.
#define CATCH true
//+stage.glsl
vec2 map(vec3 p){
  // The head, tilted; the stem; the flag, thinner toward its end.
  vec3 q=p-vec3(-17.,13.,49.); q.xz=rot(.42)*q.xz; float d=(length(q*vec3(1./37.,1./13.,1./27.))-1.)*12.;
  d=smin(d,cap(p,vec3(15.,12.,46.),vec3(15.,12.,-94.),6.5),4.);
  vec3 was=vec3(15.,12.,-90.); float f=1e3; for(int i=1;i<=24;i++){ float t=float(i)/24.,o=1.-t; vec3 now=o*o*o*vec3(15.,12.,-90.)+3.*o*o*t*vec3(18.,13.,-58.)+3.*o*t*t*vec3(64.,15.,-52.)+t*t*t*vec3(50.,12.,2.); f=min(f,cone(p,was,now,mix(8.5,2.6,t-1./24.),mix(8.5,2.6,t))); was=now; } d=smin(d,f,4.);
  return U(vec2(p.y,0.),vec2(d,1.)); }
Mat matter(int m,vec3 p,vec3 n){ return Mat(BRASS,1.,.06,0.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.15,-.78)+ball()*.2); c=vec3(1.,.86,.66)*2.2; far=900.; }
