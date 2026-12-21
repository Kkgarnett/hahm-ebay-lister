import { expect, it } from "vitest";
import { extractSoldCandidates } from "@/lib/sold-evidence";
const cite = (cited_text: string, url = "https://www.ebay.com/itm/123456789012") => ({ type: "text", citations: [{ type: "web_search_result_location", url, title: "Example item", cited_text }] });
it("uses only a directly cited item with explicit sold evidence and one price", () => {
  expect(extractSoldCandidates([cite("Sold for US $29.99")])[0]?.price).toBe(29.99);
  expect(extractSoldCandidates([cite("Buy it now $29.99"), cite("Sold for $29.99", "https://example.com/itm/123456789012"), cite("Sold for $29.99 plus shipping $5.00"), cite("Sold for $29.99 Best Offer")])).toEqual([]);
});
it("deduplicates item IDs and refuses ambiguous prices", () => {
  expect(extractSoldCandidates([cite("Sold for $30.00"), cite("Sold for $30.00")])).toHaveLength(1);
  expect(extractSoldCandidates([cite("Sold for $30.00 or $35.00")])).toEqual([]);
});
