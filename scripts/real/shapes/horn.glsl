// ENDS: how far along it its bell is cut off. Its three pistons are pictures of their own, for they go down with the notes.
// A whole trumpet, lying on its side: along it, up the instrument, and toward us, in centimeters. The middle valve is at 0.
float tuned(vec3 p,float a,float b,float y,float z,float r){ return cap(p,vec3(a,y,z),vec3(b,y,z),r); }
// A wire bent round `c`, from one angle to the other.
float wire(vec3 p,vec3 c,float g,float from,float to,float r){ vec3 q=p-c; float a=clamp(atan(q.y,q.x),from,to); return length(q-g*vec3(cos(a),sin(a),0.))-r; }
// A ring round a tube that runs along it.
float band(vec3 p,float x,float y,float z,float r,float h){ vec3 q=p-vec3(x,y,z); return cyl(q.yxz,r-.06,h-.06)-.06; }
vec2 horn(vec3 p){
  vec2 r=vec2(1e3,1.);
  // The bell: a horn that opens faster and faster, and behind the valves it is a tube no wider than the others.
  { vec3 q=p-vec3(0,3.2,1.9); float rim=31.6; float d=max(rim-q.x,0.); float R=7.01/pow(d+1.207,.7); float l=length(q.yz); float sl=.7*R/(d+1.207);
    float a=q.x>rim? length(vec2(q.x-rim,l-6.15))-.05 : q.x<-3.? 1e3 : max(abs(l-R)/sqrt(1.+sl*sl)-.045,-3.-q.x);
    a=min(a,length(vec2(q.x-rim+.05,l-6.13))-.17); a=max(a,q.x-ENDS); r=U(r,vec2(a*.8,1.)); }
  float a=cone(p,vec3(-11.95,3.2,1.9),vec3(-2.6,3.2,1.9),.66,.64);
  { vec3 q=p-vec3(-11.95,-.37,1.9); q.x=-q.x; a=min(a,bow(q,3.57,.655)); }
  a=min(a,cap(p,vec3(-11.95,-3.94,1.9),vec3(-5.5,-3.94,1.3),.65)); a=min(a,cap(p,vec3(-5.5,-3.94,1.3),vec3(-2.38,-3.94,.3),.65));
  // Leadpipe, tuning slide, and back into the third valve.
  a=min(a,cap(p,vec3(-16.3,1.58,-1.9),vec3(16.78,1.58,-1.9),.56));
  a=min(a,bow(p-vec3(16.78,-1.215,-1.9),2.8,.57)); a=min(a,cap(p,vec3(16.78,-4.01,-1.9),vec3(6.5,-4.01,-1.5),.57)); a=min(a,cap(p,vec3(6.5,-4.01,-1.5),vec3(2.5,-4.01,-.75),.57));
  // The slides of the first and the third valve, and the short one of the second, which comes toward us.
  a=min(a,tuned(p,2.38,14.4,-2.23,.75,.57)); a=min(a,tuned(p,2.38,14.4,-3.9,.75,.57)); a=min(a,bow(p-vec3(14.4,-3.06,.75),.835,.57));
  a=min(a,tuned(p,-8.6,-2.38,-2.85,-.3,.595)); a=min(a,tuned(p,-8.6,-2.38,-4.94,-.3,.595)); { vec3 q=p-vec3(-8.6,-3.895,-.3); q.x=-q.x; a=min(a,bow(q,1.045,.595)); }
  { vec3 q=p-vec3(0,-3.72,0); q=vec3(-.6*q.x-.8*q.z,q.y,.8*q.x-.6*q.z); a=min(a,tuned(q,.4,1.75,1.15,0.,.54)); a=min(a,tuned(q,.4,1.75,-1.15,0.,.54)); a=min(a,bow(q-vec3(1.75,0,0),1.15,.54)); a=min(a,band(q,1.35,1.15,0.,.62,.09)); a=min(a,band(q,1.35,-1.15,0.,.62,.09)); }
  // The valves, and what holds them together.
  for(int i=-1;i<2;i++){ vec3 q=p-vec3(2.38*float(i),-1.78,0); a=min(a,rcyl(q,.976,5.6,.08)); a=min(a,rcyl(q-vec3(0,5.,0),1.1,.69,.12)); a=min(a,rcyl(q+vec3(0,5.3,0),1.1,.38,.12)); a=min(a,rcyl(q-vec3(0,2.9,0),1.03,.07,.05)); a=min(a,rcyl(q+vec3(0,5.75,0),.4,.16,.08)); }
  a=min(a,tuned(p,-2.38,2.38,-1.47,0.,.24)); a=min(a,tuned(p,-2.38,2.38,-5.66,0.,.24));
  for(int i=0;i<4;i++){ vec3 q=p-vec3(i%2==0?-1.19:1.19,i<2?-1.47:-5.66,0); a=min(a,length(q)-.34); }
  // Rings where its pieces meet, and the sleeve the mouthpiece goes in.
  a=min(a,rcyl((p-vec3(-14.8,1.58,-1.9)).yxz,.68,2.2,.08)); a=min(a,band(p,6.65,1.58,-1.9,.64,.13)); a=min(a,band(p,15.1,1.58,-1.9,.67,.2)); a=min(a,band(p,15.1,-4.01,-1.84,.67,.2));
  a=min(a,band(p,13.2,-2.23,.75,.65,.14)); a=min(a,band(p,13.2,-3.9,.75,.65,.14)); a=min(a,band(p,-7.3,-2.85,-.3,.675,.14)); a=min(a,band(p,-7.3,-4.94,-.3,.675,.14)); a=min(a,band(p,3.9,-4.01,-1.1,.69,.16));
  // Two stays between leadpipe and bell.
  for(int i=0;i<2;i++){ float x=i==0?-9.2:10.4; a=min(a,cap(p,vec3(x-.9,1.75,-1.7),vec3(x+.9,2.9,1.5),.17)); }
  // The spout of the water key.
  a=min(a,cap(p,vec3(19.,-3.45,-1.9),vec3(19.6,-4.05,-1.9),.33));
  r=U(r,vec2(a,1.));
  // Of nickel: the thumb's saddle on the first slide, the ring for the third finger, the hook for the little one.
  float n=1e3;
  { vec3 c=vec3(-4.76,-1.02,-.3); n=min(n,wire((p-c).yxz*vec3(-1,1,1)+c,c,1.1,-1.6,1.6,.19)); for(int i=-1;i<2;i+=2) n=min(n,cap(p,c+vec3(1.1*float(i),0,0),c+vec3(1.25*float(i),1.4,0),.19)); }
  { vec3 q=p-vec3(6.76,-.58,.75); n=min(n,length(vec2(length(q.xy)-.98,q.z*.75))-.16); }
  n=min(n,cap(p,vec3(6.1,2.2,-1.9),vec3(4.3,2.2,-1.9),.17));
  { vec3 c=vec3(5.2,3.6,-1.9); n=min(n,wire(vec3(-p.x,p.yz),vec3(-c.x,c.yz),1.55,-.75,.95,.19)); n=min(n,cap(p,c+vec3(-1.134,-1.057,0),vec3(4.35,2.2,-1.9),.19)); }
  // The brace across the tuning slide, and the key that lets the water out.
  n=min(n,cap(p,vec3(16.05,1.3,-1.9),vec3(16.05,-3.7,-1.9),.17)); n=min(n,rcyl(p-vec3(16.05,.98,-1.9),.3,.1,.05)); n=min(n,rcyl(p-vec3(16.05,-3.4,-1.9),.3,.1,.05));
  n=min(n,wire(p,vec3(16.78,-1.215,-1.9),4.05,-1.4,-.32,.19)); n=min(n,length((p-vec3(17.45,-5.22,-1.9))*vec3(1,1,.8))-.38);
  // The mouthpiece: what goes in, and the cup with its rim.
  n=min(n,cone(p,vec3(-20.1,1.58,-1.9),vec3(-16.,1.58,-1.9),.38,.44)); n=min(n,rcyl((p-vec3(-19.65,1.58,-1.9)).yxz,.49,.28,.12)); n=min(n,rcyl((p-vec3(-20.9,1.58,-1.9)).yxz,.52,.14,.1));
  n=min(n,cone(p,vec3(-22.05,1.58,-1.9),vec3(-21.25,1.58,-1.9),1.1,.78)); n=min(n,cone(p,vec3(-21.25,1.58,-1.9),vec3(-20.4,1.58,-1.9),.78,.36));
  { vec3 q=(p-vec3(-22.55,1.58,-1.9)).yxz; float l=length(q.xz); n=min(n,rcyl(q-vec3(0,.1,0),1.29,.52,.16)); n=max(n,-(length(vec3(q.x,(q.y+.62)*1.1,q.z))-.95)); }
  return U(r,vec2(n,2.));
}
// One of them, `i` from the one in the middle: its stem, its button, and the pearl on that.
vec2 piston(vec3 p,float i){
  p.x-=2.38*i;
  vec2 r=vec2(min(rcyl(p-vec3(0,4.2,0),.22,1.1,.05),rcyl(p-vec3(0,5.37,0),.81,.24,.14)),2.);
  return U(r,vec2(rcyl(p-vec3(0,5.63,0),.62,.13,.1),3.));
}
