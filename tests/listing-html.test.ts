import { expect, it } from "vitest";
import { listingHtml } from "@/lib/listing-html";

const listing = { title: "Jacket", description: "A & B <tag>", condition: "NEW_WITH_TAGS", condition_notes: "No visible flaws" };
it("renders the three required labels and measured packed weight", () => {
  const html = listingHtml(listing, 22);
  expect(html).toContain("A &amp; B &lt;tag&gt;");
  expect(html).toContain("<strong>Condition:</strong> New with tags");
  expect(html).toContain("<strong>Notes:</strong> No visible flaws");
  expect(html).toContain("<strong>Weight:</strong> 22 oz (packed)");
});
it("does not invent a weight", () => {
  expect(listingHtml(listing)).toContain("Not yet weighed");
  expect(listingHtml(listing, -1)).toContain("Not yet weighed");
});
