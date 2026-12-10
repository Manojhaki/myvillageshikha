import { groundHeight } from './terrace-camera.js';

// Keep the CPU surface bounded even when a character approaches the near plane.
// The final blit rescales the crop in device pixels, independently of the map's CTM.
const maxEdge = 256;
const caches = new WeakMap();
const stride = 5; // device x, y, reciprocal depth, projected shadow x, y
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi,n));
const bucket = n => 2 ** Math.ceil(Math.log2(Math.max(1,n)));

function contextCache(ctx, count) {
  let cache = caches.get(ctx.canvas);
  if (!cache) {
    const canvas = ctx.canvas.ownerDocument.createElement('canvas');
    canvas.width = canvas.height = 1;
    cache = { canvas, ink:canvas.getContext('2d'), capacity:0 };
    caches.set(ctx.canvas,cache);
  }
  if (cache.capacity < count) {
    cache.capacity = bucket(count);
    cache.projected = new Float32Array(cache.capacity*stride);
    cache.bright = new Uint8ClampedArray(cache.capacity*3);
  }
  return cache;
}

function clearCrop(cache,width,height) {
  const canvas = cache.canvas;
  if (!cache.image || canvas.width < width || canvas.height < height) {
    canvas.width = Math.max(canvas.width,bucket(width));
    canvas.height = Math.max(canvas.height,bucket(height));
    cache.image = cache.ink.createImageData(canvas.width,canvas.height);
    cache.z = new Float32Array(canvas.width*canvas.height);
  }
  for (let row=0; row<height; row++) {
    const i=row*canvas.width;
    cache.image.data.fill(0,i*4,(i+width)*4);
    cache.z.fill(0,i,i+width);
  }
}

// Each vertex meets the local ground plane along the same southeast ray used
// by the sun in the 3D scene. The slope matters under a paw on a terrace bank.
function projectPose(cache, model, count, camera, m) {
  const { positions:p, anchor } = model, out = cache.projected;
  const ground = camera.groundHeight ?? groundHeight;
  const sx = (ground(anchor.x+3,anchor.y)-ground(anchor.x-3,anchor.y))/6;
  const sy = (ground(anchor.x,anchor.y+3)-ground(anchor.x,anchor.y-3))/6;
  const divisor = 1 + .41*sx + .24*sy;
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity, tallest=0;
  for (let v=0; v<count; v++) {
    const k=v*3, i=v*stride, x=p[k], y=p[k+1], z=p[k+2];
    const screen=camera.project(x,y,z);
    const above = z - anchor.z - sx*(x-anchor.x) - sy*(y-anchor.y);
    const descent = Math.max(0,above/divisor);
    const shadow = camera.project(x+.41*descent,y+.24*descent,z-descent);
    out[i+2] = screen.depth>1 ? 1/screen.depth : 0;
    out[i]   = m.a*screen.x+m.c*screen.y+m.e;
    out[i+1] = m.b*screen.x+m.d*screen.y+m.f;
    out[i+3] = shadow.depth>1 ? m.a*shadow.x+m.c*shadow.y+m.e : NaN;
    out[i+4] = shadow.depth>1 ? m.b*shadow.x+m.d*shadow.y+m.f : NaN;
    if (out[i+2]>0) {
      left=Math.min(left,out[i]); right=Math.max(right,out[i]);
      top=Math.min(top,out[i+1]); bottom=Math.max(bottom,out[i+1]);
    }
    if (shadow.depth>1) {
      left=Math.min(left,out[i+3]); right=Math.max(right,out[i+3]);
      top=Math.min(top,out[i+4]); bottom=Math.max(bottom,out[i+4]);
    }
    tallest=Math.max(tallest,above);
  }
  return { left,top,right,bottom,tallest };
}

function lightPose(cache,model,count,camera,lamp) {
  const p=model.positions, normal=model.normals, color=model.colors, lit=cache.bright;
  const eye=camera.view?.();
  const pulse=clamp(lamp?.pulse??0,0,1), radius=97+124*pulse;
  const intensity=1+.68*pulse;
  for (let i=0;i<count*3;i+=9) {
    // Authored smooth normals cover rounded faces and fur. A triangle normal
    // also supports flat accessories and meshes that omit normals entirely.
    const ax=p[i+3]-p[i], ay=p[i+4]-p[i+1], az=p[i+5]-p[i+2];
    const bx=p[i+6]-p[i], by=p[i+7]-p[i+1], bz=p[i+8]-p[i+2];
    const fx=ay*bz-az*by, fy=az*bx-ax*bz, fz=ax*by-ay*bx;
    for(let k=i;k<i+9;k+=3) {
      let x=normal?.[k]??0, y=normal?.[k+1]??0, z=normal?.[k+2]??0;
      if(x*x+y*y+z*z<.001){x=fx; y=fy; z=fz;}
      const toward=eye ? x*(eye.eyeX-p[k])+y*(eye.eyeY-p[k+1])+z*(eye.eyeHeight-p[k+2])
        : y*.81+z*.59;
      const inv=(toward<0?-1:1)/(Math.sqrt(x*x+y*y+z*z)||1);
      x*=inv; y*=inv; z*=inv;
      const direct=Math.max(0,-.370*x-.217*y+.904*z), up=Math.max(0,z);
      const bounce=.32+.68*Math.max(0,-.395*x+.740*y+.543*z);
      let falloff=0, warmth=0;
      if(lamp) {
        const lx=lamp.x-p[k], ly=lamp.y-p[k+1], lz=lamp.z-p[k+2];
        const d=Math.sqrt(lx*lx+ly*ly+lz*lz);
        const t=Math.min(1,d/radius);
        falloff=1-t*t*(3-2*t);
        const grazing=.23+.77*Math.max(0,(x*lx+y*ly+z*lz)/Math.max(.01,d));
        warmth=falloff*falloff*grazing*intensity;
      }
      const r=color[k], g=color[k+1], b=color[k+2];
      lit[k]=255*(r*(.64+.065*up+.195*bounce+.49*direct)*(.84+.16*falloff)+.30*(.45+.55*r)*warmth);
      lit[k+1]=255*(g*(.73+.070*up+.150*bounce+.36*direct)*(.89+.11*falloff)+.17*(.45+.55*g)*warmth);
      lit[k+2]=255*(b*(.82+.065*up+.108*bounce+.205*direct)*(.97+.03*falloff)+.065*(.45+.55*b)*warmth);
    }
  }
}

function markShadow(pixels,i,alpha) {
  if (pixels[i+3]>=alpha) return;
  pixels[i]=30; pixels[i+1]=32; pixels[i+2]=42; pixels[i+3]=alpha;
}

function contactShadow(cache,anchor,tallest,camera,m,crop) {
  const radius=clamp(tallest*.17,4,14);
  const center=camera.project(anchor.x,anchor.y,anchor.z);
  const east=camera.project(anchor.x+radius,anchor.y,anchor.z);
  const south=camera.project(anchor.x,anchor.y+radius*.75,anchor.z);
  if(Math.min(center.depth,east.depth,south.depth)<=1) return;
  const cx=(m.a*center.x+m.c*center.y+m.e-crop.left)*crop.scale;
  const cy=(m.b*center.x+m.d*center.y+m.f-crop.top)*crop.scale;
  const ex=(m.a*(east.x-center.x)+m.c*(east.y-center.y))*crop.scale;
  const ey=(m.b*(east.x-center.x)+m.d*(east.y-center.y))*crop.scale;
  const sx=(m.a*(south.x-center.x)+m.c*(south.y-center.y))*crop.scale;
  const sy=(m.b*(south.x-center.x)+m.d*(south.y-center.y))*crop.scale;
  const determinant=ex*sy-ey*sx;
  if(Math.abs(determinant)<.01)return;
  const rx=Math.abs(ex)+Math.abs(sx), ry=Math.abs(ey)+Math.abs(sy);
  const x0=Math.max(0,Math.floor(cx-rx)), x1=Math.min(crop.width-1,Math.ceil(cx+rx));
  const y0=Math.max(0,Math.floor(cy-ry)), y1=Math.min(crop.height-1,Math.ceil(cy+ry));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=x+.5-cx, dy=y+.5-cy;
    const u=(sy*dx-sx*dy)/determinant, v=(ex*dy-ey*dx)/determinant;
    const opacity=1-u*u-v*v;
    if(opacity>0)markShadow(cache.image.data,(y*cache.canvas.width+x)*4,106*opacity);
  }
}

function triangles(cache, count, crop, shadow) {
  const vertices=cache.projected, colors=cache.bright, data=cache.image.data, depth=cache.z;
  for (let v=0; v<count; v+=3) {
    const a=v*stride, b=a+stride, c=b+stride;
    if (!shadow && Math.min(vertices[a+2],vertices[b+2],vertices[c+2])<=0) continue;
    const offset=shadow?3:0;
    const x0=vertices[a+offset], y0=vertices[a+offset+1];
    const x1=vertices[b+offset], y1=vertices[b+offset+1];
    const x2=vertices[c+offset], y2=vertices[c+offset+1];
    const ax=x1-x0, ay=y1-y0, bx=x2-x0, by=y2-y0;
    const area=ax*by-ay*bx;
    if(!Number.isFinite(area)||Math.abs(area)<.001)continue;
    const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5));
    const right=Math.min(crop.width-1,Math.floor(Math.max(x0,x1,x2)-.5));
    const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5));
    const bottom=Math.min(crop.height-1,Math.floor(Math.max(y0,y1,y2)-.5));
    if(left>right||top>bottom)continue;
    const dudx=by/area, dudy=-bx/area, dvdx=-ay/area, dvdy=ax/area;
    let uRow=(left+.5-x0)*dudx+(top+.5-y0)*dudy;
    let vRow=(left+.5-x0)*dvdx+(top+.5-y0)*dvdy;
    const za=vertices[a+2], zu=vertices[b+2]-za, zv=vertices[c+2]-za;
    const k=v*3;
    for(let y=top;y<=bottom;y++,uRow+=dudy,vRow+=dvdy){
      let u=uRow, w=vRow, idx=y*cache.canvas.width+left;
      for(let x=left;x<=right;x++,u+=dudx,w+=dvdx,idx++){
        if(u<-.00001||w<-.00001||u+w>1.00001)continue;
        const i=4*idx;
        if(shadow){markShadow(data,i,64);continue;}
        const z=za+u*zu+w*zv;
        if(z<depth[idx]) continue;
        depth[idx]=z;
        const t=1-u-w;
        data[i]=t*colors[k]+u*colors[k+3]+w*colors[k+6];
        data[i+1]=t*colors[k+1]+u*colors[k+4]+w*colors[k+7];
        data[i+2]=t*colors[k+2]+u*colors[k+5]+w*colors[k+8]; data[i+3]=255;
      }
    }
  }
}

export function drawMeshCharacter(ctx,model,camera,lamp,pixelRatio=1) {
  const count=model.count;
  if(!count)return;
  const cache=contextCache(ctx,count), matrix=ctx.getTransform();
  const bounds=projectPose(cache,model,count,camera,matrix);
  const left=Math.max(0,Math.floor(bounds.left)-2), top=Math.max(0,Math.floor(bounds.top)-2);
  const right=Math.min(ctx.canvas.width,Math.ceil(bounds.right)+2);
  const bottom=Math.min(ctx.canvas.height,Math.ceil(bounds.bottom)+2);
  if(!(right>left && bottom>top))return;
  const scale=Math.min(1.3/Math.max(1,pixelRatio),maxEdge/(right-left),maxEdge/(bottom-top));
  const width=Math.min(maxEdge,Math.ceil((right-left)*scale));
  const height=Math.min(maxEdge,Math.ceil((bottom-top)*scale));
  const crop={left,top,width,height,scale};
  clearCrop(cache,width,height);
  for(let i=0;i<count*stride;i+=stride){
    cache.projected[i]=(cache.projected[i]-left)*scale;
    cache.projected[i+1]=(cache.projected[i+1]-top)*scale;
    cache.projected[i+3]=(cache.projected[i+3]-left)*scale;
    cache.projected[i+4]=(cache.projected[i+4]-top)*scale;
  }
  lightPose(cache,model,count,camera,lamp);
  contactShadow(cache,model.anchor,bounds.tallest,camera,matrix,crop);
  triangles(cache,count,crop,true);
  triangles(cache,count,crop,false);
  cache.ink.putImageData(cache.image,0,0,0,0,width,height);
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.imageSmoothingEnabled=true;
  ctx.drawImage(cache.canvas,0,0,width,height,left,top,width/scale,height/scale);
  ctx.restore();
}
