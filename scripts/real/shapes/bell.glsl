// The trumpet's bell, lying on the floor at the end of the line, turned the way the line goes.
#define STEPS 260
#define EPS .12
#define NEAR .25
#define PACE .8
#define FAR 3000.
#define BOUNCES 7
#define LIMIT 6.
#define DIST 900.
#define CATCH true
//+stage.glsl
const float RIM=430.,THIN=50.7;
// How wide it is, so far along: slowly, and then all at once.
float wide(float x){ return 4030./pow(max(RIM-x,0.)+THIN,.7); }
// It is held up a little, so that one looks into it.
const float RISES=.46;
vec3 own(vec3 p){ p.xz=rot(TURN)*p.xz; return p; }
vec2 map(vec3 q){
  vec3 p=own(q); vec2 r=vec2(q.y,0.);
  // Along the floor at first, then in a gentle bend up.
  vec3 a=p-vec3(0,54.,0); float bent=smoothstep(-20.,160.,a.x)*RISES; vec3 k=a; k.xy=rot(-bent)*(a.xy-vec2(40.,0))+vec2(40.,0);
  float l=length(k.yz);
  if(k.x>-70.&&k.x<RIM+34.&&l<300.){
    float x=clamp(k.x,-14.,RIM),R=wide(x),slope=(wide(x+1.)-wide(x-1.))*.5;
    float wall=abs(l-R)/sqrt(1.+slope*slope)-1.8; wall=max(wall,max(-14.-k.x,k.x-RIM));
    wall=min(wall,length(vec2(k.x-RIM,l-wide(RIM)+3.))-6.);
    r=U(r,vec2(wall*.62,1.));
    // The ring where it was joined to the tube.
    vec2 e=abs(vec2(l-28.,k.x-6.))-vec2(29.,16.); r=U(r,vec2((min(max(e.x,e.y),0.)+length(max(e,0.))-3.)*.8,1.));
  } else r=U(r,vec2(max(max(-70.-k.x,k.x-RIM-34.),l-300.)*.8+16.,1.));
  return r;
}
Mat matter(int m,vec3 p,vec3 n){ return Mat(BRASS,1.,.045,0.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.15,-.78)+ball()*.2); c=vec3(1.,.86,.66)*2.2; far=2500.; }
