// How satin shines at every slope, as a ball of it: the name is painted with it on the family's PC.
#define STEPS 160
#define EPS .001
#define NEAR .002
#define PACE .9
#define FAR 40.
#define BOUNCES 5
#define LIMIT 5.
#define DIST 20.
#define CATCH false
//+room.glsl
vec2 map(vec3 p){ return U(vec2(length(p-vec3(0,1.02,0))-1.,1.),vec2(p.y,0.)); }
Mat matter(int m,vec3 p,vec3 n){ return Mat(vec3(.57,.058,.138),0.,.24,1.,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.16); c=vec3(1.,.94,.86)*1.7; far=30.; }
