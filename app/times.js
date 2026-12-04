// R5: times in the viewer's own time zone and locale order (dd/mm for EU locales, mm/dd for en-US).
// `locale` and `timeZone` default to the viewer's browser; tests pass them in.

/** "04/12 21:30" (en-GB), "04.12., 21:30" (de-DE), "12/04, 9:30 PM" (en-US), in the viewer's zone. */
export function localTime(iso, { locale, timeZone } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(d);
}

/** The viewer's zone in short form, for the tooltip: "GMT+13", "CET". */
export function zoneName(iso, { locale, timeZone } = {}) {
  const parts = new Intl.DateTimeFormat(locale, { timeZoneName: 'short', timeZone }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
}
