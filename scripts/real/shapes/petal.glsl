// A rose petal lying on the floor, a little curled.
#define STEPS 200
#define EPS .04
#define NEAR .2
#define PACE .6
#define FAR 900.
#define BOUNCES 5
#define LIMIT 5.
#define DIST 300.
#define CATCH true
//+room.glsl
vec2 map(vec3 p){ vec3 q=p; q.x+=4.; float l=length(q.xz*vec2(1.,1.25)); float high=2.+l*l*.0052*smoothstep(-10.,40.,q.x+abs(q.z)*.6)+q.z*q.z*.006+1.8*sin(q.z*.11+q.x*.06); float edge=length(vec2(q.x-6.,q.z*1.22))-(46.-9.*smoothstep(0.,-50.,q.x)*1.); edge=max(edge,-(length(vec2(q.x-62.,q.z))-12.));
  edge=max(edge,abs(q.z)-(q.x+54.)*.95); return U(vec2(p.y,0.),vec2(max(abs(p.y-high)*.8-.5,edge*.8),1.)); }
Mat matter(int m,vec3 p,vec3 n){ float k=smoothstep(-50.,45.,p.x+4.*sin(p.z*.5)); vec3 c=mix(vec3(.60,.10,.20),vec3(.80,.33,.42),k)*(.93+.1*fbm(vec2(p.x*.03,atan(p.z,p.x+70.)*30.))); return Mat(c,0.,.5,.3,.7); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.78)+ball()*.12); c=vec3(1.,.94,.86)*1.5; far=800.; }
