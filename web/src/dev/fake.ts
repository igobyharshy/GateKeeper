// Fake data for the /dev/settings pages only. Invented names, no real account.
export const LONG = 'A really quite long name that keeps going past the edge of the screen'
export const LONG_EMAIL = 'someone.with.a.very.long.address.for.testing@example-domain.com'
export const noop = () => {}
/** What the dev page does with a save: fine, or fails like a dropped connection. */
export const failing = (state: string) => state === 'error'
