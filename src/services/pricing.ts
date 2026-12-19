export function paise(raw: string): number | null {
  const clean = raw.trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function prices(original: string, offer: string) {
  const original_price = paise(original),
    discount_price = offer.trim() ? paise(offer) : null;
  if (original_price === null || (offer.trim() && discount_price === null))
    throw Error(
      "Enter prices from ₹0 to ₹99,99,99,999.99 with up to two decimal places.",
    );
  if (discount_price !== null && discount_price > original_price)
    throw Error("Discount price cannot exceed original price.");
  return {
    original_price,
    discount_price,
    discount_percent:
      original_price && discount_price !== null
        ? Math.round(
            ((original_price - discount_price) * 10000) / original_price,
          ) / 100
        : 0,
  };
}
