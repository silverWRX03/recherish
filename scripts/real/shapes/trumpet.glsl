// The trumpet the name comes out of, lying on the floor. Where its bell has grown as wide as the line, the line goes on.
#define STEPS 340
#define EPS .05
#define NEAR .1
#define PACE .8
#define FAR 3500.
#define BOUNCES 7
#define LIMIT 6.
#define DIST 1200.
#define CATCH true
//+stage.glsl
#define ENDS 21.7
//+horn.glsl
// So many units to a centimeter; the line's own tube lies 54 above the floor.
const float S=34.;
vec3 own(vec3 p){ return vec3(ENDS-p.z/S,3.2-p.x/S,1.9-(p.y-54.)/S); }
#if KIND>0
// Where the sheet puts this one, so that it lies where the trumpet has it.
const vec3 PUT=vec3(-120.8,0.,KIND==1?940.:KIND==2?830.:720.);
vec2 map(vec3 q){ vec2 h=piston(own(q+PUT),float(KIND)-2.); return U(vec2(q.y,0.),vec2(h.x*S,h.y)); }
#else
vec2 map(vec3 q){
  vec2 r=vec2(q.y,0.); vec3 p=own(q);
  // The ring where the line begins.
  { vec3 k=q-vec3(0,54.,0); vec2 e=abs(vec2(length(k.xy)-28.,k.z+2.))-vec2(29.,15.); r=U(r,vec2((min(max(e.x,e.y),0.)+length(max(e,0.))-3.)*.9,1.)); }
  float b=box(p-vec3(-3.7,0.,0.),vec3(26.5,11.,5.),1.); if(b>2.) return U(r,vec2(b*S,1.)); vec2 h=horn(p); return U(r,vec2(h.x*S,h.y)); }
#endif
Mat matter(int m,vec3 p,vec3 n){ if(m==1) return Mat(BRASS,1.,.045,0.,0.); if(m==2) return Mat(NICKEL,1.,.05,0.,0.); return Mat(vec3(.72,.70,.66),0.,.1,1.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.15,-.78)+ball()*.2); c=vec3(1.,.86,.66)*2.2; far=2500.; }
