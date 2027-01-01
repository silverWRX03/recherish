// A bell, lying on the floor at the end of the line, turned the way the line goes: which it is, KIND says.
#define STEPS 260
#define EPS .12
#define NEAR .25
#define PACE .8
#define FAR 3000.
#define BOUNCES 7
#define LIMIT 6.
#define DIST 900.
#define CATCH true
#define env hall
#define floorOf boards
//+stage.glsl
#undef env
#undef floorOf
// A saxophone's goes on from its bow without a ring, all one tube: it takes the light as softly as the tube does.
#if KIND==5
#define LIGHT .30
#define ROUGH .10
#else
#define LIGHT 0.
#define ROUGH .045
#endif
// A bell is so wide that it mirrors the floor and the edge of the hall too: here they lie in the spot's own warm light.
vec3 floorOf(vec3 p){ return vec3(.14,.112,.08)*mix(.25,1.,smoothstep(1100.,150.,length(p.xz))); }
vec3 env(vec3 d,bool mirror){ return hall(d,mirror)+vec3(1.,.84,.58)*(.16*smoothstep(.7,0.,abs(d.y))+LIGHT*smoothstep(.1,.9,d.y)); }
// How far its rim is from where the line ends, half the width of that line, how far it is held up, and how wide it is on
// each side so far along: slowly, and then all at once. It is straight, so that the light lies on it in long even
// streaks, and it rises a little, so that one looks into it; the floor goes down under it, so that its rim is clear of it.
#if KIND==1
// A French horn: short, and as wide as its coil.
const float RIM=320.,HALF=47.,RISES=.34; float flare(float x){ return -5.4+1.379e10/pow(max(RIM-x,0.)+397.,2.95); }
#elif KIND==2
// A trombone.
const float RIM=474.,HALF=48.,RISES=.25; float flare(float x){ return 29.9+8.803e9/pow(max(RIM-x,0.)+334.,3.); }
#elif KIND==3
// A baritone: wider all the way, and then the rim.
const float RIM=480.,HALF=59.,RISES=.25; float flare(float x){ return -183.6+849.5/pow(max(RIM-x,0.)+25.,.2); }
#elif KIND==4
// A tuba.
const float RIM=500.,HALF=77.,RISES=.27; float flare(float x){ return 21.6+35726./(max(RIM-x,0.)+118.); }
#elif KIND==5
// A saxophone: as wide as the tube that turns up, and then the rim.
const float RIM=254.,HALF=67.,RISES=.27; float flare(float x){ return 49.8+2.066e9/pow(max(RIM-x,0.)+258.,3.); }
#else
// A trumpet.
const float RIM=430.,HALF=53.,RISES=.27; float flare(float x){ return 4030./pow(max(RIM-x,0.)+50.7,.7); }
#endif
// Where the line ends it is exactly as wide as the line.
float wide(float x){ return flare(x)+(HALF-flare(0.))*(1.-clamp(x/RIM,0.,1.)); }
vec3 own(vec3 p){ p.xz=rot(TURN)*p.xz; return p; }
vec2 map(vec3 q){
  vec3 p=own(q); float low=max(wide(RIM)*cos(RISES)+12.-HALF-RIM*sin(RISES),0.); vec2 r=vec2((q.y+low*smoothstep(0.,RIM*.8,p.x))*.9,0.);
  vec3 k=p-vec3(0,HALF+1.,0); k.xy=rot(RISES)*k.xy;
  float l=length(k.yz),most=wide(RIM)+42.;
  if(k.x>-70.&&k.x<RIM+34.&&l<most){
    float x=clamp(k.x,-10.,RIM),R=wide(x),slope=(wide(x+1.)-wide(x-1.))*.5;
    float wall=abs(l-R)/sqrt(1.+slope*slope)-1.8; wall=max(wall,max(-10.-k.x,k.x-RIM));
    wall=min(wall,length(vec2(k.x-RIM,l-wide(RIM)+3.))-6.);
    r=U(r,vec2(wall*.62,1.));
#if KIND!=5
    // A thin ring where it goes on from the tube.
    r=U(r,vec2((length(vec2(max(abs(k.x+4.)-4.,0.),l-HALF))-3.)*.8,1.));
#endif
  } else r=U(r,vec2(max(max(-70.-k.x,k.x-RIM-34.),l-most)*.8+16.,1.));
  return r;
}
Mat matter(int m,vec3 p,vec3 n){ return Mat(BRASS,1.,ROUGH,0.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,2.6,-.78)+ball()*.4); c=vec3(1.,.86,.66)*2.2; far=2500.; }
