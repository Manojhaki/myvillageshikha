import { chapterConfig } from './chapters.js';

const basin = chapterConfig(3).basinSurface;

function smooth(low,high,value) {
  const t=Math.max(0,Math.min(1,(value-low)/(high-low)));
  return t*t*(3-2*t);
}

// The upper hillside falls south. Below Moss Gate the middle bench also falls east:
// the returning rill can bend slightly north and still keep flowing downhill.
export function springGroundHeight(x,y) {
  const eastFall=.06*Math.max(0,x-260) + 48*(1+Math.tanh((x-735)/145));
  const contour=y+smooth(360,505,y)*eastFall;
  const aboveBasin=99*(1-smooth(0,1000,contour));
  const bankDistance=Math.hypot((x-basin.x)/basin.radiusX,(y-basin.y)/basin.radiusY);
  return 18+aboveBasin*smooth(1.04,1.72,bankDistance);
}
