/**
 * Where Reels and posts are counted in a browser (feedCount.ts), for the float timer: a Reel or Short
 * on screen pops up the Reels pill; feeds and post pages show the posts pill.
 */
import { scrollItemOf, seenKindOf } from '../../shared/limits'

const host = (url: string) => { try { return new URL(url).hostname.replace(/^(www|m|mobile|old|new|sh)\./, '') } catch { return '' } }

/** A Reel or Short is on screen (its address says so). */
export function reelHereAt(url: string): boolean {
  const item = scrollItemOf(url)
  return !!item && seenKindOf(item, url) === 'reel'
}

/** Posts are counted on this page: Reddit, X, Instagram, Threads and Facebook, but not a Reel or Short. */
export function postsCountedAt(url: string): boolean {
  const h = host(url)
  return ['reddit.com', 'x.com', 'twitter.com', 'instagram.com', 'threads.com', 'threads.net', 'facebook.com'].includes(h) && !reelHereAt(url)
}
