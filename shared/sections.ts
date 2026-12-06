// App sections a profile can block on a phone (Reels, Shorts, Status…), with the same ids as the
// phone app's catalog (app/.../catalog/Catalog.kt). Profiles keep them in config.phone.sections.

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
