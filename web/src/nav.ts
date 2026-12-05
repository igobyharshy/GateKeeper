/** In the Android app, Blocking and phone profiles are native screens: hand those addresses over. */
export function openPath(nav: (p: string) => void, path: string) {
  if (window.GatekeeperAndroid?.open?.(path)) return
  nav(path)
}
