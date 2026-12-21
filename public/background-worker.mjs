// Dedicated same-origin worker; image tensors stay on this device.
import * as ort from "./background-assets/ort.wasm.min.mjs";
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths=new URL("./background-assets/",import.meta.url).href;
let session;
self.onmessage=async ({data})=>{
  try {
    session ||= await ort.InferenceSession.create(new URL("./background-assets/u2netp.onnx",import.meta.url).href,{executionProviders:["wasm"]});
    const input=new ort.Tensor("float32",data,[1,3,320,320]);
    const outputs=await session.run({[session.inputNames[0]]:input});
    const tensor=outputs[session.outputNames[0]];
    const mask=new Float32Array(tensor.data);
    if(mask.length!==320*320) throw Error("Unexpected mask dimensions");
    input.dispose?.();
    for(const t of Object.values(outputs)) t.dispose?.();
    self.postMessage({mask},[mask.buffer]);
  }catch(e){self.postMessage({error:String(e?.message||e)});}
};
