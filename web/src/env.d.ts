// The one Vite build flag the app reads (tsconfig has "types": [], so vite/client isn't loaded).
interface ImportMeta {
  readonly env: { readonly DEV: boolean }
}

// Mobile revamp S1 is live (Build 37 + S1).
// Partners on the phone (Variation A) is live.
// Settings on phones revamp is live.
