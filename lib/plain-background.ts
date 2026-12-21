// Conservative plain-background cleanup, not semantic AI segmentation.
// Only pixels connected to the outside and similar to consistent corner samples
// are whitened. Unknown or suspicious masks return unchanged.
export function whitenPlainBackground(pixels: Uint8ClampedArray, width: number, height: number): boolean {
  if (width < 24 || height < 24 || pixels.length !== width * height * 4) return false;
  const rgb = (i: number) => [pixels[i*4], pixels[i*4+1], pixels[i*4+2]];
  const corners = [0, width-1, (height-1)*width, width*height-1].map(rgb);
  const bg = [0,1,2].map(c => corners.reduce((sum,v) => sum+v[c],0)/4);
  const dist = (a: number[], b: number[]) => Math.max(...a.map((v,c)=>Math.abs(v-b[c])));
  if (corners.some(c=>dist(c,bg)>18)) return false;
  const count = width*height;
  const seen = new Uint8Array(count);
  const queue = new Int32Array(count);
  let end=0, start=0;
  function push(i: number) {
    if (seen[i]) return;
    seen[i]=1;
    const p=i*4;
    if (Math.max(Math.abs(pixels[p]-bg[0]),Math.abs(pixels[p+1]-bg[1]),Math.abs(pixels[p+2]-bg[2]))>27) return;
    queue[end++]=i;
  }
  for (let x=0;x<width;x++) { push(x); push((height-1)*width+x); }
  for (let y=1;y<height-1;y++) { push(y*width); push(y*width+width-1); }
  while (start<end) {
    const i=queue[start++], x=i%width;
    if (x>0) push(i-1);
    if (x<width-1) push(i+1);
    if (i>=width) push(i-width);
    if (i<count-width) push(i+width);
  }
  if (end/count<0.12 || end/count>0.83) return false;
  // Do not apply to crops in which the presumed background reaches the center.
  const centerX=Math.floor(width/2),centerY=Math.floor(height/2);
  for(let j=0;j<end;j++) {
    const i=queue[j];
    if(Math.abs(i%width-centerX)<width*0.08 && Math.abs(Math.floor(i/width)-centerY)<height*0.08) return false;
  }
  for(let j=0;j<end;j++) {
    const p=queue[j]*4;
    pixels[p]=255; pixels[p+1]=255; pixels[p+2]=255; pixels[p+3]=255;
  }
  return true;
}

export function cleanPlainBackground(src: ImageBitmap | HTMLImageElement): HTMLCanvasElement | undefined {
  const scale=Math.min(1,2400/Math.max(src.width,src.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(src.width*scale));
  canvas.height=Math.max(1,Math.round(src.height*scale));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx) return;
  ctx.fillStyle="#fff"; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(src,0,0,canvas.width,canvas.height);
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  if(!whitenPlainBackground(image.data,image.width,image.height)) return;
  ctx.putImageData(image,0,0);
  return canvas;
}
