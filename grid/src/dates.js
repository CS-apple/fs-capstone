// Helpers for grid dates ("YYYY-MM-DD", a UTC day). They work on the string, so the
// device time zone can't shift them.

// The day before `date`.
export function previousDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

// "2026-12-05" -> "12/05/26"
export function formatShareDate(date) {
  const [y, m, d] = date.split('-');
  return `${m}/${d}/${y.slice(2)}`;
}
