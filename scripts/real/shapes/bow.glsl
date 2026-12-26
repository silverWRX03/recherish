// The bow the ribbon ends in, of satin, lying on the floor: two loops, two tails and the knot, which is at 0,0.
#define STEPS 300
#define EPS .08
#define NEAR .4
#define PACE .55
#define FAR 2500.
#define BOUNCES 5
#define LIMIT 5.
#define DIST 700.
#define CATCH true
//+room.glsl
// One loop, along x: a band that goes out, turns over and comes back, wide at its end and gathered at the knot.
float loop_(vec3 p,float phase){
  p.x+=52.*pow(abs(p.z)/118.,2.2)*smoothstep(60.,330.,p.x); float L=400.; float t=clamp(p.x/L,0.,1.); float wide=mix(20.,118.,pow(sin(min(t*1.75,1.5708)),1.3)); float high=6.+74.*pow(sin(clamp(t*1.02,0.,1.)*PI),.8)+16.*t;
  float fold=(5.*sin(p.z*.085*(1.35-t)+phase)+2.5*sin(p.z*.19+phase*2.))*smoothstep(.02,.35,t)*(1.-.4*t);
  // Seen from the side it is a drop; the band is its skin.
  float mid=high*.55+8.; float across=(p.y-mid-fold*sign(p.y-mid)*.7)/(high*.5+4.); float out_=(p.x-L*.5)/(L*.5+3.*sin(p.z*.06+phase));
  float d=(sqrt(across*across+pow(abs(out_),2.6))-1.)*min(high*.5+4.,60.); d=abs(d)-1.6; float edge=abs(p.z+6.*sin(p.x*.012+phase))-wide; return max(d*.62,edge*.8); }
float tail(vec3 p,float L,float phase){
  float t=clamp(p.x/L,0.,1.); float wide=mix(17.,62.,smoothstep(0.,.55,t)); float y=5.+9.*(1.+sin(p.x*.026+phase))*smoothstep(0.,.25,t)+4.*sin(p.z*.10+phase+p.x*.008)*smoothstep(1.,.2,t)+18.*(1.-smoothstep(0.,.25,t)); float z=p.z-16.*sin(p.x*.0085+phase);
  float d=abs(p.y-y)*.7-1.6; float edge=abs(z)-wide; float ends=p.x-L+abs(z)*.75; return max(d,max(max(edge*.8,ends*.7),-p.x)); }
vec2 map(vec3 p){
  vec2 r=vec2(p.y,0.); vec3 q=p; float d=1e3;
  q=p; q.xz=rot(.62)*q.xz; d=min(d,loop_(q,.4)); q=p; q.xz=rot(-.62)*q.xz; d=min(d,loop_(q,2.1));
  q=p; q.xz=rot(1.42)*q.xz; d=min(d,tail(q,430.,.6)); q=p; q.xz=rot(2.12)*q.xz; d=min(d,tail(q,350.,2.4));
  // The knot, gathered.
  q=p-vec3(8.,34.,0.); float ridge=2.6*sin(q.z*.32+.5*sin(q.x*.08)); float k=(length(q/vec3(44.+ridge,34.,54.))-1.)*34.; d=min(d,k*.7);
  return U(r,vec2(d,1.)); }
const vec3 ROSE=vec3(.57,.058,.138);
Mat matter(int m,vec3 p,vec3 n){ return Mat(ROSE,0.,.24,1.,.18); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.16); c=vec3(1.,.94,.86)*1.7; far=2000.; }
