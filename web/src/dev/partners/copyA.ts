// Variation A, people first: every string on screen, in one place for review.
// Voice: short, plain, warm. Say what will happen. Never watch over or shame anyone.
// Verbs: you *share* your days (an offer) or *ask* to see someone's (a request). No "invite".
import type { Level } from '../../share'
import type { LevelCopy } from './proto'

const levelCopy: LevelCopy = {
  levels: {
    all: ['All my days', 'Apps, sites, titles and my timeline'],
    categories: ['Categories', 'Time per category and my score, no app names'],
    score: ['Score only', 'My daily score and stars'],
  },
  custom: ['Some parts', ''],
  pickParts: 'Pick each part',
  nothing: 'Only my score',
  parts: {
    apps: 'App and site names',
    titles: 'Video and page titles',
    addresses: 'Page addresses',
    categories: 'Category names',
    timeline: 'Timeline',
    devices: 'Device names',
  },
}

/** What a row says someone sees of yours. */
const sees = (l: Level | 'custom') => (l === 'all' ? 'Sees all your days' : l === 'categories' ? 'Sees your categories' : l === 'score' ? 'Sees your score' : 'Sees parts of your days')
/** What you'll see of theirs, in a sentence. */
const theirs = (l: Level | 'custom') => (l === 'all' ? 'all their days' : l === 'categories' ? 'their categories and score' : l === 'score' ? 'their score' : 'parts of their days')

/** A block, said as plainly as the partner may see it. Blocks are the app working, not a slip. */
const blockLabel = (what: string | null, limit: boolean, times: number) =>
  what === null ? (times > 1 ? `Something was blocked ${times} times` : 'Something was blocked')
    : limit ? `${what} time limit reached`
      : `${what} blocked${times === 2 ? ' twice' : times > 2 ? ` ${times} times` : ''}`

/** "2 h ago" and "yesterday" read mid-sentence; a weekday reads "on Tue". */
const lc = (when: string) => (/ago$|^Just now$|^Yesterday$/.test(when) ? when[0].toLowerCase() + when.slice(1) : `on ${when}`)

export const A = {
  page: 'Partners',
  load: {
    failed: 'Couldn’t load your partners',
    failedLine: 'Check your connection and try again.',
    retry: 'Try again',
  },

  // Nobody yet: the ways to start are right on the page, no extra tap.
  empty: {
    title: 'Partners help you stay on track',
    line: 'Share your days with someone you trust, or see theirs.',
  },

  // Adding someone (the FAB and the empty page use the same three ways).
  add: {
    fab: 'Add partner',
    sheet: 'Add a partner',
    share: 'Share my days',
    shareLine: 'They see my days, as much as I choose',
    ask: 'Ask to see their days',
    askLine: 'They choose what you see',
    code: 'I have a code or link',
    codeLine: 'Someone sent me one',
  },

  // The link, ready the moment a way is chosen.
  link: {
    shareTitle: 'Share my days',
    askTitle: 'Ask to see their days',
    whatTheySee: 'What they’ll see',
    blocks: 'Tell them when something is blocked',
    blocksLine: 'As much as they see of my days',
    includes: 'They can also allow your Strict Mode unlocks.',
    askIncludes: 'They choose what you see. You can allow their Strict Mode unlocks.',
    send: 'Send link',
    copy: 'Copy',
    copied: 'Link copied',
    code: 'Code',
    expires: 'Works once, for 14 days',
    shareMessage: 'I’d like you to see my screen time in Gatekeeper. Open this link to accept:',
    askMessage: 'Would you share your screen time with me in Gatekeeper? Open this link to choose what I see:',
  },

  // Typing a code someone gave you.
  code: {
    title: 'I have a code or link',
    field: 'Code or link',
    hint: '6 letters and numbers, or paste the link',
    checking: 'Checking…',
    wrong: 'That code doesn’t work. Check it, or ask for a new link.',
    own: 'This is your link. Send it to the person you’d like to add.',
  },

  // A link of mine nobody has opened yet.
  waiting: {
    section: 'Not opened yet',
    share: 'Link to share your days',
    ask: 'Link to see someone’s days',
    line: (sent: string, daysLeft: number) => `Sent ${lc(sent)} · ends in ${daysLeft} days`,
    shares: (l: Level | 'custom') => sees(l).replace('Sees', 'Will see'),
    cancel: 'Cancel link',
    cancelled: 'Link cancelled',
  },

  // A person's row on the list.
  row: {
    sees,
    shares: 'Shares their days with you',
    both: (l: Level | 'custom') => `${sees(l)} · shares theirs`,
    blocked: (when: string, label: string) => `${when} · ${label}`,
  },

  // Strict Mode unlock asks.
  ask: {
    unlock: (minutes: number) => `Asks for ${minutes} minutes off Strict Mode`,
    off: 'Asks to turn Strict Mode off, no end time',
    where: (device: string, when: string) => `${when} · ${device}`,
    allow: 'Allow',
    notNow: 'Not now',
    allowLabel: (name: string, minutes?: number) => (minutes ? `Allow ${name}’s ${minutes} minutes` : `Allow ${name} to turn Strict Mode off`),
    notNowLabel: (name: string) => `Not now, ${name}`,
    allowed: (name: string, minutes?: number) => (minutes ? `${name} has ${minutes} minutes off Strict Mode` : `Strict Mode is off for ${name}`),
    declined: (name: string) => `${name}’s Strict Mode stays on`,
  },

  // One person's page.
  person: {
    theirDays: 'Their days',
    today: 'Today',
    sharesWhat: (l: Level | 'custom') => `Shares ${theirs(l)} with you`,
    open: 'Open their days',
    dayTitle: (name: string) => `${name}’s days`,
    blocked: 'Blocked recently',
    blockWhere: (device: string, when: string) => `${when} · ${device}`,
    whatTheySee: 'What they see of yours',
    blocks: 'Tell them when something is blocked',
    blocksLine: 'As much as they see of my days',
    includes: 'They can also allow your Strict Mode unlocks.',
    since: (date: string) => `Partners since ${date}`,
    stopSharing: 'Stop sharing my days',
    stopSharingLine: 'They won’t see your days or allow your unlocks',
    stopSeeing: 'Stop seeing their days',
    stopSeeingLine: 'You can ask again later',
    stoppedSharing: (name: string) => `${name} no longer sees your days`,
    stoppedSeeing: (name: string) => `You no longer see ${name}’s days`,
    undo: 'Undo',
  },

  levels: levelCopy,
  blockLabel,

  // Someone else's link or code, opened here.
  incoming: {
    bar: 'Partner link',
    shareTitle: (name: string) => `${name} wants to share their days with you`,
    shareLine: (l: Level | 'custom') => `You’ll see ${theirs(l)}. They can change this any time.`,
    shareIncludes: 'They can ask you to allow their Strict Mode unlocks.',
    askTitle: (name: string) => `${name} would like to see your days`,
    askLine: 'Choose what they see. You can change it or stop any time.',
    accept: 'Accept',
    shareMine: 'Share my days',
    notNow: 'Not now',
    accepted: (name: string) => `You can now see ${name}’s days`,
    shared: (name: string) => `${name} can now see your days`,
    dead: 'This link doesn’t work any more',
    deadLine: 'Links work once, for 14 days. Ask the person who sent it for a new one.',
    back: 'Back to Partners',
  },

  // Prototype-only events (demo controls).
  demo: { incomingShare: 'Link: shares with me', incomingAsk: 'Link: asks to see me', deadLink: 'Link: expired', newAsk: 'Partner asks', newBlock: 'Partner blocked' },
}
