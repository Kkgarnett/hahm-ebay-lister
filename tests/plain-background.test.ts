import { expect, it } from "vitest";
import { whitenPlainBackground } from "@/lib/plain-background";
function photo() {
  const a=new Uint8ClampedArray(40*40*4);
  for(let y=0;y<40;y++) for(let x=0;x<40;x++) {
    const i=(y*40+x)*4;
    const v=x>=8&&x<32&&y>=8&&y<32?45:190;
    a.set([v,v,v,255],i);
  }
  return a;
}
it("whitens a connected plain background while preserving the centered subject",()=>{
  const a=photo();
  expect(whitenPlainBackground(a,40,40)).toBe(true);
  expect(a[0]).toBe(255);
  expect(a[(20*40+20)*4]).toBe(45);
});
it("skips inconsistent backgrounds without editing the pixels",()=>{
  const a=photo(); a[0]=10; const copy=a.slice();
  expect(whitenPlainBackground(a,40,40)).toBe(false);
  expect(a).toEqual(copy);
});
it("does not remove an entire plain-color image",()=>{
  const a=new Uint8ClampedArray(40*40*4).fill(190);
  expect(whitenPlainBackground(a,40,40)).toBe(false);
});
