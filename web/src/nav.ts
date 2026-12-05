/** In the Android app, Blocking and phone profiles are native screens: hand those addresses over. */
export function openPath(nav: (p: string) => void, path: string) {
  const a = (window as any).GatekeeperAndroid
  if (a?.open && a.open(path)) return
  nav(path)
}
