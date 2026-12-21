import { expect, it } from "vitest";
import { groundAdvantageEstimate, packingGuide } from "@/lib/shipping-estimate";
const current = new Date("2026-12-21T18:00:00Z");
it("uses official weight and zone bands and rounds pounds upward", () => {
  expect(groundAdvantageEstimate(24,24,[12,10,3],current)).toMatchObject({low:8.39,high:13.42});
  expect(groundAdvantageEstimate(8,8,[10,8,2],current)).toMatchObject({low:7.33,high:8.95});
  expect(groundAdvantageEstimate(16,32,[14,12,4],current)).toMatchObject({low:8.01,high:13.42});
});
it("does not quote oversized, invalid or expired packages", () => {
  expect(groundAdvantageEstimate(24,24,[30,10,3],current)).toBeUndefined();
  expect(groundAdvantageEstimate(0,0,[10,8,2],current)).toBeUndefined();
  expect(groundAdvantageEstimate(24,24,[12,10,3],new Date("2027-01-17T18:00:00Z"))).toBeUndefined();
});
it("distinguishes ordinary fleece jackets from heavier coats", () => {
  expect(packingGuide({title:"Gray Fleece Jacket",description:""})).toMatchObject({lowOz:16,highOz:32});
});
