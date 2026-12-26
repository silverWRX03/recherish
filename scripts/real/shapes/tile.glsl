// Grounds seen from above, each a tile without a seam, 1200 each way. They come out white or gray and get the color of the
// place on the family's PC. KIND: 0 a carpet, 1 a hard court, 2 raked clay, 3 a running track, 4 paper, 5 ice,
// 6 water, 7 a gym's narrow boards, 8 a woven mat, 9 a wrestling mat, 10 a chessboard in its own two woods, 11 a board to
// write on in chalk, as it is wiped.
#define STEPS 110
#define EPS .04
#define NEAR .4
#define PACE .7
#define FAR 400.
#define BOUNCES 3
#define LIMIT 4.
#define DIST 60.
#define CATCH false
const float SKY=.9; const float SIDE=1200.;
vec3 env(vec3 d,bool mirror){ return vec3(.62)+vec3(1.,.97,.92)*1.5*pane(d,vec3(-.62,1.6,-.78),vec3(0,1,0),vec2(.5,.35),.35); }
float noise(vec2 p,float size){ return vnt(p/size,vec2(SIDE/size)); }
float cloud(vec2 p,float size){ return fbmt(p/size,vec2(SIDE/size)); }
// The nearest grain of a heap of them: how far off its middle, and which.
float grains(vec2 p,float size,float mess,out vec2 id){ vec2 q=p/size,i=floor(q),f=q-i; float per=SIDE/size,d=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 o=vec2(x,y),k=mod(i+o,per); vec2 r=o+.5+(h3(k+size).xy-.5)*mess-f; float e=dot(r,r); if(e<d){ d=e; id=k; } } return sqrt(d); }
// Lines that skates left: bows of large circles.
float cuts(vec2 p){ float best=0.; for(int l=0;l<5;l++){ float w=l<2?600.:300.; vec2 q=p/w+float(l)*.37,i=floor(q); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 k=mod(i+vec2(x,y),SIDE/w); vec3 h=h3(k+float(l)*31.),g=h3(k+float(l)*31.+91.); vec2 c=(i+vec2(x,y)+h.xy-float(l)*.37)*w; float a=h.z*6.2832; vec2 t=vec2(cos(a),sin(a)); vec2 r=p-c; float along=dot(r,t),big=mix(300.,1600.,g.x),long_=w*.62*mix(.4,1.,g.y); float off=dot(r,vec2(-t.y,t.x))-along*along/(2.*big); float k2=smoothstep(1.,.75,abs(along)/long_); best=max(best,k2*smoothstep(1.5,.2,abs(off))*mix(.25,1.,g.z)); } } return best; }
float weave(vec2 p,float size){ vec2 q=p/size; float a=pow(abs(sin(q.x*PI)),.6),b=pow(abs(sin(q.y*PI)),.6); bool over=mod(floor(q.x)+floor(q.y),2.)<.5; return over?a*(.55+.45*b):b*(.55+.45*a); }
float strip(vec2 q,out vec2 id){ const float W=48.,L=600.; float row=floor(q.y/W); float x=q.x+h1(vec2(mod(row,SIDE/W),5.))*SIDE; float k=floor(x/L); id=vec2(mod(row,SIDE/W),mod(k,SIDE/L)); float a=min(fract(q.y/W),1.-fract(q.y/W))*W,b=min(fract(x/L),1.-fract(x/L))*L; return min(a,b); }
// The bright lines that waves draw on the floor of a pool.
float net(vec2 p,float size){ vec2 q=p+(vec2(cloud(p,150.),cloud(p+vec2(400.,150.),150.))-.5)*150.; vec2 id; vec2 u=q/size,i=floor(u),f=u-i; float per=SIDE/size,a=9.,b=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 o=vec2(x,y); vec2 r=o+.5+(h3(mod(i+o,per)+size).xy-.5)*.9-f; float e=length(r); if(e<a){ b=a; a=e; } else b=min(b,e); } return b-a; }
// A square of the chessboard: how far it is to its edge, and which.
float square(vec2 q,out vec2 id){ const float S=600.; id=mod(floor(q/S),2.); vec2 f=min(fract(q/S),1.-fract(q/S))*S; return min(f.x,f.y); }
// Wide strokes of a sponge, one over the other.
float wiped(vec2 p){ vec2 w=p+(vec2(cloud(p,300.),cloud(p+vec2(170.,410.),300.))-.5)*90.; return .7*fbmt(w/vec2(600.,37.5),vec2(2.,32.))+.3*cloud(p,300.); }
float up(vec2 p){
  vec2 id; const int k=KIND;
  if(k==0){ float d=grains(p,6.,.9,id); return (1.-d)*2.6*(.6+.8*h1(id+3.))+cloud(p,150.)*2.; }
  if(k==1){ return cloud(p,12.)*1.7+noise(p,3.)*.9; }
  if(k==2){ float d=grains(p,24.,1.,id); float r=h1(id+9.); float stone=r>.80?max(0.,(r-.72)*.9-d)*9.:0.; return cloud(p,100.)*7.+cloud(p,12.)*3.4+noise(p,3.)*1.5+stone*1.3+sin((p.y+cloud(p,200.)*60.)*2.*PI/30.)*.45*cloud(p,150.); }
  if(k==3){ float d=grains(p,8.,.9,id); return (1.-d)*2.8*(.6+.7*h1(id+5.))+cloud(p,75.)*1.; }
  if(k==4){ return cloud(p,15.)*3.2+noise(p*vec2(1.,3.),3.)*.3; }
  if(k==5){ return cloud(p,300.)*1.2-cuts(p)*.6; }
  if(k==6){ return cloud(p,240.)*22.; }
  if(k==7){ float e=strip(p,id); return -.9*exp(-e*e/1.6)+h1(id+2.)*.12; }
  if(k==8){ return weave(p,7.5)*1.9+cloud(p,150.)*1.; }
  if(k==10){ float e=square(p,id); return -1.1*exp(-e*e/2.2); }
  if(k==11){ return cloud(p,10.)*.9+noise(p,3.)*.5; }
  return cloud(p,240.)*2.+cloud(p,10.)*.55; }
vec2 map(vec3 p){ return p.y>34.?vec2(p.y-32.,1.):vec2(p.y-up(p.xz),1.); }
vec3 floorOf(vec3 p){ return vec3(.5); }
Mat matter(int m,vec3 p,vec3 n){
  vec2 q=p.xz,id; const int k=KIND; vec3 c=vec3(.5); float slow=cloud(q,300.);
  if(k==0){ float d=grains(q,6.,.9,id); return Mat(c*(.74+.42*h1(id+7.))*(1.12-.3*d)*(.9+.2*slow),0.,.8,.1,0.); }
  if(k==1) return Mat(c*(.90+.12*noise(q,3.)+.10*slow),0.,.55,.35,0.);
  if(k==2){ float d=grains(q,24.,1.,id); return Mat(c*(.62+.42*cloud(q,30.)+.30*noise(q,3.))*(.74+.5*slow),0.,.9,.06,0.); }
  if(k==3){ float d=grains(q,8.,.9,id); return Mat(c*(.70+.5*h1(id+7.)),0.,.6,.4,0.); }
  if(k==4) return Mat(c*(.96+.05*noise(q*vec2(1.,3.),3.)+.04*(slow-.5)),0.,.8,.1,0.);
  if(k==5){ float s=cuts(q); return Mat(mix(c*(.86+.18*slow),vec3(.78),s*.8+.22*smoothstep(.45,.8,cloud(q,75.))),0.,.10,1.,0.); }
  if(k==6){ float a=net(q,150.),b=net(q+vec2(210.,340.),100.); float l=.7*exp(-a*a*90.)+.35*exp(-b*b*70.); return Mat(c*(.50+.30*slow)+vec3(.40,.44,.40)*min(l,1.2),0.,.04,1.,0.); }
  if(k==7){ float e=strip(q,id); vec3 h=h3(id+4.); vec2 u=q+h.xy*vec2(600.,0.); float ring=fbmt(vec2(u.x/300.,u.y/12.5),vec2(4.,96.)); float fine=fbmt(vec2(u.x/60.,u.y/3.125),vec2(20.,384.)); return Mat(vec3(.52,.50,.47)*(.84+.22*h.z)*(.84+.22*ring+.14*fine)*mix(.45,1.,smoothstep(.2,1.6,e)),0.,.12,1.,0.); }
  if(k==10){ float e=square(q,id); bool dark=mod(id.x+id.y,2.)>.5; vec3 h=h3(id+11.); vec2 u=dark?q.yx:q; u+=h.xy*vec2(300.,600.);
    float bend=fbmt(vec2(u.x/600.,u.y/150.),vec2(2.,8.)); float ring=fbmt(vec2(u.x/600.,u.y/25.+bend*2.),vec2(2.,48.)); float fine=fbmt(vec2(u.x/75.,u.y/3.125),vec2(16.,384.));
    vec3 a=dark?vec3(.036,.014,.006):vec3(.20,.098,.036),b=dark?vec3(.088,.038,.017):vec3(.35,.185,.078);
    vec3 w=mix(a,b,clamp(.15+.75*ring+.35*(fine-.5),0.,1.))*(.88+.22*h.z); return Mat(w*mix(.25,1.,smoothstep(.6,2.6,e)),0.,.10,1.,0.); }
  if(k==11) return Mat(c*(.88+.22*smoothstep(.32,.74,wiped(q))+.06*noise(q,3.)),0.,.7,.2,0.);
  if(k==8) return Mat(c*(.66+.4*weave(q,7.5))*(.92+.16*slow),0.,.8,.1,0.);
  return Mat(c*(.93+.10*slow+.05*noise(q,3.)),0.,.42,.7,0.); }
void lamp(vec3 p,out vec3 l,out vec3 c,out float far){ l=normalize(vec3(-.62,KIND==6?1.6:.85,-.78)+ball()*.16); c=vec3(1.,.95,.88)*1.9; far=120.; }
