// Fetch fixed-version, locally served assets at build time, not at photo time.
// ONNX Runtime Web (MIT); U2-Netp (Apache-2.0), Qin et al., 2020.
import { mkdir, mkdtemp, copyFile, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const dest="public/background-assets";
const tmp=await mkdtemp(join(tmpdir(),"background-"));
try {
  await mkdir(dest,{recursive:true});
  const output=execFileSync("npm",["pack","onnxruntime-web@1.22.0","--ignore-scripts","--json","--pack-destination",tmp],{encoding:"utf8",timeout:90000});
  const filename=JSON.parse(output)[0].filename;
  execFileSync("tar",["-xzf",join(tmp,filename),"-C",tmp],{timeout:30000});
  for(const f of ["ort.wasm.min.mjs","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm"]) await copyFile(join(tmp,"package","dist",f),join(dest,f));
  const model=await fetch("https://huggingface.co/edgetools/u2netp/resolve/25dee37ab19c5b6ad64ba6578eba63f1ae07720c/u2netp.onnx",{signal:AbortSignal.timeout(60000)});
  if(!model.ok) throw Error("Model download failed: "+model.status);
  const bytes=Buffer.from(await model.arrayBuffer());
  if(createHash("sha256").update(bytes).digest("hex")!=="309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8") throw Error("Model checksum mismatch");
  await writeFile(join(dest,"u2netp.onnx"),bytes);
  try {await copyFile(join(tmp,"package","LICENSE"),join(dest,"ORT-LICENSE.txt"));} catch {}
  const license=await fetch("https://raw.githubusercontent.com/xuebinqin/U-2-Net/master/LICENSE",{signal:AbortSignal.timeout(20000)});
  if(!license.ok) throw Error("Model license download failed");
  await writeFile(join(dest,"U2NET-LICENSE.txt"),await license.text());
  await writeFile(join(dest,"ready.json"),'{"ready":true}');
  console.log("Local AI background assets prepared.");
} catch(e) {
  await rm(join(dest,"ready.json"),{force:true});
  console.warn("Optional background model unavailable:",e.message);
} finally {await rm(tmp,{recursive:true,force:true});}
