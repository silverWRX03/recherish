// Out of doors on a fine afternoon: a blue sky with a few clouds, the sun from the upper left.
const float SKY=.9;
#ifndef LAWN
#define LAWN vec3(.085,.17,.03)
#endif
// What lies all round, and is seen in whatever shines: a lawn, or clay, ice, a court.
const vec3 GRASS=LAWN;
const vec3 SUN=normalize(vec3(-.62,1.05,-.78));
vec3 env(vec3 d,bool mirror){
  if(d.y<0.) return GRASS*1.6;
  vec3 c=mix(vec3(.86,.84,.78),vec3(.26,.46,.82),pow(clamp(d.y,0.,1.),.5))*.62;
  c=mix(c,vec3(1.,.98,.94),smoothstep(.50,.72,fbm(d.xz/(d.y+.25)*1.4+3.))*.6);
  float g=max(dot(d,SUN),0.); c+=vec3(1.,.84,.6)*pow(g,20.)*1.1; if(mirror) c+=vec3(1.,.93,.8)*smoothstep(.985,.9945,g)*26.;
  return c;
}
