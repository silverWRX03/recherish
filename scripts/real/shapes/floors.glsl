// Floors of wood that aren't planks, each a tile without a seam: WHICH.x 0 herringbone, 1 parquet, 2 the black platforms
// a band brings along. They are laid as `floors.ts` in the keepsake lays them, and get their own wood's color there.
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
vec3 env(vec3 d,bool mirror){ return vec3(.42,.40,.38)+vec3(1.,.95,.88)*1.4*pane(d,vec3(-.62,1.6,-.78),vec3(0,1,0),vec2(.5,.35),.3); }
// How far the nearest gap is; which board it is; and how far along and across that board.
float board(vec2 p,out vec2 id,out vec2 at){
  if(WHICH.x==0){ const float W=150.,N=4.; vec2 q=vec2(p.x+p.y,p.y-p.x)*.70710678/W; float i=floor(q.x),j=floor(q.y),d=mod(i-j,2.*N);
    bool lies=d<N; float from=lies?i-d:j-(2.*N-1.-d); float m=floor((lies?from-j:i-from-2.*N+1.)/(2.*N)+.5);
    id=vec2(mod((lies?j:from)+m*N,8.)+(lies?0.:20.),mod(m,2.)); at=(lies?vec2(q.x-from,q.y-j):vec2(q.y-from,1.-(q.x-i)))*W;
    return min(min(at.x,N*W-at.x),min(at.y,W-at.y)); }
  if(WHICH.x==1){ const float S=450.,W=112.5; vec2 c=floor(p/S),f=p-c*S; at=mod(c.x+c.y,2.)>.5?vec2(f.y,S-f.x):f; float k=min(3.,floor(at.y/W)); at.y-=k*W;
    id=vec2(mod(c.x,4.)*4.+k,mod(c.y,4.)); return min(min(at.x,S-at.x),min(at.y,W-at.y)); }
  const vec2 D=vec2(1800.,900.); vec2 c=floor(p/D); at=p-c*D; id=vec2(0.,mod(c.y,2.)); return min(min(at.x,D.x-at.x),min(at.y,D.y-at.y)); }
float fine(vec2 u){ return fbmt(vec2(u.x/60.,u.y/3.125),vec2(64.,512.)); }
float rings(vec2 u,vec3 h){ float bend=fbmt(vec2(u.x/200.,u.y/75.),vec2(64.,64.)); return fbmt(vec2(u.x/300.,u.y/12.5+bend*6.+h.z*31.),vec2(64.,512.)); }
bool rim(float e){ return WHICH.x==2&&e>3.&&e<17.; }
// Paint that was rolled on, over and over.
float rolled(vec2 p){ return fbmt(p/15.,vec2(120.)); }
vec2 map(vec3 p){ if(p.y>6.) return vec2(p.y-5.,1.); vec2 id,at; float e=board(p.xz,id,at);
  if(WHICH.x==2) return vec2(p.y+3.4*exp(-e*e/5.)-(rim(e)?1.1:0.)-rolled(p.xz)*.5*step(17.,e),rim(e)?2.:1.);
  vec3 h=h3(id+9.); return vec2(p.y+2.*exp(-e*e/2.6)+(fine(at+h.xy*900.)-.5)*.2+h.y*.45+(at.x/500.-.5)*(h.x-.5)*.5,1.); }
vec3 floorOf(vec3 p){ return vec3(.1); }
Mat matter(int m,vec3 p,vec3 n){
  vec2 id,at; float e=board(p.xz,id,at); vec3 h=h3(id+2.);
  if(WHICH.x==2){ if(m==2) return Mat(vec3(.52,.53,.56)*(.86+.2*rolled(p.xz*2.)),1.,.34,1.,0.);
    float worn=smoothstep(.60,.74,fbmt(p.xz/vec2(150.,75.),vec2(12.,24.)))*smoothstep(.5,.72,rolled(p.xz)); return Mat(mix(vec3(.030,.030,.034),vec3(.075,.070,.066),worn*.6)*(.9+.2*h.x),0.,.42,.7,0.); }
  vec2 u=at+h.xy*vec2(900.,700.); float g=rings(u,h),f=fine(u);
  vec3 c=mix(vec3(.105,.052,.026),vec3(.225,.122,.062),smoothstep(.16,.84,g*.62+f*.38))*(.70+.62*h.x);
  float pores=smoothstep(.60,.78,fbmt(vec2(u.x/48.,u.y/1.5),vec2(64.,1024.))); c*=1.-.36*pores;
  c*=mix(.2,1.,smoothstep(.4,2.4,e)); return Mat(c,0.,.15+.16*f,1.,0.);
}
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.25); c=vec3(1.,.93,.84)*1.9; far=200.; }
