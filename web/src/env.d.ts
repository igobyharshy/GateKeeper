// The one Vite build flag the app reads (tsconfig has "types": [], so vite/client isn't loaded).
interface ImportMeta {
  readonly env: { readonly DEV: boolean }
  /** Vite's import.meta.glob (the /dev/settings pages register their screens with it). */
  glob<T>(pattern: string, options: { eager: true }): Record<string, T>
}

// Mobile revamp S1 is live (Build 37 + S1).
// Partners on the phone (Variation A) is live.
// Settings on phones revamp: preview on the settings-revamp branch.
