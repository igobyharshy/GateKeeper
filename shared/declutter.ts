/**
 * Hide distractions: switch off parts of YouTube, Instagram, Reddit and Twitter in every browser with the
 * extension (the features of Unhook and IGPlus, rebuilt for Gatekeeper, plus our own for Reddit). Kept in `settings.distractions`:
 *
 *   { youtube: { on: true, feed: true, shorts: true }, instagram: { on: true, reels: true } }
 *
 * Strict Mode: while it's locked the database lets a switch go from off to on, never back
 * (strict_guard_settings), and the dashboard greys out switches that are on.
 */

export type SiteId = 'youtube' | 'instagram' | 'reddit' | 'twitter'

export interface HideOption {
  key: string
  label: string
  /** One short line under the label, when the label alone isn't clear. */
  sub?: string
  /** Shown indented under this option; hiding the parent already covers it. */
  parent?: string
  /** Shown indented under this option, and only works while that one is on. */
  needs?: string
}

export interface HideGroup {
  title: string
  options: HideOption[]
}

export interface HideSite {
  id: SiteId
  name: string
  domain: string
  line: string
  groups: HideGroup[]
}

/** Per site: `on` (the site's main switch) plus one boolean per option. */
/** Per site, plus `adult` (Block adult content: on, safeSearch, redditNsfw; see adult.ts). */
export type Distractions = Partial<Record<SiteId | 'adult', Record<string, boolean>>>

export const HIDE_SITES: HideSite[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    domain: 'youtube.com',
    line: 'Recommendations, Shorts, comments, autoplay and more',
    groups: [
      {
        title: 'Home',
        options: [
          { key: 'feed', label: 'Hide the home feed', sub: 'No recommended videos on the home page' },
          { key: 'homeToSubs', label: 'Open Subscriptions instead of Home', sub: 'The logo and Home link go to your subscriptions', needs: 'feed' },
        ],
      },
      {
        title: 'Watching a video',
        options: [
          { key: 'sidebar', label: 'Hide the sidebar', sub: 'Everything to the right of the video' },
          { key: 'related', label: 'Hide recommended videos', parent: 'sidebar' },
          { key: 'chat', label: 'Hide live chat', parent: 'sidebar' },
          { key: 'playlist', label: 'Hide the playlist', parent: 'sidebar' },
          { key: 'fundraiser', label: 'Hide fundraisers', parent: 'sidebar' },
          { key: 'endscreen', label: 'Hide end screen videos', sub: 'The wall of videos when one ends' },
          { key: 'endcards', label: 'Hide end screen cards', sub: 'The video and channel tiles over the last seconds' },
          { key: 'autoplay', label: 'Turn off autoplay', sub: 'The next video doesn’t start by itself' },
          { key: 'annotations', label: 'Turn off info cards and annotations' },
          { key: 'info', label: 'Hide video info', sub: 'Title, channel, buttons and description' },
          { key: 'actions', label: 'Hide the buttons bar', sub: 'Like, share, download, save', parent: 'info' },
          { key: 'channel', label: 'Hide the channel', parent: 'info' },
          { key: 'description', label: 'Hide the description', parent: 'info' },
          { key: 'comments', label: 'Hide comments' },
          { key: 'commentPhotos', label: 'Hide profile photos in comments', parent: 'comments' },
          { key: 'merch', label: 'Hide merch, tickets and offers' },
        ],
      },
      {
        title: 'Everywhere',
        options: [
          { key: 'shorts', label: 'Hide Shorts', sub: 'Shelves, tabs, search results and the Shorts button' },
          { key: 'mixes', label: 'Hide mixes', sub: 'Endless auto-made playlists' },
          { key: 'searchExtras', label: 'Hide unrelated search results', sub: '“People also watched”, “For you” and similar shelves' },
          { key: 'searchHistory', label: 'Hide your past searches', sub: 'Your old searches in the search box suggestions' },
          { key: 'explore', label: 'Hide Explore and Trending', sub: 'Opening them goes to Home' },
          { key: 'moreYt', label: 'Hide “More from YouTube”', sub: 'In the side menu' },
          { key: 'subscriptions', label: 'Hide Subscriptions', sub: 'Opening them goes to Home' },
          { key: 'header', label: 'Hide the top bar', sub: 'Logo, search and buttons at the top' },
          { key: 'notifications', label: 'Hide notifications', sub: 'The bell, and the (3) count in the tab title', parent: 'header' },
        ],
      },
    ],
  },
  {
    id: 'instagram',
    name: 'Instagram',
    domain: 'instagram.com',
    line: 'Reels, Explore, Stories, suggestions and more',
    groups: [
      {
        title: 'Pages',
        options: [
          { key: 'reels', label: 'Block Reels', sub: 'The Reels page, its button, and reels on profiles' },
          { key: 'explore', label: 'Block Explore', sub: 'The Explore page and its button' },
          { key: 'followingOnly', label: 'Only people you follow', sub: 'Home shows the Following feed, no suggested posts' },
          { key: 'feed', label: 'Hide the feed', sub: 'Home shows no posts at all' },
          { key: 'homeToInbox', label: 'Open Messages instead of Home' },
        ],
      },
      {
        title: 'Stories',
        options: [
          { key: 'storiesHome', label: 'Hide Stories on Home', sub: 'The row of circles at the top' },
          { key: 'storiesAll', label: 'Block Stories everywhere', sub: 'Also on profiles; story links go to Home' },
        ],
      },
      {
        title: 'Messages and badges',
        options: [
          { key: 'badgesGray', label: 'Gray badges', sub: 'New-message and notification counts in gray, not red' },
          { key: 'badgesHide', label: 'Hide badges', sub: 'No new-message or notification counts' },
          { key: 'notes', label: 'Hide Notes', sub: 'The bubbles above your chats' },
          { key: 'metaButton', label: 'Hide “Also from Meta”' },
        ],
      },
      {
        title: 'Calmer Instagram',
        options: [
          { key: 'vanity', label: 'Hide likes and follower counts' },
          { key: 'comments', label: 'Hide comments' },
          { key: 'grayscale', label: 'Black and white' },
          { key: 'square', label: 'Square corners', sub: 'Profile pictures and buttons lose their rounding' },
          { key: 'noVideos', label: 'Block all videos', sub: 'Saves data, and reels stop playing' },
          { key: 'noImages', label: 'Block all images', sub: 'Saves data; posts become blank' },
        ],
      },
    ],
  },
  {
    id: 'reddit',
    name: 'Reddit',
    domain: 'reddit.com',
    line: 'Popular, recommended posts, comments, votes and more',
    groups: [
      {
        title: 'Home',
        options: [
          { key: 'joinedOnly', label: 'Only communities you joined', sub: 'Home shows no recommended posts and nothing from communities you haven’t joined' },
          { key: 'communityRecs', label: 'Hide suggested communities', sub: '“Communities you may like” in feeds and on posts' },
          { key: 'feed', label: 'Hide the home feed', sub: 'Home shows no posts at all' },
        ],
      },
      {
        title: 'Feeds and pages',
        options: [
          { key: 'popular', label: 'Block Popular', sub: 'The Popular feed and its link; opening it goes to Home' },
          { key: 'all', label: 'Block r/all', sub: 'Opening it goes to Home' },
          { key: 'news', label: 'Block News', sub: 'The News feed and its link' },
          { key: 'explore', label: 'Block Explore', sub: 'The Explore page and its link' },
          { key: 'answers', label: 'Block Reddit Answers', sub: 'Answers pages, links and the “Ask” row in search' },
          { key: 'games', label: 'Hide Games', sub: 'The Games section in the side menu' },
        ],
      },
      {
        title: 'Posts',
        options: [
          { key: 'comments', label: 'Hide comments', sub: 'Comment sections, comment buttons and the reply box' },
          { key: 'votes', label: 'Hide upvote counts', sub: 'The scores on posts and comments; you can still vote' },
          { key: 'ads', label: 'Hide promoted posts', sub: 'Ads in feeds, between comments and in the sidebar' },
        ],
      },
      {
        title: 'Around the page',
        options: [
          { key: 'recent', label: 'Hide recent communities', sub: 'The “Recent” list in the side menu' },
          { key: 'communities', label: 'Hide your communities list', sub: '“Communities” in the side menu, with Manage Communities' },
          { key: 'rightSidebar', label: 'Hide the right sidebar', sub: 'Recent posts, related posts and other suggestions' },
          { key: 'recentPosts', label: 'Hide recent posts', sub: 'The “Recent posts” box beside the feed', parent: 'rightSidebar' },
          { key: 'trending', label: 'Hide trending searches', sub: '“Trending today” when you open the search box' },
        ],
      },
    ],
  },
  {
    // x.com; the owner calls it Twitter.
    id: 'twitter',
    name: 'Twitter',
    domain: 'x.com',
    line: 'For you, trends, Grok, replies, counts and more',
    groups: [
      {
        title: 'Home',
        options: [
          { key: 'following', label: 'Following instead of For you', sub: 'Home shows only people you follow; the For you tab goes away' },
          { key: 'feed', label: 'Hide the home timeline', sub: 'Home shows no posts at all' },
          { key: 'suggestions', label: 'Hide follow suggestions', sub: '“Who to follow” in the timeline and beside it, and the Follow page' },
        ],
      },
      {
        title: 'Pages',
        options: [
          { key: 'explore', label: 'Hide Explore', sub: 'Explore shows only its search box: no trends, news or For you' },
          { key: 'grok', label: 'Hide Grok', sub: 'Grok in the menu, its corner button and its button on posts' },
          { key: 'premium', label: 'Hide Premium ads', sub: '“Subscribe to Premium” and Premium in the menu' },
          { key: 'messages', label: 'Hide the Messages drawer', sub: 'The chat button in the corner' },
        ],
      },
      {
        title: 'Posts',
        options: [
          { key: 'replies', label: 'Hide replies', sub: 'Everything under a post you open' },
          { key: 'counts', label: 'Hide like, repost and view counts', sub: 'You can still reply, repost and like' },
          { key: 'ads', label: 'Hide ads', sub: 'Posts marked Ad in your timeline' },
        ],
      },
      {
        title: 'Around the page',
        options: [
          { key: 'trends', label: 'Hide trends and news', sub: '“What’s happening” and “Today’s News”' },
          { key: 'rightSidebar', label: 'Hide the right sidebar', sub: 'Everything beside the timeline except search' },
          { key: 'badges', label: 'Hide notification counts', sub: 'The numbers on Notifications and Messages, and in the tab title' },
        ],
      },
    ],
  },
]

export const siteById = (id: string): HideSite | undefined => HIDE_SITES.find((s) => s.id === id)

export const optionsOf = (site: HideSite): HideOption[] => site.groups.flatMap((g) => g.options)

/** The site's main switch: on unless turned off. */
export const siteOn = (d: Distractions | null | undefined, id: SiteId): boolean => d?.[id]?.on !== false

/** Option keys that apply right now (main switch on and the option on). */
export function activeKeys(d: Distractions | null | undefined, id: SiteId): string[] {
  const s = d?.[id]
  if (!s || s.on === false) return []
  const site = siteById(id)
  if (!site) return []
  return optionsOf(site).map((o) => o.key).filter((k) => s[k] === true)
}

/** "Home feed, Shorts and 3 more", for the cards. */
export function hiddenSummary(d: Distractions | null | undefined, id: SiteId): string {
  const site = siteById(id)!
  const keys = new Set(Object.entries(d?.[id] ?? {}).filter(([k, v]) => k !== 'on' && v).map(([k]) => k))
  const opts = optionsOf(site).filter((o) => keys.has(o.key) && !(o.parent && keys.has(o.parent)) && !o.needs)
  if (!opts.length) return 'Nothing hidden yet'
  const short = (o: HideOption) => o.label.replace(/^(Hide|Block|Turn off|Open) (the )?/, '').replace(/^./, (c) => c.toUpperCase())
  const names = opts.slice(0, 2).map(short)
  return opts.length > 2 ? `${names.join(', ')} and ${opts.length - 2} more` : names.join(' and ')
}


/** What the Android app does too (checked against app/.../cloud/ProfileSync.kt `hideProfile`): it closes the
 *  screen with one Back, or opens another tab. Android can't hide part of another app's screen, so the rest
 *  only works in browsers with the extension. Keep this in step with `hideProfile`. */
export const ON_PHONE: Record<string, string[]> = {
  youtube: ['feed', 'shorts', 'comments'],
  instagram: ['reels', 'explore', 'storiesAll', 'homeToInbox'],
  twitter: ['following'],
}

/** The phone's own wording for those options: what happens on the phone, not what a browser does. */
export const PHONE_LABEL: Record<string, Record<string, string>> = {
  youtube: { feed: 'Open Subscriptions instead of Home', shorts: 'Block Shorts', comments: 'Block comments' },
  instagram: { reels: 'Block Reels', explore: 'Block Explore', storiesAll: 'Block Stories', homeToInbox: 'Open Messages instead of Home' },
  twitter: { following: 'Open Following instead of For you' },
}

/** The browser-only options of a site (everything the phone can't do). */
export const browserOnly = (site: HideSite): HideOption[] => optionsOf(site).filter((o) => !ON_PHONE[site.id]?.includes(o.key))
