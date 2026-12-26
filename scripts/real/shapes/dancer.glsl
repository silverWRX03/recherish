// Somebody on the toes of one foot, turning round; five units to a centimeter. WHICH.x: 0 her, 1 him.
// WHICH.y: 0 without hair, else only the hair: 1 short, 2 medium, 3 long, 4 up. -1 only the shadow.
#define STEPS 220
#define EPS .1
#define NEAR .5
#define PACE .75
#define FAR 2600.
#define BOUNCES 5
#define LIMIT 5.
#define DIST 1400.
#define CATCH true
#define PART (WHICH.y<0?2:1)
#define ONLY (WHICH.y>0?6:0)
//+room.glsl
const float S=5.;
float tutu(vec3 p){ vec3 q=p-vec3(0,103.,0); q.xy*=rot(-.05); float l=length(q.xz),a=atan(q.z,q.x); if(l>62.||abs(q.y)>16.) return max(l-52.,abs(q.y)-9.)*.8;
  float d=1e3; for(int i=0;i<4;i++){ float f=float(i); float far=46.-f*3.2; float y=-1.5-f*1.7+l*l*.0008*(1.-f*.9)+(l/46.)*1.5*sin(a*(26.+f*3.)+f*2.)*smoothstep(12.,40.,l); d=min(d,max(abs(q.y-y)*.62-.14,l-far-1.1*sin(a*(13.+f)+f))); } return d; }
float headOf(vec3 q){ float f=length(q*vec3(1.12,.92,1.))-9.; f=smin(f,length(q-vec3(0,-6.2,2.8))-4.2,5.); return f; }
float hair(vec3 q,int how){
  float cap_=max(length(q*vec3(1.10,.94,.97)-vec3(0,.7,-.9))-9.4,-(length((q-vec3(0,-3.,10.5))*vec3(1.,.85,1.))-10.4));
  float a=atan(q.x,q.z); float wave=.35*sin(a*22.+q.y*.4)+.2*sin(a*47.);
  if(how==4) return smin(cap_,length(q-vec3(0,9.6,-4.6))-4.7,1.2)-wave*.15;
  if(how==1){ return max(cap_-.7+wave*.3,-(q.y+7.)); }
  // Down to the chin, or down the back; it swings out a little as they turn.
  float down=how==2?-11.:-34.; float t=clamp((2.-q.y)/(2.-down),0.,1.); vec3 k=q-vec3(-t*t*(how==2?1.5:7.),0.,-2.6-t*t*(how==2?1.:5.)); float R=how==2?mix(9.6,8.8,t):mix(9.4,6.2,t);
  // Round on top, one piece with the rest of the hair, and gathered to a soft end.
  float R2=R*(1.-.35*smoothstep(.72,1.,t)); float fall=length(vec3(k.x,max(q.y-1.5,0.)*1.05,k.z*1.12))-R2-wave*mix(.15,.7,t); fall=-smin(-fall,-(down-q.y+.8*sin(a*9.)),4.);
  fall=max(fall,-(length((q-vec3(0,-6.,11.5))*vec3(1.,.55,1.))-10.6));
  return smin(cap_,fall,5.);
}
vec2 map(vec3 w){
  vec2 r=vec2(w.y,0.); vec3 p=w/S; p.xz=rot(TURN)*(p.xz-vec2(0.,0.)); p.x-=1.5;
  float far=max(length(p.xz)-56.,p.y-200.); if(far>4.) return U(r,vec2(far*S,2.));
  bool him=WHICH.x==1; vec2 q2=vec2(1e3,2.);
  float skin,tights,shoe,suit; float g_=him?1.12:1.;
  vec3 hip=vec3(-6.,97.,0.),knee=vec3(-3.,55.,1.),foot=vec3(-1.5,16.,0.),toe=vec3(-1.5,2.0,1.);
  tights=limb(p,hip,knee,7.8*g_,4.9*g_,.6); tights=smin(tights,limb(p,knee,foot,4.6*g_,2.7*g_,1.3),3.);
  vec3 hip2=vec3(6.,97.,0.),knee2=vec3(41.,72.,12.),foot2=vec3(6.5,58.,6.),toe2=vec3(-1.,49.,6.5);
  float t2=limb(p,hip2,knee2,7.8*g_,4.9*g_,.6); t2=smin(t2,limb(p,knee2,foot2,4.6*g_,2.7*g_,1.3),3.); tights=min(tights,t2);
  shoe=smin(limb(p,foot,toe,2.9,2.0,.7),length((p-vec3(-1.5,15.,-1.6))*vec3(1.,.8,1.))-2.6,2.); shoe=min(shoe,limb(p,foot2,toe2,2.9,1.8,.7));
  suit=smin(length((p-vec3(0,98.,0))*vec3(1.,1.15,1.25))-12.5,length((p-vec3(0,112.,0))*vec3(him?.92:1.,.72,1.22))-(him?11.6:10.6),9.);
  suit=smin(suit,length((p-vec3(0,126.,him?0.:1.))*vec3(him?.86:1.,.95,1.32))-(him?13.6:12.2),9.);
  float sh=him?16.5:13.; skin=limb(p,vec3(0,133.,0),vec3(1.,147.,.5),him?6.2:5.2,him?4.9:3.9,0.); skin=smin(skin,limb(p,vec3(-sh,136.5,0),vec3(sh,136.5,0),him?5.4:4.4,him?5.4:4.4,0.),6.);
  vec3 q=p-vec3(2.,156.,1.5); q.xy*=rot(-.12); skin=smin(skin,headOf(q),2.5);
  // Both arms up, round as if they held a large ball: each a bent tube, thinner toward the hand.
  float arms=1e3; for(int i=0;i<2;i++){ float g=i==0?-1.:1.; vec3 a=vec3((sh+1.5)*g,136.5,0); float u=1e3; vec3 was=a; for(int k=1;k<=9;k++){ float t=float(k)/9.,o=1.-t; vec3 c1=vec3(33.*g+1.,143.,5.),c2=vec3(31.*g+1.5,180.,11.),e=vec3(3.2*g+2.,189.,10.5); vec3 now=o*o*o*a+3.*o*o*t*c1+3.*o*t*t*c2+t*t*t*e; float r0=mix(3.9,1.05,pow(t-1./9.,.85)),r1=mix(3.9,1.05,pow(t,.85)); u=min(u,cone(p,was,now,r0*g_,r1*g_)); was=now; } arms=min(arms,u); }
  if(him){ // A shirt with short, loose sleeves, down to the hips.
    float sl=1e3; for(int i=0;i<2;i++){ float g=i==0?-1.:1.; sl=min(sl,cone(p,vec3((sh)*g,136.8,0),vec3(24.5*g+.6,143.5,2.6),6.2,6.0)); }
    float body=smin(suit-1.1,smin(limb(p,vec3(-sh,136.,0),vec3(sh,136.,0),5.9,5.9,0.),sl,3.),4.); body=max(body,-(length(p-vec3(.5,146.5,1.5))-8.)); body=max(body,95.-p.y+1.2*sin(atan(p.z,p.x)*5.)); suit=body;
    q2=U(q2,vec2(tights,3.)); }
  skin=smin(skin,arms,3.5);
  q2=U(q2,vec2(tights,3.)); q2=U(q2,vec2(shoe,4.)); q2=U(q2,vec2(skin,float(SKIN))); q2=U(q2,vec2(suit-.3,him?7.:5.)); if(!him) q2=U(q2,vec2(tutu(p),7.));
  if(!him){ // The straps, over her shoulders.
    float st=max(skin-.5,abs(abs(p.x)-8.)-1.); st=max(st,max(122.-p.y,p.y-146.)); q2=U(q2,vec2(st,5.)); }
  if(WHICH.y>0) q2=U(q2,vec2(hair(q,WHICH.y),6.));
  return U(r,vec2(q2.x*S,q2.y));
}
Mat matter(int m,vec3 p,vec3 n){
  if(m==SKIN) return Mat(WHITE,0.,.40,.5,0.);
  bool him=WHICH.x==1;
  if(m==3) return Mat(him?vec3(.035,.035,.050):vec3(.82,.64,.60),0.,.45,.4,0.);
  if(m==4) return Mat(him?vec3(.03,.03,.035):vec3(.82,.42,.46),0.,him?.3:.16,him?.6:1.,0.);
  if(m==5) return Mat(vec3(.50,.09,.19),0.,.24,1.,0.);
  if(m==6){ vec3 q=p/S; q.xz=rot(TURN)*q.xz; float a=atan(q.z-1.,q.x-3.5); return Mat(WHITE*(.62+.55*vn(vec2(a*30.,q.y*.18))),0.,.30,1.,0.); }
  return Mat(him?vec3(.50,.09,.19):vec3(.90,.52,.60),0.,.5,.3,him?.2:.85);
}
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,1.05,-.12)+ball()*.16); c=vec3(1.,.94,.86)*1.7; far=2400.; }
