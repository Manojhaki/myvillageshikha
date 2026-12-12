import { createCharacterMesh } from './character-mesh.js';
import { drawMeshCharacter } from './character-raster.js';
import { buildHero } from './village-cast.js';

// Render small portraits directly from the playable models. No second set of
// full-resolution cutouts needs to be downloaded before the game opens.
const portraits = new Map();
export function portraitImage(hero) {
  if (!portraits.has(hero)) {
    const mesh = createCharacterMesh();
    const pig = hero === 'pintu';
    mesh.reset(0,0,0,pig ? -.42 : -.13);
    buildHero(mesh,{hero,phase:0,stride:0,pulse:0,time:0,reduced:true});
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 160;
    const scale = pig ? 3.7 : 5.3;
    const camera = {
      groundHeight:()=>0,
      project(x,y,z) {
        return { x:80+scale*(x+(pig?5:0)),y:74+scale*((pig?26:51)-z+y*.09),depth:250-y };
      },
    };
    drawMeshCharacter(canvas.getContext('2d'),mesh,camera,null);
    portraits.set(hero,canvas.toDataURL());
  }
  const image = new Image();
  image.alt = '';
  image.src = portraits.get(hero);
  return image;
}
