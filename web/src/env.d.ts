// The Vite build flags the app reads (VITE_VERCEL_ENV is set by Vercel) (tsconfig has "types": [], so vite/client isn't loaded).
interface ImportMeta {
  readonly env: { readonly DEV: boolean; readonly VITE_VERCEL_ENV?: string }
}

// Mobile revamp S1 is live (Build 37 + S1).
// Partners on the phone (Variation A) is live.
// Settings on phones revamp is live.
