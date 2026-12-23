/** Round half-up to the cent. Component costs are rounded before they are added. */
export function cents(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
}

export function nonNeg(n: number | null | undefined): number {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return 0;
  return n;
}

export function optNonNeg(n: number | null | undefined): number | null {
  if (n == null) return null;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return n < 0 ? 0 : n;
}

const moneyFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return moneyFormat.format(cents(n));
}

export function formatPlain(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return numberFormat.format(n);
}

/** `ratio` is a true ratio: 0.5 → "50.00%". */
export function formatRatio(ratio: number, digits = 2): string {
  if (!Number.isFinite(ratio)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(ratio);
}

export function formatSignedMoney(n: number): string {
  const rounded = cents(n);
  if (rounded > 0) return `+${formatMoney(rounded)}`;
  if (rounded < 0) return `−${formatMoney(Math.abs(rounded))}`;
  return formatMoney(0);
}

export function formatSignedRatio(ratio: number | null): string {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  const text = formatRatio(Math.abs(ratio));
  if (ratio > 0.0000001) return `+${text}`;
  if (ratio < -0.0000001) return `−${text}`;
  return formatRatio(0);
}
