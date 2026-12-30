// ENDS: how far along it its bell is cut off. Its three pistons are pictures of their own, for they go down with the notes.
// A whole trumpet, lying on its side: along it, up the instrument, and toward us, in centimeters.
float tuned(vec3 p,float a,float b,float y,float z,float r){ return cap(p,vec3(a,y,z),vec3(b,y,z),r); }
vec2 horn(vec3 p){
  vec2 r=vec2(1e3,1.);
  // The bell: a horn that opens faster and faster.
  { vec3 q=p-vec3(0,3.2,1.9); float rim=29.; float d=max(rim-q.x,0.); float R=6.95/pow(d+1.19,.7); float l=length(q.yz); float sl=.7*R/(d+1.19);
    float a=q.x>rim? length(vec2(q.x-rim,l-6.15))-.05 : q.x<-14.? 1e3 : max(abs(l-R)/sqrt(1.+sl*sl)-.045,-14.-q.x);
    a=min(a,length(vec2(q.x-rim+.05,l-6.13))-.17); a=max(a,q.x-ENDS); r=U(r,vec2(a*.8,1.)); }
  float a=tuned(p,-17.,-3.,3.2,1.9,.66);
  { vec3 q=p-vec3(-17.,-.5,1.9); q.x=-q.x; a=min(a,bow(q,3.7,.64)); }
  a=min(a,cap(p,vec3(-17.,-4.2,1.9),vec3(-6.,-4.2,1.3),.62)); a=min(a,cap(p,vec3(-6.,-4.2,1.3),vec3(-2.7,-4.2,.2),.62));
  // Leadpipe, tuning slide, and back into the third valve.
  a=min(a,cap(p,vec3(-19.,3.2,-1.9),vec3(17.5,3.2,-1.9),.56));
  a=min(a,bow(p-vec3(17.5,-.5,-1.9),3.7,.62)); a=min(a,cap(p,vec3(17.5,-4.2,-1.9),vec3(6.,-4.2,-1.5),.62)); a=min(a,cap(p,vec3(6.,-4.2,-1.5),vec3(2.7,-4.2,-.2),.62));
  // The slides of the first and the third valve.
  a=min(a,tuned(p,2.7,12.5,.1,.5,.55)); a=min(a,tuned(p,2.7,12.5,-2.3,.5,.55)); a=min(a,bow(p-vec3(12.5,-1.1,.5),1.2,.55));
  a=min(a,tuned(p,-8.,-2.7,.1,-.4,.55)); a=min(a,tuned(p,-8.,-2.7,-2.3,-.4,.55)); { vec3 q=p-vec3(-8.,-1.1,-.4); q.x=-q.x; a=min(a,bow(q,1.2,.55)); }
  // The valves.
  for(int i=-1;i<2;i++){ vec3 q=p-vec3(2.7*float(i),-.4,0); a=min(a,rcyl(q,1.14,6.1,.1)); a=min(a,rcyl(q-vec3(0,5.6,0),1.28,.75,.16)); a=min(a,rcyl(q+vec3(0,5.8,0),1.28,.7,.16)); a=min(a,rcyl(q+vec3(0,6.7,0),.45,.35,.12)); }
  // Two stays, the hook for the little finger and the ring for the third.
  for(int i=0;i<2;i++){ float x=i==0?-10.:9.5; a=min(a,cap(p,vec3(x,3.2,-1.9),vec3(x,3.2,1.9),.2)); }
  { vec3 q=p-vec3(7.6,4.5,-1.9); a=min(a,max(length(vec2(length(q.xy)-1.05,q.z))-.2,-(q.x+q.y*.6+.55))); }
  { vec3 q=p-vec3(10.8,1.55,.5); a=min(a,length(vec2(length(q.xy)-1.15,q.z*.8))-.17); }
  r=U(r,vec2(a,1.));
  // Of nickel: the sleeves where it slides, and the mouthpiece.
  float n=tuned(p,13.2,17.4,3.2,-1.9,.70); n=min(n,tuned(p,13.2,17.4,-4.2,-1.9,.70)); n=min(n,tuned(p,-20.2,-17.4,3.2,-1.9,.68));
  n=min(n,tuned(p,-7.9,-5.6,.1,-.4,.63)); n=min(n,tuned(p,-7.9,-5.6,-2.3,-.4,.63)); n=min(n,tuned(p,8.6,12.3,.1,.5,.63)); n=min(n,tuned(p,8.6,12.3,-2.3,.5,.63));
  n=min(n,cone(p,vec3(-25.4,3.2,-1.9),vec3(-20.,3.2,-1.9),.62,.44)); n=min(n,cone(p,vec3(-27.6,3.2,-1.9),vec3(-25.2,3.2,-1.9),1.18,.6));
  { vec3 q=p-vec3(-28.2,3.2,-1.9); float l=length(q.yz); n=min(n,length(vec2(max(abs(q.x)-.35,0.),l-1.12))-.24); }
  return U(r,vec2(n,2.));
}
// One of them, `i` from the one in the middle: its stem, its button, and the pearl on that.
vec2 piston(vec3 p,float i){
  p.x-=2.7*i;
  vec2 r=vec2(min(rcyl(p-vec3(0,6.55,0),.24,1.25,.05),rcyl(p-vec3(0,7.95,0),.92,.2,.12)),2.);
  return U(r,vec2(rcyl(p-vec3(0,8.12,0),.72,.14,.1),3.));
}
