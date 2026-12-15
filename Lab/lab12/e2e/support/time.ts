/** Tomorrow's date at `hhmm` local time, as the `datetime-local` input value `YYYY-MM-DDTHH:mm`. */
export function tomorrowAt(hhmm: string): string {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  const yyyy = String(date.getFullYear())
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}T${hhmm}`
}

/** The ISO 8601 instant the client sends for a `datetime-local` value. */
export function toIso(localDateTime: string): string {
  return new Date(localDateTime).toISOString()
}
