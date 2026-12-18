// Dates for the shop are Singapore dates, written YYYY-MM-DD.
export const sgToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) =>
  new Date(Date.parse(iso + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
export const isIsoDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
/** The Singapore date of a timestamp. */
export const sgDate = (ts: string) => new Date(Date.parse(ts) + 8 * 3600e3).toISOString().slice(0, 10);

/** Orders need this many days' notice (the same rule the product pages state). */
export const LEAD_DAYS = 3;
export const MAX_DAYS_AHEAD = 180;
export const orderRef = (o: { order_no: number }) => `AM-${o.order_no}`;
