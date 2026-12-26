// How a stuff takes the light at every slope, as a ball of it, for a line that lies there as a roll (`made/roll.ts`).
// White, to be given a color on the family's PC. KIND: 0 lacquer, 1 satin, 2 something dull.
#define STEPS 160
#define EPS .001
#define NEAR .002
#define PACE .9
#define FAR 40.
#define BOUNCES 5
#define LIMIT 6.
#define DIST 20.
#define CATCH false
const float SKY=.5;
vec3 floorOf(vec3 p){ return vec3(.20); }
// A studio: a large window at the upper left, a small one at the right, and dark walls.
vec3 env(vec3 d,bool mirror){ if(d.y<0.) return vec3(.16);
  vec3 c=vec3(.22,.21,.21)*(.5+.9*d.y); c+=vec3(1.,.97,.92)*3.2*pane(d,vec3(-.62,.95,-.80),vec3(0,1,0),vec2(.42,.34),.10);
  return c+vec3(.92,.95,1.)*1.1*pane(d,vec3(1.,.55,.5),vec3(0,1,0),vec2(.22,.5),.14); }
vec2 map(vec3 p){ return U(vec2(length(p-vec3(0,1.02,0))-1.,1.),vec2(p.y,0.)); }
Mat matter(int m,vec3 p,vec3 n){ const int k=KIND;
  if(k==0) return Mat(WHITE,0.,.05,1.,0.); if(k==1) return Mat(WHITE,0.,.24,1.,0.); return Mat(WHITE,0.,.8,.1,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.18); c=vec3(1.,.96,.90)*1.35; far=30.; }
