// Follows the light. A scene has given: map, matter, env, lamp, floorOf, and STEPS EPS NEAR PACE FAR BOUNCES LIMIT DIST CATCH.
#ifndef ONLY
#define ONLY 0
#endif
// 0: a thing with its shadow. 1: without it. 2: only the shadow, also where the thing hides it.
#ifndef PART
#define PART 0
#endif
vec3 normal(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
float march(vec3 ro,vec3 rd,float far,out int m){ float t=0.; m=-1; for(int i=0;i<STEPS;i++){ vec2 h=map(ro+rd*t); if(h.x<EPS){ m=int(h.y+.5); return t; } t+=h.x*PACE; if(t>far) break; } return far; }
// How much of the light that falls on the floor is kept from it, 0..1.
float shade(vec3 p){
  vec3 up=vec3(0,1,0),l,c; float far; int q; lamp(p,l,c,far); float sun=dot(c,vec3(.33))*max(l.y,0.); float got=0.;
  march(p+up*EPS*6.,l,far,q); if(q<0||q==0) got+=sun;
  vec3 d=hemi(up); march(p+up*EPS*6.,d,FAR,q); float sky=SKY; if(q<0||q==0) got+=sky;
  return 1.-got/(sun+sky);
}
vec3 trace(vec3 ro,vec3 rd,out float cover,out float dark,out vec3 mask,out vec4 guide){
  vec3 L=vec3(0),T=vec3(1); bool mirror=true; cover=0.; dark=0.; mask=vec3(0); guide=vec4(0);
  if(PART==2){ dark=shade(ro-rd*ro.y/rd.y); return vec3(0); }
  for(int b=0;b<BOUNCES;b++){
    int m; float t=march(ro,rd,FAR,m);
    if(m<0){ if(b>0) L+=T*env(rd,mirror); break; }
    vec3 p=ro+rd*t;
    if(b==0){ if(m==0&&CATCH){ if(PART==0) dark=shade(p); return vec3(0); } if(ONLY>0&&m!=ONLY) return vec3(0); cover=1.; if(m>=SKIN&&m<=SECOND) mask[m-SKIN]=1.; }
    vec3 n=normal(p,NEAR); if(dot(n,rd)>0.) n=-n;
    if(b==0) guide=vec4(n,float(m));
    Mat a; if(m==0) a=Mat(floorOf(p),0.,.3,.5,0.); else a=matter(m,p,n);
    float f0=a.metal>.5?1.:mix(.04,.05,a.coat); float f=f0+(1.-f0)*pow(1.-max(dot(n,-rd),0.),5.);
    if(a.metal>.5){ vec3 F0=a.c; T*=F0+(1.-F0)*pow(1.-max(dot(n,-rd),0.),5.);
      rd=normalize(reflect(rd,n)+ball()*a.rough); if(dot(rd,n)<0.) rd=reflect(rd,n); mirror=true; ro=p+n*EPS*3.; continue; }
    if(a.coat>0.&&rnd()<f*a.coat){ rd=normalize(reflect(rd,n)+ball()*a.rough); if(dot(rd,n)<0.) rd=reflect(rd,n); mirror=true; ro=p+n*EPS*3.; continue; }
    T*=a.c;
    vec3 l,lc; float far; lamp(p,l,lc,far);
    float nl=dot(n,l); float g=max(nl,0.); if(a.thin>0.) g=mix(g,abs(nl)*.75+.12,a.thin);
    if(g>0.){ int q; vec3 from=p+n*EPS*3.*(nl>0.?1.:-1.); march(from,l,far,q); if(q<0) L+=T*lc*g; }
    rd=hemi(a.thin>0.&&rnd()<.4*a.thin?-n:n); mirror=false; ro=p+(dot(rd,n)>0.?n:-n)*EPS*3.;
    if(b>1){ float k=max(T.r,max(T.g,T.b)); if(rnd()>k) break; T/=k; }
  }
  return min(L,vec3(LIMIT));
}
void main(){
  s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(F)*26699u; pcg(); s^=uint(F)*7919u; pcg();
  // Dots go up in a picture of the graphics card, and down in ours.
  vec2 q=(gl_FragCoord.xy+vec2(rnd(),rnd()))/R; vec2 at=vec2(BOX.x+q.x*BOX.z,BOX.y+(1.-q.y)*BOX.w);
  vec3 ro=CAM[0]*at.x-CAM[1]*at.y+CAM[2]*DIST; float cover,dark; vec3 mask; vec4 guide;
  vec3 c=trace(ro,-CAM[2],cover,dark,mask,guide);
  o0=vec4(c,cover); o1=vec4(mask,dark); o2=guide;
}
