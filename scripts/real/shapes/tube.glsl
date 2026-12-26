// How a round tube shines at every slope, as a ball of it: the name is painted with it on the family's PC.
#define STEPS 160
#define EPS .001
#define NEAR .002
#define PACE .9
#define FAR 40.
#define BOUNCES 5
#define LIMIT 6.
#define DIST 20.
#define CATCH false
//+stage.glsl
// Nothing round it but the floor it lies on.
vec2 map(vec3 p){ vec2 r=vec2(length(p-vec3(0,1.02,0))-1.,1.); return U(r,vec2(p.y,0.)); }
Mat matter(int m,vec3 p,vec3 n){ return Mat(BRASS,1.,.05,0.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.15,-.78)+ball()*.2); c=vec3(1.,.86,.66)*2.2; far=30.; }
