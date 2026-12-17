/** Dates as text. Making a formatter is slow (a few ms on a phone) and using one is not, so each kind is made once. */
const formatter = (options: Intl.DateTimeFormatOptions) => {
  let f: Intl.DateTimeFormat | null = null
  return (d: Date | number) => (f ??= new Intl.DateTimeFormat(undefined, options)).format(d)
}

/** 5 Mar */
export const dayMonth = formatter({ day: 'numeric', month: 'short' })
/** Thursday 5 March */
export const weekdayDate = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
