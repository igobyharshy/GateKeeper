// What the phone app knows by name, kept the same as its catalog (app/.../catalog/Catalog.kt):
// app sections a profile can close (config.phone.sections), and the browsers and social apps
// keywords are looked for in (config.phone.keywordApps).

export interface SectionDef { id: string; pkg: string; appName: string; name: string; isHomeFeed?: boolean }
export const SECTIONS: SectionDef[] = [
  { id: 'ig_reels', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Reels' },
  { id: 'ig_explore', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Explore' },
  { id: 'ig_search', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Search' },
  { id: 'ig_stories', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Stories' },
  { id: 'ig_home', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Home feed', isHomeFeed: true },
  { id: 'yt_shorts', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Shorts' },
  { id: 'yt_search', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Search' },
  { id: 'yt_home', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Home feed', isHomeFeed: true },
  { id: 'yt_comments', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Comments' },
  { id: 'wa_status', pkg: 'com.whatsapp', appName: 'WhatsApp', name: 'Status' },
  { id: 'sc_spotlight', pkg: 'com.snapchat.android', appName: 'Snapchat', name: 'Spotlight' },
  { id: 'sc_stories', pkg: 'com.snapchat.android', appName: 'Snapchat', name: 'Stories' },
  { id: 'tg_search', pkg: 'org.telegram.messenger', appName: 'Telegram', name: 'Search' },
  { id: 'fb_reels', pkg: 'com.facebook.katana', appName: 'Facebook', name: 'Reels' },
]

/** Browsers the phone reads (address bar, page title, page text). */
export const PHONE_BROWSERS: [pkg: string, name: string][] = [
  ['com.android.chrome', 'Chrome'], ['org.mozilla.firefox', 'Firefox'], ['app.vanadium.browser', 'Vanadium'],
  ['com.brave.browser', 'Brave'], ['com.microsoft.emmx', 'Edge'], ['com.sec.android.app.sbrowser', 'Samsung Internet'],
  ['com.duckduckgo.mobile.android', 'DuckDuckGo'], ['com.vivaldi.browser', 'Vivaldi'], ['com.opera.browser', 'Opera'],
  ['com.opera.gx', 'Opera GX'], ['com.opera.mini.native', 'Opera Mini'], ['org.mozilla.firefox_beta', 'Firefox Beta'],
  ['org.mozilla.fenix', 'Firefox Nightly'], ['org.mozilla.focus', 'Firefox Focus'], ['org.torproject.torbrowser', 'Tor Browser'],
  ['io.github.forkmaintainers.iceraven', 'Iceraven'], ['us.spotco.fennec_dos', 'Mull'], ['org.ironfoxoss.ironfox', 'IronFox'],
  ['com.chrome.beta', 'Chrome Beta'], ['com.chrome.dev', 'Chrome Dev'], ['com.kiwibrowser.browser', 'Kiwi'],
  ['org.cromite.cromite', 'Cromite'], ['com.ecosia.android', 'Ecosia'], ['com.sec.android.app.sbrowser.beta', 'Samsung Internet Beta'],
]

/** Social apps keywords are looked for in by default. */
export const PHONE_SOCIAL: [pkg: string, name: string][] = [
  ['com.instagram.android', 'Instagram'], ['com.google.android.youtube', 'YouTube'], ['com.twitter.android', 'X'],
  ['com.reddit.frontpage', 'Reddit'], ['com.facebook.katana', 'Facebook'], ['com.zhiliaoapp.musically', 'TikTok'],
  ['com.snapchat.android', 'Snapchat'], ['com.instagram.barcelona', 'Threads'], ['com.pinterest', 'Pinterest'],
  ['com.linkedin.android', 'LinkedIn'], ['org.telegram.messenger', 'Telegram'],
]
