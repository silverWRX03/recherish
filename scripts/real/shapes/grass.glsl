// Short grass seen from above, as a tile without a seam: every blade begins again SIDE further on.
#define STEPS 170
#define EPS .1
#define NEAR .3
#define PACE .62
#define FAR 400.
#define BOUNCES 5
#define LIMIT 4.
#define DIST 60.
#define CATCH false
//+day.glsl
const float SIDE=1200.;
// It lies the way it was mown.
const vec2 MOWN=vec2(5.,17.);
vec3 floorOf(vec3 p){ return WHICH.x==1?vec3(.42,.44,.36):vec3(.075,.13,.028); }
// Four layers of blades. `who`: which green, how far up the blade, how dry.
float lawn(vec3 p,out vec3 who){
  who=vec3(0); if(p.y>31.) return p.y-29.;
  float d=5.; float u=clamp(p.y/28.,0.,1.); vec2 flat_=p.xz-MOWN*u*u;
  for(int l=0;l<4;l++){
    float cells=l==0?120.:l==1?150.:l==2?100.:133.,w=SIDE/cells; vec2 off=vec2(3.7,5.1)*float(l); vec2 q=(flat_+off)/w; vec2 i=floor(q-.5);
    for(int k=0;k<4;k++){
      vec2 c=i+vec2(k&1,k>>1); vec2 id=mod(c,cells); vec3 h=h3(id+float(l)*131.7),g=h3(id*1.31+7.7+float(l)*57.);
      vec2 home=(c+.5+(h.xy-.5)*.8)*w-off; float tall=15.+13.*h.z; float y=clamp(p.y/tall,0.,1.);
      vec2 way=(g.xy-.5)*11.; vec2 e=flat_-home-way*y*y; float a=(h.y-.5)*2.4; vec2 t=vec2(cos(a),sin(a));
      float wide=2.3*(1.-pow(y,3.))+.2; vec2 b=vec2(abs(dot(e,t))-wide,abs(dot(e,vec2(-t.y,t.x)))-.5);
      float v=length(max(b,0.))+min(max(b.x,b.y),0.); v=p.y>tall?length(vec2(max(v,0.),p.y-tall)):v;
      if(v<d){ d=v; who=vec3(h.x,y,g.y); }
    }
  }
  return d;
}
vec2 map(vec3 p){ vec3 w; return U(vec2(p.y,0.),vec2(lawn(p,w),1.)); }
Mat matter(int m,vec3 p,vec3 n){
  vec3 w; lawn(p,w); vec3 c=mix(vec3(.085,.19,.024),vec3(.15,.29,.045),w.x); c*=mix(.72,1.12,smoothstep(.05,.95,w.y)); c=mix(c,vec3(.30,.33,.11),smoothstep(.95,1.,w.z)*.5);
  // With the white the field is marked with.
  if(WHICH.x==1) c=mix(c,vec3(.84,.85,.80),smoothstep(-.1,.3,w.y+.2*(w.x-.5)));
  return Mat(c,0.,.5,.25,.6);
}
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(SUN+ball()*.05); c=vec3(1.,.93,.78)*2.3; far=140.; }
