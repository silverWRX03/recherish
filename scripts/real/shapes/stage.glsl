// A stage at night: a dark hall, a few large lamps overhead, and one spot from the upper left.
const float SKY=.95;
const vec3 WOOD=vec3(.036,.020,.012);
// How far its warmth is taken out of the light, for a scene that says so.
#ifndef COOLER
#define COOLER 0.
#endif
vec3 cooler(vec3 c){ return mix(c,vec3(.94,1.,1.08)*dot(c,vec3(.3,.6,.1)),COOLER); }
vec3 floorOf(vec3 p){ return cooler(WOOD); }
vec3 env(vec3 d,bool mirror){
  // Below the horizon it mirrors the floor, with the light on it.
  if(d.y<0.) return cooler(WOOD*(1.2+1.4*smoothstep(0.,-1.,d.y))+vec3(.010,.006,.004));
  vec3 c=mix(vec3(.050,.030,.022),vec3(.040,.040,.060),d.y);
  c+=vec3(1.,.80,.52)*.42*smoothstep(-.1,1.,d.y)*(.55+.45*sin(d.x*3.+d.z*2.2+.6));
  c+=vec3(1.,.94,.84)*5.2*pane(d,vec3(-.62,1.,-.78),vec3(0,1,0),vec2(.34,.20),.07);
  c+=vec3(1.,.90,.74)*2.2*pane(d,vec3(.15,1.,-.30),vec3(0,0,1),vec2(.55,.07),.05);
  c+=vec3(.55,.72,1.)*1.7*pane(d,vec3(1.,.42,.55),vec3(0,1,0),vec2(.55,.12),.06);
  c+=vec3(1.,.52,.22)*1.5*pane(d,vec3(.35,.30,-1.),vec3(0,1,0),vec2(.8,.09),.05);
  c+=vec3(1.,.82,.58)*.9*pane(d,vec3(-.2,.34,1.),vec3(0,1,0),vec2(1.1,.12),.08);
  return cooler(c);
}
const vec3 BRASS=vec3(.95,.66,.24),NICKEL=vec3(.82,.80,.76);
