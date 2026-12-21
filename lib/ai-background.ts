// Browser-side U2-Netp product cutout. Original image evidence stays unchanged.
import { resizeImage } from "./resize";
import type { Photo } from "./types";
const N=320, area=N*N;
export function createBackgroundProcessor(){
  let worker:Worker|undefined;
  async function maskFor(input:Float32Array):Promise<Float32Array>{
    if(!worker){
      const res=await fetch("/background-assets/ready.json",{cache:"no-store"});
      if(!res.ok||!(await res.json()).ready) throw Error("AI background assets are unavailable in this deployment.");
      worker=new Worker("/background-worker.mjs",{type:"module"});
    }
    const w=worker;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{w.terminate();worker=undefined;reject(Error("Background processing timed out."));},120000);
      const finish=()=>{clearTimeout(timer);w.onmessage=null;w.onerror=null;};
      w.onmessage=({data})=>{finish();if(data.error)reject(Error(data.error));else resolve(data.mask);};
      w.onerror=()=>{finish();w.terminate();worker=undefined;reject(Error("Background model failed to load."));};
      w.postMessage(input,[input.buffer]);
    });
  }
  async function remove(photo:Photo):Promise<Photo>{
    if(!photo.original) throw Error("Original photo unavailable.");
    const bitmap=await createImageBitmap(photo.original);
    try {
      const small=document.createElement("canvas");small.width=N;small.height=N;
      const sc=small.getContext("2d",{willReadFrequently:true});if(!sc)throw Error("Canvas unavailable");
      sc.fillStyle="#fff";sc.fillRect(0,0,N,N);sc.drawImage(bitmap,0,0,N,N);
      const rgba=sc.getImageData(0,0,N,N).data;
      const input=new Float32Array(area*3),mean=[.485,.456,.406],std=[.229,.224,.225];
      let max=1;
      for(let i=0;i<area;i++)for(let c=0;c<3;c++)max=Math.max(max,rgba[i*4+c]);
      for(let i=0;i<area;i++)for(let c=0;c<3;c++)input[c*area+i]=(rgba[i*4+c]/max-mean[c])/std[c];
      const mask=await maskFor(input);
      let lo=Infinity,hi=-Infinity;
      for(const v of mask){if(!Number.isFinite(v))throw Error("Invalid mask");lo=Math.min(lo,v);hi=Math.max(hi,v);}
      if(hi-lo<.01)throw Error("No reliable foreground detected.");
      const matte=sc.createImageData(N,N);
      let foreground=0;
      for(let i=0;i<area;i++){
        const a=(mask[i]-lo)/(hi-lo);if(a>.5)foreground++;
        matte.data[i*4+3]=Math.round(Math.max(0,Math.min(1,(a-.08)/.84))*255);
      }
      if(foreground/area<.08||foreground/area>.96)throw Error("Uncertain cutout; original retained.");
      sc.putImageData(matte,0,0);
      const canvas=document.createElement("canvas"),scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation="destination-in";ctx.drawImage(small,0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Photo encoding failed")),"image/jpeg",.94));
      const edited=await resizeImage(new File([blob],"cutout.jpg",{type:"image/jpeg"}));
      return {...photo,previewUrl:edited.previewUrl,uploadData:edited.uploadData,backgroundCleaned:true};
    }finally{bitmap.close();}
  }
  return {remove,close:()=>worker?.terminate()};
}
export async function restoreOriginal(photo:Photo):Promise<Photo>{
  if(!photo.original)throw Error("Original photo unavailable.");
  const type=photo.original.type||"image/jpeg";
  const restored=await resizeImage(new File([photo.original],"original",{type}));
  return {...photo,previewUrl:restored.previewUrl,uploadData:restored.uploadData,backgroundCleaned:false};
}
