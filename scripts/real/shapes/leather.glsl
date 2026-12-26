// The light on a leather ball, for one that rolls: its markings turn under it (`runner.ts`), so it is all white here.
#define STEPS 160
#define EPS .0006
#define NEAR .004
#define PACE .8
#define FAR 40.
#define BOUNCES 5
#define LIMIT 9.
#define DIST 20.
#define CATCH false
//+day.glsl
vec3 floorOf(vec3 p){ return GRASS; }
vec2 map(vec3 p){ vec3 q=p-vec3(0,1.,0); float l=length(q); float d=l-1.; if(d<.05){ vec3 n=q/l; d+=.0016*(fbm(n.xz*34.+n.y*30.)-.5); } return U(vec2(d,1.),vec2(p.y,0.)); }
Mat matter(int m,vec3 p,vec3 n){ return Mat(WHITE,0.,.20,1.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(SUN+ball()*.03); c=vec3(1.,.92,.78)*2.5; far=30.; }
