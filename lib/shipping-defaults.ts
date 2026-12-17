import type { AccountOptions } from "./ebay/publish";
import type { ShippingSelection } from "./validation";

// Never choose another seller's shipping, return, payment, or location policy.
// Preserve the user's explicit selections. New listings require a choice.
export function applyShippingDefaults(
  current: Partial<ShippingSelection>,
  _options: AccountOptions,
): Partial<ShippingSelection> {
  return { ...current };
}
