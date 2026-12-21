import type { ListingResult } from "@/lib/types";

const labels: Record<string, string> = {
  NEW_WITH_TAGS: "New with tags",
  NEW_NO_TAGS: "New without tags",
  NEW_WITH_DEFECTS: "New with defects",
  EXCELLENT: "Pre-owned — Excellent",
  VERY_GOOD: "Pre-owned — Very good",
  GOOD: "Pre-owned — Good",
  FAIR: "Pre-owned — Fair",
  FOR_PARTS_OR_NOT_WORKING: "For parts or not working",
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/\r?\n/g, "<br>");
}

/** Copy-ready HTML. Weight is the seller-entered packed weight, never an invented measurement. */
export function listingHtml(listing: ListingResult, weightOz?: number): string {
  const condition = labels[listing.condition || ""] ?? "Not specified";
  const weight = typeof weightOz === "number" && Number.isFinite(weightOz) && weightOz > 0
    ? weightOz + " oz (packed)"
    : "Not yet weighed";
  return "<p>" + escapeHtml(listing.description) + "</p>" +
    "<p><strong>Condition:</strong> " + escapeHtml(condition) +
    "<br><strong>Notes:</strong> " + escapeHtml(listing.condition_notes || "See photos for item details.") +
    "<br><strong>Weight:</strong> " + escapeHtml(weight) + "</p>";
}
