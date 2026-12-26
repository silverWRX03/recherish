// A drawing of a sheet's as a solid thing (`solid.ts`): how high it stands, and what it is of, are looked up in a grid.
// It lies on the floor and is seen from above; or, where STANDS, it is seen from the front and nothing is behind it.
// TIP is what it turns about, which way it looks, and whether it throws no shadow here: the app throws that of a runner.
uniform sampler2D GRID,OF; uniform vec4 AT; uniform vec4 TIP; uniform bool STANDS; uniform int ONLY;
const float FAR=1e5;
// Where a place of the picture is on the thing, which is turned about its tip and may look the other way.
vec2 own(vec2 p){ vec2 q=rot(TURN)*(p-TIP.xy); q.x*=TIP.z; return q+TIP.xy; }
float high(vec2 p){ vec2 q=(own(p)-AT.xy)*AT.z/vec2(textureSize(GRID,0)); if(min(q.x,q.y)<=0.||max(q.x,q.y)>=1.) return 0.; return textureLod(GRID,q,0.).x; }
int which(vec2 p){ ivec2 q=ivec2(floor((own(p)-AT.xy)*AT.z)); ivec2 z=textureSize(GRID,0); if(min(q.x,q.y)<0||q.x>=z.x||q.y>=z.y) return 0; return int(texelFetch(GRID,q,0).y+.5); }
vec4 of(int m,int k){ return texelFetch(OF,ivec2(k,m-1),0); }
vec3 leans(vec2 p){ float e=.75/AT.z; return normalize(vec3(high(p-vec2(e,0))-high(p+vec2(e,0)),2.*e,high(p-vec2(0,e))-high(p+vec2(0,e)))); }
// 0 nothing, -1 the floor, else a piece.
int march(vec3 ro,vec3 rd,out vec3 at){
  float dt=1.1/AT.z,t=dt*(.4+rnd()),was=0.;
  for(int i=0;i<110;i++){ vec3 q=ro+rd*t; if(q.y>AT.w&&rd.y>=0.) return 0; if(q.y<=0.&&!STANDS){ at=ro+rd*(-ro.y/rd.y); return -1; }
    if(q.y<high(q.xz)){ float a=was,b=t; for(int k=0;k<5;k++){ float c=(a+b)*.5; vec3 z=ro+rd*c; if(z.y<high(z.xz)) b=c; else a=c; } vec3 z=ro+rd*b; int m=which(z.xz); if(m>0){ at=ro+rd*a; return m; } }
    was=t; dt*=1.055; t+=dt; if(q.y<-AT.w) return 0; }
  return 0; }
// How a stuff's skin stands out, in steps of its own size; and how its color changes.
float skin(int kind,vec2 p,float size,float way){
  vec2 q=rot(way*PI/180.)*p/size;
  if(kind==1){ return fbm(vec2(q.x*.35,q.y*9.))*.6; }
  if(kind==2){ vec2 c=q*PI; return max(sin(c.x)*.5+.5,.0)*step(0.,sin(c.x*.5+floor(q.y)*PI*.5))+(sin(c.y)*.5+.5)*.6; }
  if(kind==3){ vec2 i=floor(q),f=fract(q); float d=1.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 o=vec2(x,y); vec2 r=o+h3(i+o).xy-f; d=min(d,dot(r,r)); } return .6-sqrt(d)*.9+fbm(q*2.)*.2; }
  if(kind==4){ return vn(vec2(q.x*.04,q.y*2.)); }
  if(kind==5){ return fbm(q*2.)+.5*vn(q*vec2(6.,1.3)); }
  if(kind==7){ return vn(q*3.); }
  if(kind==8){ return vn(vec2(q.x*2.,q.y*.16))+.5*vn(vec2(q.x*5.,q.y*.2)); }
  if(kind==9){ vec2 c=vec2(q.x,q.y+abs(fract(q.x)-.5)); return sin(fract(c.y)*PI)*(1.-pow(abs(fract(q.x*2.)-.5)*2.,3.)); }
  if(kind==10){ return sin((q.x+q.y*.6)*2.*PI)*.5; }
  return 0.; }
vec3 lampOf(out vec3 c){
#if PLACE==0
  c=vec3(1.,.86,.66)*2.2; return normalize(vec3(-.62,1.15,-.78)+ball()*.2);
#elif PLACE==1
  c=vec3(1.,.94,.86)*1.7; return normalize(vec3(-.62,1.05,-.62)+ball()*.18);
#else
  c=vec3(1.,.92,.78)*2.5; return normalize(SUN+ball()*.05);
#endif
}
// For somebody who stands, up is up the picture, and we are where up was.
vec3 around(vec3 d,bool mirror){ return env(STANDS?normalize(vec3(d.x,-d.z+.12,d.y)):d,mirror); }
float dark(vec3 p){ vec3 up=vec3(0,1,0),c,at; vec3 l=lampOf(c); float sun=dot(c,vec3(.33))*max(l.y,0.),got=0.; p.y=.01;
  if(march(p,l,at)<=0) got+=sun; vec3 d=hemi(up); if(march(p,d,at)<=0) got+=SKY; return 1.-got/(sun+SKY); }
void main(){
  s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(F)*26699u; pcg(); s^=uint(F)*7919u; pcg();
  vec2 q=(gl_FragCoord.xy+vec2(rnd(),rnd()))/R; vec2 at=vec2(BOX.x+q.x*BOX.z,BOX.y+(1.-q.y)*BOX.w);
  vec3 L=vec3(0),T=vec3(1),mask=vec3(0),rd=vec3(0,-1,0),p; vec4 guide=vec4(0); float cover=0.,shade=0.; int m=which(at);
  if(m==0||(ONLY>0&&int(of(m,2).w+.5)!=ONLY)){ if(m==0&&TIP.w<.5) shade=dark(vec3(at.x,0,at.y)); o0=vec4(0); o1=vec4(0,0,0,shade); o2=vec4(0); return; }
  p=vec3(at.x,high(at),at.y); cover=1.;
  bool mirror=true;
  for(int b=0;b<5;b++){
    vec3 n; Mat a; vec3 glow=vec3(0);
    if(m<0){ n=vec3(0,1,0); a=Mat(floorOf(p),0.,.3,.3,0.); }
    else {
      vec4 c=of(m,0),r=of(m,1),k=of(m,2),x=of(m,3); int role=int(k.w+.5); n=leans(p.xz); vec2 o=own(p.xz); int kind=int(r.w+.5);
      a=Mat(c.rgb,c.a,r.x,r.y,r.z);
      if(role>0) a.c=WHITE*c.r;
      if(kind>0){ vec2 e=vec2(max(k.x*.06,.5/AT.z),0); float d=k.y*k.x*(kind==1||kind==4?.25:.12);
        vec2 way=vec2(skin(kind,o+e,k.x,k.z)-skin(kind,o-e,k.x,k.z),skin(kind,o+e.yx,k.x,k.z)-skin(kind,o-e.yx,k.x,k.z))/(2.*e.x)*d; way.x*=TIP.z; way=way*rot(TURN);
        if(kind==6){ vec2 w=o-x.yz; float g=sin(length(w)*2.*PI/k.x)+.5*sin(length(w)*2.*PI/k.x*.37); vec2 z=normalize(w+1e-4)*g*k.y; z.x*=TIP.z; way=z*rot(TURN); }
        n=normalize(n-vec3(way.x,0,way.y));
        if(kind==1){ vec2 g=rot(k.z*PI/180.)*o/k.x; float v=fbm(vec2(g.x*.22,g.y*3.2)); float fine=vn(vec2(g.x*.5,g.y*26.)); a.c*=mix(vec3(1),mix(vec3(.50,.40,.32),vec3(1.32,1.28,1.22),smoothstep(.22,.74,v))*(.86+.28*fine),x.w); }
        if(kind==8) a.c*=.62+.7*skin(kind,o,k.x,k.z)*.7;
        if(kind==5||kind==2||kind==9) a.c*=.86+.28*fbm(o/k.x*.7); }
      if(b==0){ if(role>0&&role<4) mask[role-1]=1.; guide=vec4(n,float(m)+(role>0?.0:.0)); }
      if(x.x>0.) glow=c.rgb*x.x;
    }
    L+=T*glow;
    float ndv=max(dot(n,-rd),0.); float f0=mix(.04,.05,a.coat); float f=f0+(1.-f0)*pow(1.-ndv,5.); int to; vec3 next;
    vec3 from=p+n*(.6/AT.z)+vec3(0,.12/AT.z,0);
    if(a.metal>.5||(a.coat>0.&&rnd()<f*a.coat)){
      if(a.metal>.5) T*=a.c+(1.-a.c)*pow(1.-ndv,5.);
      vec3 d=normalize(reflect(rd,n)+ball()*a.rough); if(dot(d,n)<0.) d=reflect(d,n); rd=d; mirror=true;
    } else {
      T*=a.c; vec3 lc,x; vec3 l=lampOf(lc); float nl=dot(n,l); float g=max(nl,0.); if(a.thin>0.) g=mix(g,abs(nl)*.75+.12,a.thin);
      if(g>0.&&march(from,l,x)<=0) L+=T*lc*g;
      rd=hemi(n); mirror=false; }
    to=march(from,rd,next); if(to==0){ L+=T*around(rd,mirror); break; } m=to; p=next;
    if(b>1){ float k=max(T.r,max(T.g,T.b)); if(rnd()>k) break; T/=k; }
  }
  o0=vec4(min(L,vec3(6.)),cover); o1=vec4(mask,shade); o2=guide;
}
