const moneyFormat = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const pickupFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function money(cents: number) {
  return moneyFormat.format(cents / 100);
}

export function dateTime(iso: string) {
  return pickupFormat.format(new Date(iso));
}

export function localInputTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
