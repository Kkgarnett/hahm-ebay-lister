export interface SoldCandidate {
  url: string;
  title: string;
  evidence: string;
  price: number;
}

// Only accept individual eBay item links and a source quotation containing
// an explicit sold marker and exactly one USD price. Review is still required:
// a search excerpt can be incomplete or refer to a different item/condition.
export function extractSoldCandidates(blocks: unknown[]): SoldCandidate[] {
  const rows = new Map<string, SoldCandidate>();
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const b = block as { type?: string; citations?: unknown[] };
    if (b.type !== "text" || !Array.isArray(b.citations)) continue;
    for (const entry of b.citations) {
      if (!entry || typeof entry !== "object") continue;
      const c = entry as Record<string, unknown>;
      if (c.type !== "web_search_result_location" || typeof c.url !== "string" || typeof c.cited_text !== "string") continue;
      let url: URL;
      try { url = new URL(c.url); } catch { continue; }
      if (url.protocol !== "https:" || !["www.ebay.com", "ebay.com"].includes(url.hostname)) continue;
      const id = url.pathname.match(/^\/itm\/(?:[^/]+\/)?(\d{9,15})\/?$/)?.[1];
      if (!id) continue;
      const evidence = c.cited_text.trim();
      if (!/\b(?:sold on|sold for|sold price|sold listing|sold item|sold\s+[A-Z][a-z]{2}\s+\d{1,2}|this item (?:has )?sold)\b/i.test(evidence)) continue;
      if (/\b(?:unsold|not sold|sold out|best offer|shipping|postage|asking|buy it now|starting bid|CAD|AUD|GBP|EUR)\b/i.test(evidence)) continue;
      const amounts = [...evidence.matchAll(/(?:US\s*)?\$\s*(\d{1,6}(?:,\d{3})*(?:\.\d{2})?)(?![\d.])/g)];
      if (amounts.length !== 1) continue;
      const price = Number(amounts[0][1].replace(/,/g, ""));
      if (!Number.isFinite(price) || price <= 0) continue;
      rows.set(id, { url: "https://www.ebay.com/itm/" + id, title: typeof c.title === "string" ? c.title.slice(0, 200) : "eBay item", evidence: evidence.slice(0, 300), price });
    }
  }
  return [...rows.values()].slice(0, 15);
}
