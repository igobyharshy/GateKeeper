// The one Vite build flag the app reads (tsconfig has "types": [], so vite/client isn't loaded).
interface ImportMeta {
  readonly env: { readonly DEV: boolean }
}
