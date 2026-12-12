// The Vite build flags the app reads (tsconfig has "types": [], so vite/client isn't loaded).
interface ImportMeta {
  /** VITE_VERCEL_ENV: set by Vercel on its builds ('preview' for a pull request's). */
  readonly env: { readonly DEV: boolean; readonly VITE_VERCEL_ENV?: string }
}

// Mobile revamp S1 is live (Build 37 + S1).
// Partners on the phone (Variation A) is live.
// Settings on phones revamp is live.
