import type { ListingResult } from "@/lib/types";
import type { ShippingSelection } from "@/lib/validation";

export const RATE_SOURCE = "https://pe.usps.com/text/dmm300/notice123.htm";
export const RATE_EFFECTIVE = "2026-10-04";
export const RATE_EXPIRES = "2027-01-17";
// USPS Notice 123, Ground Advantage Commercial-Parcels, ordinary weight-based
// postage, zones 1–9. Index 0 is under 1 lb; remaining rows are whole pounds.
const rates = [
  [7.33,7.34,7.70,7.86,8.24,8.41,8.62,8.95,8.95],
  [8.01,8.08,8.40,8.55,9.29,10.18,10.53,11.22,11.22],
  [8.39,8.48,8.66,8.91,10.50,12.13,12.55,13.42,13.42],
  [9.04,9.06,9.54,10.07,12.12,14.14,14.91,16.30,16.30],
  [9.93,9.99,10.35,11.30,13.89,16.21,17.24,19.06,19.06],
  [10.35,10.41,10.79,11.67,14.53,16.94,18.17,20.24,20.24],
  [10.52,10.59,11.01,12.20,15.33,17.94,19.36,21.73,21.73],
  [10.61,10.67,11.27,12.55,15.95,18.70,20.28,22.88,22.88],
  [10.75,10.92,12.14,13.08,16.54,19.39,21.13,23.95,23.95],
  [11.66,11.90,13.04,14.30,17.16,20.18,22.06,25.14,25.14],
  [12.56,12.91,13.83,15.09,17.81,20.99,23.02,26.39,26.39],
];

export interface PackingGuide {
  lowOz: number;
  highOz: number;
  lengthIn: number;
  widthIn: number;
  heightIn: number;
}
export function packingGuide(listing: ListingResult): PackingGuide | undefined {
  const item = [listing.item_type, listing.title, listing.category_hint].filter(Boolean).join(" ").toLowerCase();
  const profile = (lowOz: number, highOz: number, lengthIn: number, widthIn: number, heightIn: number) =>
    ({ lowOz, highOz, lengthIn, widthIn, heightIn });
  if (/\b(?:parka|heavy coat|winter coat)\b/.test(item)) return profile(32,80,16,14,7);
  if (/\bfleece\b/.test(item) && /\bjacket\b/.test(item)) return profile(16,32,14,12,4);
  if (/\b(jacket|coat)\b/.test(item)) return profile(24,48,14,12,5);
  if (/\b(sweater|hoodie|sweatshirt|jeans)\b/.test(item)) return profile(16,36,12,10,4);
  if (/\b(tee|t-shirt|shirt|blouse|tank top)\b/.test(item)) return profile(6,16,10,8,2);
  if (/\b(sneakers?|shoes?|boots?|loafers?|mules)\b/.test(item)) return profile(24,64,14,10,6);
  if (/\b(dress|skirt|pants|shorts)\b/.test(item)) return profile(8,24,12,10,3);
  return undefined;
}

export function groundAdvantageEstimate(lowOz: number, highOz: number, dimensions: number[], date = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => day.find((p) => p.type === type)?.value ?? "";
  const current = part("year") + "-" + part("month") + "-" + part("day");
  if (current < RATE_EFFECTIVE || current >= RATE_EXPIRES) return undefined;
  if (!Number.isFinite(lowOz) || !Number.isFinite(highOz) || lowOz <= 0 || lowOz > highOz || highOz > 160) return undefined;
  if (dimensions.length !== 3 || dimensions.some((d) => !Number.isFinite(d) || d <= 0 || d > 22) ||
      dimensions.reduce((a,b) => a*b, 1) > 1728) return undefined;
  const row = (oz: number) => rates[oz <= 15.999 ? 0 : Math.ceil(oz / 16)];
  return { low: row(lowOz)[0], high: row(highOz)[8], lowWeight: row(lowOz), highWeight: row(highOz) };
}

export function shippingEstimate(listing: ListingResult, shipping?: Partial<ShippingSelection>) {
  const guide = packingGuide(listing);
  const actual = shipping?.weightOz;
  const hasActual = typeof actual === "number" && Number.isFinite(actual) && actual > 0;
  const entered = [shipping?.lengthIn, shipping?.widthIn, shipping?.heightIn];
  const actualDimensions = entered.every((d) => typeof d === "number" && Number.isFinite(d) && d > 0);
  const dimensions = actualDimensions ? entered as number[] : guide ? [guide.lengthIn, guide.widthIn, guide.heightIn] : [];
  const lowOz = hasActual ? actual! : guide?.lowOz;
  const highOz = hasActual ? actual! : guide?.highOz;
  return { guide, hasActual, actualDimensions, lowOz, highOz, dimensions,
    quote: lowOz !== undefined && highOz !== undefined && (actualDimensions || !entered.some((d) => d !== undefined))
      ? groundAdvantageEstimate(lowOz, highOz, dimensions) : undefined };
}
