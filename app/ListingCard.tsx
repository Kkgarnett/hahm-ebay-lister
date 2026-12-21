"use client";

import { DraftControls } from "./DraftControls";
import { shippingEstimate, RATE_SOURCE, RATE_EFFECTIVE, RATE_EXPIRES } from "@/lib/shipping-estimate";
import { listingHtml } from "@/lib/listing-html";
import { apiPost } from "@/lib/api-client";
import type { SoldCandidate } from "@/lib/sold-evidence";
import { draftIssues } from "@/lib/client-review";
import { useEffect, useMemo, useState } from "react";
import { SIZE_REQUIRED_CATEGORIES } from "@/lib/categories";
import type { ItemGroup, ListingResult, Photo } from "@/lib/types";

const TITLE_LIMIT = 80;

// eBay's pre-owned condition tiers, matching the values the model returns.
const CONDITIONS: { value: string; label: string }[] = [
  { value: "NEW_WITH_TAGS", label: "New with tags" },
  { value: "NEW_NO_TAGS", label: "New without tags" },
  { value: "NEW_WITH_DEFECTS", label: "New with defects" },
  { value: "EXCELLENT", label: "Pre-owned · Excellent" },
  { value: "VERY_GOOD", label: "Pre-owned · Very good" },
  { value: "GOOD", label: "Pre-owned · Good" },
  { value: "FAIR", label: "Pre-owned · Fair" },
  { value: "FOR_PARTS_OR_NOT_WORKING", label: "For parts / not working" },
];

function formatPrice(value: ListingResult["suggested_price"]): string {
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (n === undefined || Number.isNaN(n)) return "$0.00";
  return `$${n.toFixed(2)}`;
}

function priceToInput(value: ListingResult["suggested_price"]): string {
  const n = typeof value === "string" ? parseFloat(value) : value;
  return n === undefined || Number.isNaN(n) ? "" : String(n);
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      className="btn-ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {copied ? "✓ Copied" : `📋 Copy ${label}`}
    </button>
  );
}

// User-reviewed sold prices only. Never mix asking prices, shipping, or estimates into this sample.
function SoldResearch({ listing, onPrice }: { listing: ListingResult; onPrice: (price: number) => void }) {
  const model = listing.item_specifics?.Model || listing.item_specifics?.MPN || "";
  const initialQuery = model && !/^(unknown|does not apply|unbranded|n\/a)$/i.test(model)
    ? [listing.brand, model, listing.item_type].filter(Boolean).join(" ")
    : [...new Set([listing.brand, listing.item_type, ...(listing.search_terms ?? []).slice(0, 1)].filter(Boolean).join(" ").split(/\s+/).map((s) => s.toLowerCase()))].join(" ") || listing.title;
  const [query, setQuery] = useState(initialQuery);
  const [raw, setRaw] = useState("");
  const [candidates, setCandidates] = useState<SoldCandidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function research() {
    if (busy || !query.trim()) return;
    setBusy(true); setCandidates([]); setSelected([]); setNotice("");
    try {
      const response = await apiPost("/api/sold-research", { query, condition: listing.condition, confirmCost: true });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error || "Research unavailable.");
      setCandidates(data.candidates ?? []);
      setNotice(data.candidates?.length ? "Review the source and select only matching sales." : "No explicit sold-price evidence found. Use the free sold search.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Research unavailable."); }
    finally { setBusy(false); }
  }
  const selectedPrices = candidates.filter((c) => selected.includes(c.url)).map((c) => c.price).sort((a,b) => a-b);
  const index = Math.floor(selectedPrices.length / 2);
  const selectedMedian = selectedPrices.length ? selectedPrices.length % 2 ? selectedPrices[index] : (selectedPrices[index - 1] + selectedPrices[index]) / 2 : 0;
  const tokens = raw.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean);
  const prices = tokens.map((v) => /^\$?\s*\d+(?:\.\d{1,2})?$/.test(v) ? Number(v.replace(/[$\s]/g, "")) : NaN);
  const valid = prices.length > 0 && prices.every((v) => Number.isFinite(v) && v > 0);
  const sorted = valid ? [...prices].sort((a, b) => a - b) : [];
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length ? (sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2) : 0;
  const url = "https://www.ebay.com/sch/i.html?" + new URLSearchParams({ _nkw: query, LH_Sold: "1", LH_Complete: "1" }).toString();
  return (
    <div className="result-field">
      <label>eBay sold-price research</label>
      <input aria-label="Sold item search terms" type="text" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p><a href={url} target="_blank" rel="noopener noreferrer">Open eBay sold items ↗</a></p>
      <button type="button" disabled={busy || !query.trim()} onClick={research}>{busy ? "Researching…" : "AI search for sold evidence (paid)"}</button>
      <p className="note">Optional: up to two web searches (2¢ search fees maximum, plus AI token charges). No automatic paid calls. Public search results may not expose sold prices.</p>
      {notice && <p className="note">{notice}</p>}
      {candidates.map((c) => <div key={c.url}>
        <label><input type="checkbox" checked={selected.includes(c.url)} onChange={(e) => setSelected((old) => e.target.checked ? [...old, c.url] : old.filter((u) => u !== c.url))} /> ${c.price.toFixed(2)} — <a href={c.url} target="_blank" rel="noopener noreferrer">{c.title}</a></label>
        <p className="note">{c.evidence}</p>
      </div>)}
      {selectedPrices.length > 0 && <button type="button" onClick={() => onPrice(Number(selectedMedian.toFixed(2)))}>Use reviewed sold median ${selectedMedian.toFixed(2)} ({selectedPrices.length})</button>}
      <label>Matching sold item prices (USD)</label>
      <textarea aria-label="Matching sold item prices" rows={2} value={raw} placeholder="24.99, 29.99, 35.00" onChange={(e) => setRaw(e.target.value)} />
      <p className="note">Enter only the sold item prices of comparable items in the same condition. Exclude shipping, price ranges and hidden accepted offers. This manual fallback does not fetch or verify results automatically.</p>
      {tokens.length > 0 && !valid && <p className="note note-error">Enter positive prices separated by commas or new lines.</p>}
      {valid && <><p>{sorted.length} reviewed sold {sorted.length === 1 ? "price" : "prices"} · median ${median.toFixed(2)} · range ${sorted[0].toFixed(2)}–${sorted[sorted.length - 1].toFixed(2)}</p><button type="button" onClick={() => onPrice(Number(median.toFixed(2)))}>Use sold median ${median.toFixed(2)}</button></>}
    </div>
  );
}

interface ListingCardProps {
  group: ItemGroup;
  photoById: (id: string) => Photo | undefined;
  ebayConnected: boolean;
  onGroupEdit: (id: string, patch: Partial<ItemGroup>) => void;
  onEdit: (groupId: string, patch: Partial<ListingResult>) => void;
  onRenameSku: (groupId: string, sku: string) => void;
  onRetry: (groupId: string) => void;
  onPost: (groupId: string) => void;
}

export function ListingCard({
  group,
  photoById,
  ebayConnected,
  onEdit,
  onGroupEdit,
  onRenameSku,
  onRetry,
  onPost,
}: ListingCardProps) {
  const [open, setOpen] = useState(true);
  const listing = group.listing;
  const postage = listing ? shippingEstimate(listing, group.shipping) : undefined;
  const cover = photoById(group.photoIds[0]);

  const specifics = useMemo(() => {
    const entries = Object.entries(listing?.item_specifics ?? {});
    return entries.filter(
      ([k, v]) => v && String(v).trim() !== "" && !k.startsWith("---"),
    );
  }, [listing?.item_specifics]);

  const titleLen = listing?.title?.length ?? 0;

  // eBay's size standardization blocks apparel/footwear listings that are
  // missing a Size, so flag those for the seller before they post.
  const sizeRequired = SIZE_REQUIRED_CATEGORIES.has(listing?.category ?? "");
  const sizeMissing = sizeRequired && !(listing?.size ?? "").trim();

  // Publishing refuses a missing/zero price (no more invented defaults), so
  // flag it here the same way size is flagged — before the seller hits Post.
  const priceNum =
    typeof listing?.suggested_price === "string"
      ? parseFloat(listing.suggested_price)
      : listing?.suggested_price;
  const priceMissing =
    group.status === "done" &&
    (priceNum === undefined || Number.isNaN(priceNum) || priceNum <= 0);

  return (
    <article className={`listing-card status-${group.status}`}>
      <header className="listing-card-head" onClick={() => setOpen((o) => !o)}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="listing-cover" src={cover.previewUrl} alt="" />
        )}
        <div className="listing-card-title">
          <strong>
            {group.sku && <span className="sku-tag">{group.sku}</span>}
            {listing?.title || group.name}
          </strong>
          <span className="listing-card-sub">
            {group.status === "writing" && (
              <>
                <span className="spinner small" aria-hidden="true" /> Writing…
              </>
            )}
            {group.status === "done" &&
              (priceMissing ? (
                <span style={{ color: "var(--color-danger)" }}>
                  ⚠️ needs a price
                </span>
              ) : (
                <>
                  {formatPrice(listing?.suggested_price)} ·{" "}
                  {draftIssues(group).length ? "needs review" : "ready"}
                </>
              ))}
            {group.status === "error" && (
              <span style={{ color: "var(--color-danger)" }}>
                ⚠️ {group.error || "Failed"}
              </span>
            )}
            {group.status === "idle" && "Waiting…"}
          </span>
        </div>
        {group.status === "error" ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={(e) => {
              e.stopPropagation();
              onRetry(group.id);
            }}
          >
            ↻ Retry
          </button>
        ) : (
          <span className="chevron" aria-hidden="true">
            {open ? "▾" : "▸"}
          </span>
        )}
      </header>

      {open && listing && group.status === "done" && (
        <fieldset
          className="listing-card-body"
          disabled={
            group.postStatus === "posted" || group.postStatus === "posting"
          }
        >
          <div className="result-field">
            <label>
              Title
              <span className={`count${titleLen > TITLE_LIMIT ? " over" : ""}`}>
                {titleLen}/{TITLE_LIMIT}
              </span>
            </label>
            <input
              type="text"
              className="title-input"
              value={listing.title}
              onChange={(e) => onEdit(group.id, { title: e.target.value })}
            />
            <div className="copy-row">
              <CopyButton text={listing.title} label="title" />
            </div>
          </div>

          <div className="meta-row">
            {/* SKU stays editable up until the item is posted, so a SKU fix
                never requires going back and re-writing listings (issue #30). */}
            <div className="stat editable">
              <label className="k" htmlFor={`sku-${group.id}`}>
                SKU
              </label>
              <input
                id={`sku-${group.id}`}
                type="text"
                className="size-input"
                value={group.sku}
                disabled={group.postStatus === "posted"}
                onChange={(e) => onRenameSku(group.id, e.target.value)}
              />
            </div>
            <div
              className={`stat editable${priceMissing ? " needs-attention" : ""}`}
            >
              <label className="k" htmlFor={`price-${group.id}`}>
                Price
              </label>
              <div className="price-input">
                <span aria-hidden="true">$</span>
                <input
                  id={`price-${group.id}`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={priceToInput(listing.suggested_price)}
                  onChange={(e) =>
                    onEdit(group.id, {
                      suggested_price:
                        e.target.value === "" ? "" : Number(e.target.value),
                    })
                  }
                />
              </div>
              {group.comps?.ok && group.comps.median !== undefined && (
                <span className="comps-line" title={group.comps.basis}>
                  Market: {group.comps.count} similar active listings, $
                  {group.comps.low?.toFixed(0)}–${group.comps.high?.toFixed(0)}
                  {" · "}
                  <button
                    type="button"
                    className="comps-use"
                    onClick={() =>
                      onEdit(group.id, {
                        suggested_price:
                          group.comps!.listPrice ?? group.comps!.median,
                      })
                    }
                  >
                    {/* listPrice = median + the deployment's storewide markup */}
                    {group.comps.listPrice !== undefined
                      ? `use $${group.comps.listPrice.toFixed(2)} (median + markup)`
                      : `use median $${group.comps.median.toFixed(2)}`}
                  </button>
                </span>
              )}
            </div>
            <div className="stat editable">
              <label className="k" htmlFor={`cond-${group.id}`}>
                Condition
              </label>
              <select
                id={`cond-${group.id}`}
                value={listing.condition ?? "GOOD"}
                onChange={(e) =>
                  onEdit(group.id, {
                    condition: e.target.value,
                    ebay_condition: "",
                  })
                }
              >
                {/* Keep an unexpected model value selectable rather than losing it. */}
                {listing.condition &&
                  !CONDITIONS.some((c) => c.value === listing.condition) && (
                    <option value={listing.condition}>
                      {listing.condition.replace(/_/g, " ")}
                    </option>
                  )}
                {CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            {listing.brand && (
              <div className="stat">
                <div className="k">Brand</div>
                <div className="v">{listing.brand}</div>
              </div>
            )}
            {(sizeRequired || listing.size) && (
              <div
                className={`stat editable${sizeMissing ? " needs-attention" : ""}`}
              >
                <label className="k" htmlFor={`size-${group.id}`}>
                  Size
                </label>
                <input
                  id={`size-${group.id}`}
                  type="text"
                  className="size-input"
                  value={listing.size ?? ""}
                  placeholder={sizeRequired ? "e.g. M, 32x34, 10.5" : "—"}
                  onChange={(e) => onEdit(group.id, { size: e.target.value })}
                />
              </div>
            )}
          </div>

          {sizeMissing && (
            <p className="size-warning" role="alert">
              ⚠️ No size found on the tag. eBay now blocks apparel listings
              without a standard size — check the photos or measure the item,
              then fill in Size above before posting.
            </p>
          )}

          {priceMissing && (
            <p className="size-warning" role="alert">
              ⚠️ No price yet — the analysis couldn&rsquo;t estimate one for
              this item. Set a price above before posting
              {group.comps?.ok ? " (see the market check under Price)" : ""}.
            </p>
          )}

          <div className="result-field">
            <label>Description</label>
            <textarea
              value={listing.description}
              onChange={(e) =>
                onEdit(group.id, { description: e.target.value })
              }
              rows={8}
            />
            <div className="copy-row">
              <CopyButton text={listing.description} label="description" />
            </div>
          </div>

          <div className="result-field">
            <label htmlFor={`condition-notes-${group.id}`}>{listing.condition === "NEW_WITH_TAGS" || listing.condition === "NEW_NO_TAGS" ? "Condition notes (optional for new items)" : "Condition description — copy into eBay condition box"}</label>
            {listing.condition !== "NEW_WITH_TAGS" && listing.condition !== "NEW_NO_TAGS" && !listing.condition_notes?.trim() && <p className="size-warning" role="alert">Add a buyer-facing description of the actual condition and any flaws before publishing.</p>}
            <textarea
              id={`condition-notes-${group.id}`}
              rows={3}
              value={listing.condition_notes ?? ""}
              placeholder="Describe visible wear, flaws, missing parts, and actual testing results. Do not guess."
              onChange={(e) => onEdit(group.id, { condition_notes: e.target.value })}
            />
            <div className="copy-row">
              <CopyButton text={listing.condition_notes ?? ""} label="condition box" />
              <CopyButton text={listingHtml(listing, group.shipping?.weightOz)} label="HTML description" />
            </div>
          </div>

          <div className="result-field">
            <label>Crossposting tags</label>
            <textarea
              rows={2}
              defaultValue={(listing.seo_keywords ?? []).join(", ")}
              key={`${group.id}-${(listing.seo_keywords ?? []).join(",")}`}
              onBlur={(e) => onEdit(group.id, { seo_keywords: e.target.value.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 10) })}
            />
            <div className="copy-row">
              <CopyButton text={(listing.seo_keywords ?? []).join(", ")} label="tags" />
            </div>
          </div>

          <div className="result-field">
            <label>Shipping estimate — packing guide only</label>
            {postage?.lowOz !== undefined && postage.highOz !== undefined && <p className="note">{postage.hasActual ? "Entered packed weight" : "Estimated packed weight"}: {postage.lowOz === postage.highOz ? postage.lowOz : postage.lowOz + "–" + postage.highOz} oz{postage.dimensions.length === 3 && (" · " + (postage.actualDimensions ? "entered" : "estimated") + " package " + postage.dimensions.join(" × ") + " in")}</p>}
            {postage?.quote ? <>
              <p><strong>Estimated USPS Ground Advantage commercial postage: ${postage.quote.low.toFixed(2)}–${postage.quote.high.toFixed(2)}</strong></p>
              <p className="note">Published weight-based rates across zones 1–9. Not an eBay negotiated rate or a guaranteed quote. Actual destination, packed size, special handling and discounts may change the cost.</p>
              <p className="note"><a href={RATE_SOURCE} target="_blank" rel="noopener noreferrer">USPS Notice 123</a> · rates effective {RATE_EFFECTIVE}; estimates expire {RATE_EXPIRES}.</p>
            </> : <p className="note">No reliable automatic package estimate. Enter actual packed weight and all three dimensions under Shipping and returns to calculate postage.</p>}
            <p><a href="https://postcalc.usps.com/" target="_blank" rel="noopener noreferrer">Check USPS postage for the actual package and destination ↗</a></p>
            <p className="note">This link opens the carrier calculator; the lister does not fetch a shipping quote automatically.</p>
            <p className="note">Estimate, not a measured weight or carrier quote. Confirm the actual packed weight and dimensions below before posting. Postage depends on the carrier, service and destination.</p>
          </div>

          <SoldResearch key={group.id} listing={listing} onPrice={(price) => onEdit(group.id, { suggested_price: price })} />

          <button type="button" onClick={() => onRetry(group.id)}>
            Re-analyze selected photos (replaces this draft)
          </button>
          <DraftControls
            group={group}
            photoById={photoById}
            onGroupEdit={onGroupEdit}
          />
          {/* eBay posting */}
          {group.postStatus === "posted" ? (
            <>
              <p className="post-result ok">
                ✅ Posted to eBay
                {group.listingId ? (
                  <>
                    {" "}
                    ·{" "}
                    <a
                      href={`https://www.ebay.com/itm/${group.listingId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View listing ↗
                    </a>
                  </>
                ) : null}
              </p>
              {(group.postWarnings ?? []).map((w) => (
                <p className="post-result warn" key={w}>
                  ⚠️ {w}
                </p>
              ))}
            </>
          ) : ebayConnected ? (
            <div className="post-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onPost(group.id)}
                disabled={
                  group.postStatus === "posting" ||
                  draftIssues(group).length > 0
                }
              >
                {group.postStatus === "posting" ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> Posting to
                    eBay…
                  </>
                ) : (
                  "🚀 Post this to eBay"
                )}
              </button>
              {group.postStatus === "error" && group.postError && (
                <p className="post-result err">⚠️ {group.postError}</p>
              )}
            </div>
          ) : (
            <p className="post-hint">
              Connect eBay (top of page) to post this listing.
            </p>
          )}
        </fieldset>
      )}
    </article>
  );
}
