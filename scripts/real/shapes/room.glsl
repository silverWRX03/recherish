// A room for dancing, by day: tall windows at the left, white walls.
const float SKY=.9;
const vec3 MAPLE=vec3(.50,.34,.22);
vec3 floorOf(vec3 p){ return MAPLE; }
vec3 env(vec3 d,bool mirror){
  if(d.y<0.) return MAPLE*1.1;
  vec3 c=mix(vec3(.74,.68,.64),vec3(.60,.60,.62),d.y)*.62;
  c+=vec3(1.,.97,.92)*2.4*pane(d,vec3(-1.,.75,.35),vec3(0,1,0),vec2(.30,.62),.10);
  c+=vec3(1.,.97,.92)*2.4*pane(d,vec3(-.55,.75,1.),vec3(0,1,0),vec2(.30,.62),.10);
  c+=vec3(1.,.86,.80)*.8*pane(d,vec3(1.,.4,-.4),vec3(0,1,0),vec2(.4,.7),.15);
  return c;
}
