/**
 * What each "Hide distractions" switch hides, as CSS. build.mjs turns this into declutter.css,
 * which the browser applies before the page paints (no flash of the feed). A switch is on when its
 * key is listed in <html data-gk-yt="…">, <html data-gk-ig="…"> or <html data-gk-rd="…"> (set by
 * declutter.ts). Reddit keeps some parts (votes, the top of the side menu, the search box) inside
 * shadow roots, which page CSS can't reach: `shadow` rules are put into those roots by declutter.ts.
 *
 * Selectors use YouTube's element names, ids and links, and Instagram's links and labels, never
 * Instagram's generated class names (they change every few weeks).
 */

export interface Rule {
  /** Elements to hide. */
  hide?: string[]
  /** Other CSS; `&` stands for the html[...] selector of this switch. */
  css?: string
  /** Elements to hide inside the shadow root of each named element (Reddit). */
  shadow?: Record<string, string[]>
}

const shortsLink = 'a[href^="/shorts/"]'

export const YT: Record<string, Rule> = {
  feed: {
    hide: [
      'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer',
      'ytd-browse[page-subtype="home"] #chips-wrapper',
      'ytd-browse[page-subtype="home"] ytd-feed-filter-chip-bar-renderer',
      // m.youtube.com
      'div[tab-identifier="FEwhat_to_watch"] ytm-rich-grid-renderer',
      'div[tab-identifier="FEwhat_to_watch"] ytm-feed-filter-chip-bar-renderer',
    ],
  },
  homeToSubs: {},
  sidebar: { hide: ['ytd-watch-flexy #secondary', 'ytd-watch-grid #secondary', 'ytm-item-section-renderer[section-identifier="related-items"]'] },
  related: {
    hide: [
      'ytd-watch-next-secondary-results-renderer', 'ytd-watch-flexy #related', '.ytd-watch-grid > #contents',
      '.ytp-pause-overlay', 'ytm-item-section-renderer[section-identifier="related-items"]',
    ],
  },
  chat: { hide: ['ytd-live-chat-frame', '#chat-container', 'ytm-live-chat-renderer'] },
  playlist: { hide: ['ytd-watch-flexy #playlist', 'ytd-playlist-panel-renderer#playlist', 'ytm-playlist', 'ytm-playlist-panel-renderer'] },
  fundraiser: { hide: ['#donation-shelf', 'ytd-donation-shelf-renderer', 'ytm-donation-shelf-renderer'] },
  endscreen: {
    hide: [
      '.html5-endscreen', '.ytp-endscreen-content', '.ytp-fullscreen-grid', '.ytp-fullscreen-grid-peeking',
      '.ytp-mweb-endscreen-play-next', '.ytp-mweb-endscreen-play-previous',
    ],
  },
  endcards: { hide: ['.ytp-ce-element', '.ytp-ce-hide-button-container'] },
  autoplay: {
    hide: [
      '.ytp-autonav-endscreen-countdown-overlay', '.autonav-endscreen', '.ytp-autonav-endscreen-upnext-container',
      'ytd-watch-flexy:not([playlist]) .ytp-next-button', '.ytp-autonav-toggle-button-container',
      'button[data-tooltip-target-id="ytp-autonav-toggle-button"]', '.ytm-autonav-bar', '.ytm-autonav-toggle-button-container',
    ],
  },
  annotations: {
    hide: [
      '.ytp-cards-button', '.ytp-cards-teaser', '.iv-branding', '.annotation', '.ytp-iv-video-content',
      '.video-annotations', '.ytp-paid-content-overlay', '.ytp-featured-product',
    ],
  },
  info: {
    hide: [
      'ytd-watch-metadata', '#primary-inner > #info', '#primary-inner > #meta',
      'ytm-item-section-renderer[section-identifier="slim-video-metadata"]', 'ytm-slim-video-metadata-section-renderer',
    ],
  },
  actions: { hide: ['ytd-watch-metadata #actions', '#info > #menu-container', 'ytm-slim-video-action-bar-renderer', '.slim-video-action-bar-actions'] },
  channel: { hide: ['ytd-watch-metadata #owner', '#top-row.ytd-video-secondary-info-renderer', 'ytm-slim-owner-renderer'] },
  description: {
    hide: [
      'ytd-watch-metadata #description', 'ytd-watch-metadata #bottom-row', 'ytd-expander.ytd-video-secondary-info-renderer',
      '.slim-video-information-content', 'ytm-structured-description-content-renderer',
    ],
  },
  comments: {
    hide: [
      'ytd-comments#comments', '#comment-teaser', 'ytd-comments-entry-point-header-renderer',
      'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"]',
      'ytm-comment-section-renderer', 'ytm-comments-entry-point-header-renderer',
      // The comments button on Shorts.
      'ytd-reel-video-renderer #comments-button', 'reel-action-bar-view-model button-view-model:has([aria-label*="omment"])',
    ],
  },
  commentPhotos: {
    hide: ['ytd-comment-view-model #author-thumbnail', 'ytd-comment-renderer #author-thumbnail', 'ytd-comment-simplebox-renderer #author-thumbnail', '.comment-icon-container'],
  },
  merch: {
    hide: [
      'ytd-merch-shelf-renderer', '#ticket-shelf', 'ytd-ticket-shelf-renderer', '#offer-module', 'ytd-offer-module-renderer',
      '#clarify-box', 'ytd-info-panel-container-renderer', 'ytd-product-list-renderer', 'ytm-compact-offer-module-renderer',
      'ytm-merch-shelf-renderer', 'yt-alert-with-actions-renderer', '.ytp-drawer',
    ],
  },
  shorts: {
    hide: [
      // Side menu and its mini version.
      'ytd-guide-entry-renderer:has(a[title="Shorts"])', 'ytd-mini-guide-entry-renderer:has(a[title="Shorts"])',
      'ytd-guide-entry-renderer:has(a[href^="/shorts"])', 'ytd-mini-guide-entry-renderer:has(a[href^="/shorts"])',
      // Shelves and single cards.
      'ytd-reel-shelf-renderer', 'ytd-rich-shelf-renderer[is-shorts]', 'ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])',
      'ytd-rich-grid-renderer[is-shorts-grid]', 'grid-shelf-view-model:has(ytm-shorts-lockup-view-model)', 'grid-shelf-view-model:has(ytm-shorts-lockup-view-model-v2)',
      'ytd-rich-section-renderer:has(ytm-shorts-lockup-view-model)', 'ytm-shorts-lockup-view-model', 'ytm-shorts-lockup-view-model-v2',
      `ytd-rich-item-renderer:has(${shortsLink})`, `ytd-video-renderer:has(${shortsLink})`, `ytd-compact-video-renderer:has(${shortsLink})`,
      `ytd-grid-video-renderer:has(${shortsLink})`, `yt-lockup-view-model:has(${shortsLink})`, `ytd-notification-renderer:has(${shortsLink})`,
      // Channel tab, search filter chip, the Shorts player.
      'yt-tab-shape[tab-title="Shorts"]', 'yt-chip-cloud-chip-renderer:has([title="Shorts"])', '[data-gk-shorts]', 'ytd-shorts', '#player-shorts-container',
      // m.youtube.com
      'ytm-pivot-bar-item-renderer:has(.pivot-shorts)', 'ytm-reel-shelf-renderer', 'ytm-rich-grid-renderer.is_shorts',
      `ytm-video-with-context-renderer:has(${shortsLink})`,
    ],
  },
  mixes: {
    hide: [
      'ytd-radio-renderer', 'ytd-compact-radio-renderer', 'ytd-rich-item-renderer:has(a[href*="start_radio=1"])',
      'yt-lockup-view-model:has(a[href*="start_radio=1"])', 'ytd-browse[page-subtype="home"] ytd-video-meta-block[radio-meta]',
      '.ytp-videowall-still[data-is-mix="true"]', '.ytp-modern-videowall-still[data-is-mix="true"]', 'ytm-radio-renderer', 'ytm-compact-radio-renderer',
    ],
  },
  // Only shelves among the results themselves: videos carry their chapters in the same element.
  searchExtras: {
    hide: [
      'ytd-search #contents > ytd-shelf-renderer', 'ytd-search #contents > ytd-horizontal-card-list-renderer',
      'ytd-search #contents > ytd-movie-renderer', 'ytd-search #contents > ytd-universal-watch-card-renderer',
      'ytd-search ytd-background-promo-renderer', 'ytm-search ytm-shelf-renderer', 'ytm-search ytm-horizontal-card-list-renderer',
    ],
  },
  // The search box's suggestions mark your own past searches as "personalized" (with an ✕ to remove).
  // An empty box shows only those, so then the whole list goes.
  searchHistory: {
    hide: ['.ytSuggestionComponentPersonalizedSuggestion'],
    css: `& .ytSearchboxComponentSuggestionsContainer:not(:has(.ytSuggestionComponentSuggestion:not(.ytSuggestionComponentPersonalizedSuggestion))) { display: none !important; }`,
  },
  explore: {
    hide: [
      // The side menu's Explore section (2026: Music, Movies & TV, Live; earlier also Trending).
      'ytd-guide-section-renderer:has(a[href^="/feed/storefront"])', 'ytd-guide-section-renderer:has(a[href^="/feed/trending"])',
      'ytd-guide-entry-renderer:has(a[href^="/feed/explore"])',
      'ytd-guide-entry-renderer:has(a[href^="/feed/trending"])', 'ytd-mini-guide-entry-renderer:has(a[href^="/feed/explore"])',
      'ytd-browse[page-subtype="trending"]', 'ytm-pivot-bar-item-renderer:has(.pivot-trending)', 'div[tab-identifier="FEexplore"]', 'div[tab-identifier="FEtrending"]',
    ],
  },
  // Premium, YouTube Music, Kids, Labs. (Not by the Studio link: "You" has one too, Your videos.)
  moreYt: { hide: ['ytd-guide-section-renderer:has(a[href*="youtubekids.com"])', 'ytd-guide-section-renderer:has(a[href="/premium"])'] },
  subscriptions: {
    hide: [
      'ytd-guide-entry-renderer:has(a[href^="/feed/subscriptions"])', 'ytd-mini-guide-entry-renderer:has(a[href^="/feed/subscriptions"])',
      // The side menu's Subscriptions section with its channel list.
      'ytd-guide-section-renderer:has(a[href^="/feed/subscriptions"])', 'ytd-browse[page-subtype="subscriptions"]',
      'ytm-pivot-bar-item-renderer:has(.pivot-subs)', 'div[tab-identifier="FEsubscriptions"]',
    ],
  },
  header: {
    hide: ['#masthead-container', 'ytd-masthead', '#guide-spacer', '.mobile-topbar-header', 'ytm-mobile-topbar-renderer'],
    css: `& ytd-app { --ytd-masthead-height: 0px !important; }
& #page-manager.ytd-app { margin-top: 0 !important; }
& ytd-mini-guide-renderer.ytd-app, & tp-yt-app-drawer #guide-content { top: 0 !important; }
& ytm-app.sticky-player { padding-top: 0 !important; }
& #player-container-id { top: 0 !important; }`,
  },
  notifications: { hide: ['ytd-notification-topbar-button-renderer', 'ytd-notification-topbar-button-shape-renderer'] },
}

/** Instagram. The page kind (home, reels, explore, direct…) comes from declutter.ts as data-gk-ig-page. */
const reelsLink = 'a[href^="/reels/"], a[href^="/reel/"]'
export const IG: Record<string, Rule> = {
  reels: {
    hide: [
      'a[href="/reels/"]', 'a[role="tab"][href$="/reels/"]', 'div[role="tablist"] a[href$="/reels/"]',
      `article:has(a[href*="/reel/"])`, `html[data-gk-ig-page="explore"] ${'a[href*="/reel/"]'}`,
      '[data-gk-nav="reels"]',
    ],
    css: `& ${reelsLink} video { display: none !important; }`,
  },
  explore: { hide: ['a[href="/explore/"]', '[data-gk-nav="explore"]'] },
  followingOnly: { hide: ['[data-gk-suggested]', 'article[data-gk-suggested]'] },
  feed: { hide: ['html[data-gk-ig-page="home"] main article', 'html[data-gk-ig-page="home"] main [data-gk-feed]'] },
  homeToInbox: {},
  storiesHome: { hide: ['html[data-gk-ig-page="home"] [data-pagelet="story_tray"]', 'html[data-gk-ig-page="home"] [data-gk-stories]'] },
  storiesAll: {
    hide: ['[data-pagelet="story_tray"]', '[data-gk-stories]', '[data-gk-highlights]', 'a[href^="/stories/"]'],
    // The colourful ring round a profile picture means "has a story".
    css: `& header canvas, & main canvas[style], & [data-gk-ring] { visibility: hidden !important; }
& [role="button"]:has(> canvas) { pointer-events: none !important; }`,
  },
  badgesGray: { css: `& [data-gk-badge] { background: #8e8e8e !important; color: #fff !important; }` },
  badgesHide: { hide: ['[data-gk-badge]'] },
  notes: { hide: ['[data-gk-notes]'] },
  metaButton: { hide: ['[data-gk-meta]'] },
  vanity: {
    hide: [
      'a[href$="/liked_by/"]', 'section [data-gk-likes]', '[data-gk-likes]', 'a[href$="/followers/"] > span', 'a[href$="/following/"] > span',
      '[data-gk-count]',
    ],
  },
  comments: {
    hide: [
      'a[href$="/comments/"]', '[data-gk-comments]', 'svg[aria-label="Comment"]', '[role="button"]:has(> svg[aria-label="Comment"])',
      'span:has(> [role="button"] > svg[aria-label="Comment"])', 'form:has(textarea[aria-label^="Add a comment"])',
    ],
  },
  grayscale: { css: `& { filter: grayscale(1) !important; }` },
  square: { css: `& body *, & body *::before, & body *::after { border-radius: 0 !important; }` },
  noVideos: { hide: ['video'], css: `& [aria-label="Toggle audio"], & [aria-label="Play"] { display: none !important; }` },
  noImages: { css: `& img, & picture { visibility: hidden !important; }
& body * { background-image: none !important; }` },
}

// ---- Reddit (www.reddit.com, 2026: <shreddit-*> elements, some parts inside shadow roots) ----------

/** A link in the side menu (Popular, News…): its tracker wrapper, list item and the link itself. */
const nav = (href: string, noun: string, id: string): Rule => ({
  hide: [
    `reddit-sidebar-nav faceplate-tracker[noun="${noun}"]`, `reddit-sidebar-nav li#${id}`, `reddit-sidebar-nav li:has(a[href="${href}"])`,
    `#left-sidebar li:has(a[href="${href}"])`, `left-nav-top-section li:has(a[href="${href}"])`,
  ],
  shadow: { 'left-nav-top-section': [`faceplate-tracker[noun="${noun}"]`, `li#${id}`, `li:has(a[href="${href}"])`, `a[href="${href}"]`] },
})
const HOME = 'html[data-gk-rd-page="home"]'
const recommended = 'shreddit-post[recommendation-source]:not([recommendation-source=""])'
// A post from a community you haven't joined has a Join button in its credit bar (:has can't nest).
const notJoined = 'shreddit-post:has(shreddit-join-button)'
const notJoinedArticle = 'article:has(> shreddit-post shreddit-join-button)'

export const RD: Record<string, Rule> = {
  joinedOnly: {
    hide: [
      `${HOME} article:has(> ${recommended})`, `${HOME} article:has(> ${recommended}) + hr`, `${HOME} ${recommended}`,
      `${HOME} ${notJoinedArticle}`, `${HOME} ${notJoinedArticle} + hr`, `${HOME} ${notJoined}`,
      `${HOME} in-feed-community-recommendations`, '[data-gk-rd-rec]',
    ],
  },
  communityRecs: { hide: ['in-feed-community-recommendations', '[slot="related-community-recommendation"]'] },
  feed: { hide: [`${HOME} shreddit-feed`, `${HOME} shreddit-feed-page-loading`, `${HOME} main shreddit-sort-dropdown`, `${HOME} main hr`] },
  popular: nav('/r/popular/', 'popular', 'popular-posts'),
  all: nav('/r/all/', 'all', 'all-posts'),
  news: nav('/news/', 'news', 'news-posts'),
  explore: nav('/explore/', 'explore', 'explore-communities'),
  answers: (() => {
    const r = nav('/answers/', 'answers', 'answers-posts')
    r.hide!.push('#answers-suggested-queries-pdp', '#answers-suggestions-pdp-suspense', '#search-results-page-tab-ai_search')
    r.shadow!['reddit-search-large'] = ['faceplate-search-input > [slot="footer"]']
    r.shadow!['faceplate-search-input'] = ['[slot="footer"]']
    return r
  })(),
  games: {
    hide: [
      'faceplate-tracker[noun="games_drawer"]', 'games-section-badge-controller', '[aria-controls="games_section"]', '#games_section',
      'faceplate-tracker[noun="games_drawer_featured_game"]', 'faceplate-tracker[noun="games_drawer_discover"]',
    ],
    shadow: { 'left-nav-top-section': ['faceplate-tracker[noun="games_drawer"]', '[aria-controls="games_section"]', '#games_section'] },
  },
  comments: {
    hide: [
      'shreddit-comment-tree', '#comment-tree', 'shreddit-comment', 'comment-composer-host', 'shreddit-comments-sort-dropdown',
      'shreddit-async-loader[bundlename="comment_composer"]', '[id^="comment-tree-content-anchor"]', 'faceplate-partial[src*="/more-comments/"]',
      'a[slot="more-comments-permalink"]', '#deferred-comments', 'shreddit-comments-page-ad', 'shreddit-comment-tree-ad',
    ],
    shadow: { 'shreddit-post': ['[data-post-click-location="comments-button"]', '[name="comments-action-button"]'] },
  },
  votes: {
    hide: ['community-highlight-card [slot="upvotes-and-comments"]'],
    shadow: {
      'shreddit-post': ['[data-post-click-location="vote"] faceplate-number', '.rpl-vote-button-group faceplate-number'],
      'shreddit-comment-action-row': ['faceplate-number', '.rpl-vote-button-group faceplate-number'],
    },
  },
  ads: {
    hide: [
      'shreddit-ad-post', 'article:has(> shreddit-ad-post)', 'article:has(> shreddit-ad-post) + hr', 'shreddit-comments-page-ad',
      'shreddit-comment-tree-ad', 'shreddit-sidebar-ad', '[id^="comment-tree-ad"]',
    ],
  },
  recent: { hide: ['reddit-recent-pages', '#recent-communities-section', 'faceplate-expandable-section-helper:has(reddit-recent-pages)'] },
  communities: {
    hide: [
      'faceplate-expandable-section-helper:has(summary[aria-controls="communities_section"])', 'faceplate-expandable-section-helper:has(#communities_section)',
      '#communities_section', 'left-nav-communities-controller', 'left-nav-create-community-button',
    ],
  },
  rightSidebar: { hide: ['#right-sidebar-container', '#right-sidebar-contents'] },
  recentPosts: { hide: ['recent-posts', '#recent-posts'] },
  // Not a Hide distractions switch: on with Block adult content › Hide NSFW on Reddit.
  nsfw: {
    hide: [
      'article:has(> shreddit-post[nsfw])', 'article:has(> shreddit-post[nsfw]) + hr', 'shreddit-post[nsfw]',
      'article:has(shreddit-content-tags[nsfw])', 'article:has(shreddit-content-tags[nsfw]) + hr',
      'article:has(shreddit-blurred-container[reason="nsfw"])', 'article:has(shreddit-blurred-container[reason="nsfw"]) + hr',
      'search-telemetry-tracker:has(shreddit-blurred-container[reason="nsfw"])', '[data-testid="search-post-unit"]:has([data-testid="nsfw-badge"])',
      '[data-testid="search-community"]:has([data-testid="nsfw-badge"])', 'faceplate-tracker:has(> shreddit-post[nsfw])',
    ],
  },
  trending: {
    hide: ['#reddit-trending-searches-partial-container', '#search-dropdown-results-container [id$="trending_query"]'],
    shadow: { 'reddit-search-large': ['#reddit-trending-searches-partial-container'], 'faceplate-search-input': ['#reddit-trending-searches-partial-container'] },
  },
}

// ---- Twitter (x.com, Dec 2026: React Native for Web, data-testid names, no stable classes) -------

const TWP = (...p: string[]) => p.map((x) => `html[data-gk-tw-page="${x}"]`)
/** The Grok logo, the same path in the menu, the corner drawer and the button on posts. */
const GROK = 'path[d^="M12.745 20.54"]'

export const TW: Record<string, Rule> = {
  following: { hide: TWP('home').map((h) => `${h} [data-testid="primaryColumn"] [data-testid="ScrollSnap-List"] > div[role="presentation"]:first-child`) },
  feed: { hide: TWP('home').map((h) => `${h} [data-testid="primaryColumn"] section[role="region"]`) },
  suggestions: {
    hide: [
      '[data-testid="AppTabBar_Follow_Link"]', '[data-gk-tw-box="follow"]',
      ...TWP('home', 'post').map((h) => `${h} [data-testid="cellInnerDiv"]:has([data-testid="UserCell"])`),
      ...TWP('home', 'post').map((h) => `${h} [data-testid="cellInnerDiv"]:has(a[href^="/i/connect_people"])`), '[data-gk-tw-wtf]',
    ],
  },
  explore: { hide: TWP('explore').flatMap((h) => [`${h} [data-testid="primaryColumn"] section[role="region"]`, `${h} [data-testid="primaryColumn"] [data-testid="ScrollSnap-List"]`]) },
  grok: {
    hide: [
      'header nav a[href="/i/grok"]', '[data-testid="GrokDrawer"]', `[data-testid="tweet"] div:has(> button ${GROK})`,
      `[data-testid="tweet"] button:has(${GROK})`,
      // "Made with Grok Imagine · Make your own" under posts.
      '[data-testid="tweet"] div:has(> a[href^="https://grok.com/"])',
    ],
  },
  premium: {
    hide: [
      '[data-testid="premium-signup-tab"]', 'header nav a[href^="/i/premium"]', 'header nav a[href="/i/verified-orgs-signup"]',
      '[data-gk-tw-box="premium"]', '[data-testid="sidebarColumn"] aside:has(a[href^="/i/premium"])',
    ],
  },
  messages: { hide: ['[data-testid="chat-drawer-root"]', '[data-testid="DMDrawer"]'] },
  replies: { hide: ['[data-gk-tw-reply]'] },
  counts: {
    hide: [
      // The number's holder: while a count changes, the old number sits beside the new one.
      '[data-testid="tweet"] [role="group"] div:has(> [data-testid="app-text-transition-container"])',
      '[data-testid="tweet"] [role="group"] [data-testid="app-text-transition-container"]', 'article[tabindex="-1"] a[href$="/analytics"]',
      'article[tabindex="-1"] [role="group"] a[href$="/analytics"]',
    ],
  },
  ads: { hide: ['[data-gk-tw-ad]'] },
  // Sidebar boxes are labelled by declutter.ts (data-gk-tw-box), by what they hold.
  trends: { hide: ['[data-gk-tw-box="trends"]', '[data-gk-tw-box="news"]', '[data-testid="news_sidebar"]'] },
  rightSidebar: { hide: ['[data-gk-tw-box]:not([data-gk-tw-box="search"])'] },
  badges: { hide: ['[data-testid^="AppTabBar_"] div[aria-label]'] },
}

/** CSS to put inside one shadow root (of a `host` element) for the Reddit switches that are on. */
export function shadowCss(host: string, keys: Iterable<string>): string {
  const sels: string[] = []
  for (const k of keys) sels.push(...(RD[k]?.shadow?.[host] ?? []))
  return sels.length ? `${sels.join(',\n')} { display: none !important; }` : ''
}

/** Elements whose shadow roots get Reddit rules. */
export const RD_SHADOW_HOSTS = [...new Set(Object.values(RD).flatMap((r) => Object.keys(r.shadow ?? {})))]

/** declutter.css: one block per switch. */
export function buildCss(): string {
  const out: string[] = ['/* Generated by build.mjs from src/declutter-rules.ts */']
  const emit = (attr: string, rules: Record<string, Rule>) => {
    for (const [key, r] of Object.entries(rules)) {
      const html = `html[${attr}~="${key}"]`
      // One rule per selector: a selector the browser doesn't know must not take the others down with it.
      for (const s of r.hide ?? []) out.push(`${s.startsWith('html[') ? `${html}${s.slice(4)}` : `${html} ${s}`} { display: none !important; }`)
      if (r.css) out.push(r.css.replace(/&/g, html))
    }
  }
  emit('data-gk-yt', YT)
  emit('data-gk-ig', IG)
  emit('data-gk-rd', RD)
  emit('data-gk-tw', TW)
  // YouTube's own pop-up promos (Unhook hides these always): only while some switch is on.
  out.push(`html[data-gk-yt] ytd-mealbar-promo-renderer, html[data-gk-yt] ytd-primetime-promo-renderer, html[data-gk-yt] #surveys, html[data-gk-yt] .mealbar-promo-renderer { display: none !important; }`)
  // The note in place of the hidden home feed.
  // The note in place of the hidden home feed, in YouTube's own type and greys (light and dark).
  out.push(`.gk-note { box-sizing: border-box; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 120px 24px; text-align: center; font-family: "YouTube Sans", Roboto, Arial, sans-serif; color: #606060; }
html[dark] .gk-note { color: #aaa; }
.gk-note b { font-size: 20px; line-height: 28px; font-weight: 600; color: #0f0f0f; }
html[dark] .gk-note b { color: #f1f1f1; }
.gk-note span { font-size: 14px; line-height: 20px; }
html:not([data-gk-yt~="feed"]) .gk-note.gk-yt { display: none !important; }
.gk-note.gk-rd { padding: 96px 24px; font-family: inherit; color: var(--color-neutral-content-weak, #576f76); }
.gk-note.gk-rd b { color: var(--color-neutral-content-strong, #0f1a1c); font-size: 18px; }
html:not([data-gk-rd~="feed"]) .gk-note.gk-rd, html:not([data-gk-rd-page="home"]) .gk-note.gk-rd { display: none !important; }
.gk-note.gk-tw { padding: 64px 32px; font: 15px/20px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: rgb(113, 118, 123); border-bottom: 1px solid rgb(47, 51, 54); }
.gk-note.gk-tw b { font-size: 20px; line-height: 24px; color: rgb(231, 233, 234); }
html.gk-tw-light .gk-note.gk-tw { border-bottom-color: rgb(239, 243, 244); }
html.gk-tw-light .gk-note.gk-tw b { color: rgb(15, 20, 25); }
html:not([data-gk-tw~="feed"]) .gk-note.gk-tw-feed, html:not([data-gk-tw-page="home"]) .gk-note.gk-tw-feed,
html:not([data-gk-tw~="explore"]) .gk-note.gk-tw-explore, html:not([data-gk-tw-page="explore"]) .gk-note.gk-tw-explore { display: none !important; }`)
  return out.join('\n')
}
