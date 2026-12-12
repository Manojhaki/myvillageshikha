// Distance, not elapsed time, advances a walk cycle. A planted foot moves
// back at ground speed through the supporting part of the stride.
export function strideLength(hero) {
  return hero === 'pintu' ? 49 : hero === 'aama' ? 58 : hero === 'fox' ? 59 : 67;
}

export function footPose(phase, side, stride, hero) {
  const u = (phase / (2*Math.PI) + (side<0 ? .5 : 0)) % 1;
  const support = hero === 'pintu' ? .31 : .32;
  const reach = strideLength(hero)*support*.5*stride;
  if (u<support) return {y:reach*(1-2*u/support),lift:0,tilt:0};
  const t=(u-support)/(1-support);
  const swing=Math.sin(t*Math.PI);
  return {
    y: -reach*Math.cos(t*Math.PI),
    lift: swing*swing*(hero === 'pintu' ? 4.1 : 5.4)*stride,
    tilt: -.43*Math.sin(t*2*Math.PI)*stride,
  };
}
