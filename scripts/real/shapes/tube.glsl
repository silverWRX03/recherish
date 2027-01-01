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
// The hall is warm and its floor is brown: silver would be gold in there. It hangs in the same hall by cooler light.
#define COOLER (WHICH.x==1?.85:0.)
//+stage.glsl
// Nothing round it but the floor it lies on.
vec2 map(vec3 p){ vec2 r=vec2(length(p-vec3(0,1.02,0))-1.,1.); return U(r,vec2(p.y,0.)); }
// WHICH.x: 0 brass, 1 silver, 2 copper.
Mat matter(int m,vec3 p,vec3 n){ return Mat(WHICH.x==1?vec3(.93,.94,.95):WHICH.x==2?vec3(.95,.56,.40):BRASS,1.,.05,0.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.15,-.78)+ball()*.2); c=cooler(vec3(1.,.86,.66))*2.2; far=30.; }
