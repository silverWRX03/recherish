#version 300 es
// What every shape is built from. Lengths are the picture's own units: x to the right, z down the picture, y up from the floor.
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 R; uniform vec4 BOX; uniform mat3 CAM; uniform int F; uniform float TURN; uniform ivec4 WHICH;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
const float PI=3.14159265;
uint s;
uint pcg(){ s=s*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float rnd(){ return float(pcg())/4294967296.0; }
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
// The same, but it begins again every `per` steps: for a tile without a seam.
float vnt(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float fbm(vec2 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(p); p=p*2.03+17.1; a*=.5; } return r; }
float fbmt(vec2 p,vec2 per){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vnt(p,per); p=p*2.; per*=2.; a*=.5; } return r; }
mat2 rot(float a){ float c=cos(a),d=sin(a); return mat2(c,-d,d,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
float cone(vec3 p,vec3 a,vec3 b,float r,float t){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(r,t,h); }
float limb(vec3 p,vec3 a,vec3 b,float r,float t,float belly){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(r,t,h)-belly*sin(h*PI)*sin(h*PI); }
float cyl(vec3 p,float r,float h){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
float rcyl(vec3 p,float r,float h,float e){ return cyl(p,r-e,h-e)-e; }
float box(vec3 p,vec3 b,float e){ vec3 q=abs(p)-b+e; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-e; }
// Half a ring, on the side where x is more than nothing.
float bow(vec3 p,float g,float r){ return p.x>0.? length(vec2(length(p.xy)-g,p.z))-r : length(vec3(p.x,abs(p.y)-g,p.z))-r; }
// Its color, whether it is of metal, how rough, how much it is varnished, how much light comes through it.
struct Mat{ vec3 c; float metal; float rough; float coat; float thin; };
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }
vec3 hemi(vec3 n){ float a=6.2831853*rnd(),z=2.*rnd()-1.; return normalize(n+vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z)*.999); }
vec3 ball(){ float a=6.2831853*rnd(),z=2.*rnd()-1.; return vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z)*pow(rnd(),.3333); }
float pane(vec3 d,vec3 at,vec3 up,vec2 half_,float soft){ vec3 z=normalize(at); vec3 x=normalize(cross(up,z)),y=cross(z,x); float k=dot(d,z); if(k<=0.) return 0.; vec2 q=abs(vec2(dot(d,x),dot(d,y))/k)-half_; return smoothstep(soft,-soft,max(q.x,q.y)); }
// The light comes from the upper left of the picture, as in every other style (`made/coats.ts`, TOWARD).
const vec2 TOWARD=vec2(-.62,-.78);
// A shape of this number is somebody's own color: skin, the team's first, the team's second. It is left white here.
const int SKIN=11,FIRST=12,SECOND=13;
const vec3 WHITE=vec3(.60);
