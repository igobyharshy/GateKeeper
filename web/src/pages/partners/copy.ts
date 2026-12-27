// The phone Partners page: every string on screen, in one place for review.
// Voice: short, plain, warm. Say what will happen. Never watch over or shame anyone.
// Verbs: you *share* your days (an offer) or *ask* to see someone's (a request). No "invite".
import type { Level } from '../../share'
import type { Scope } from '../../lens'

export interface LevelCopy {
  levels: Record<Level, [string, string]>
  custom: [string, string]
  pickParts: string
  pickBelow: string
  needsApps: string
  parts: Record<keyof Scope, string>
}

const levelCopy: LevelCopy = {
  levels: {
    all: ['All my days', 'Apps, sites, titles, devices and my timeline'],
    categories: ['Categories', 'Time per category, timeline and devices. No app names'],
    score: ['Score only', 'My daily score and stars. No categories or apps'],
  },
  custom: ['Some parts', ''],
  pickParts: 'Pick each part',
  pickBelow: 'Tick them below',
  needsApps: 'Comes with app and site names',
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

/** How a block reaches a partner: always that it happened; the app or site only with Apps, the device only with Devices. */
const blockSuffix = ({ apps, devices }: Pick<Scope, 'apps' | 'devices'>) =>
  apps && devices ? ', with the app or site and the device.' : apps ? ', with the app or site.' : devices ? ', and on which device.' : ', but not what was blocked.'

/** What a partner can do and is told, for the share that [scope] describes. Said where the level is chosen. */
const disclosure = {
  mine: (scope: Scope) => `They can approve your requests to turn Strict Mode off for a while. They also see when something of yours is blocked${blockSuffix(scope)}`,
  theirs: (scope: Scope) => `You can approve their requests to turn Strict Mode off for a while. You’ll also see when something of theirs is blocked${blockSuffix(scope)}`,
}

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
    askIncludes: 'They choose what you see. You can approve their requests to turn Strict Mode off for a while, and you’ll see when something of theirs is blocked, as far as they allow.',
    send: 'Send link',
    copy: 'Copy',
    copyOnly: 'Copy link',
    copiedShort: 'Copied',
    /** Read out only: the button itself says Copied. */
    copied: 'Link copied',
    link: 'Link',
    code: 'Code',
    expires: 'Works once, for 14 days',
    shareMessage: 'I’d like you to see my screen time in Gatekeeper. Open this link to accept:',
    askMessage: 'Would you share your screen time with me in Gatekeeper? Open this link to choose what I see:',
  },

  // Typing a code someone gave you.
  code: {
    title: 'I have a code or link',
    field: 'Code or link',
    hint: '8 letters and numbers, or paste the link',
    checking: 'Checking…',
    wrong: 'That code doesn’t work. Check it, or ask for a new link.',
    own: 'This is your link. Send it to the person you’d like to add.',
  },

  // A link of mine nobody has opened yet.
  waiting: {
    section: 'Not opened yet',
    share: 'Link to share your days',
    ask: 'Link to see someone’s days',
    line: (sent: string, daysLeft: number) => `Sent ${lc(sent)} · ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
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
    days: 'Their days',
    daysLabel: (name: string) => `Open ${name}’s days`,
  },

  // Strict Mode unlock asks.
  ask: {
    unlock: (minutes: number | null) => `Asks for ${minutes} minutes off Strict Mode`,
    // The open-ended ask leads with what makes it different, so it is read before the tap.
    off: 'No end time: asks to turn Strict Mode off',
    where: (device: string | null, when: string) => (device ? `${when} · ${device}` : when),
    allow: 'Allow',
    notNow: 'Not now',
    allowLabel: (name: string, minutes: number | null) => (minutes ? `Allow ${name}’s ${minutes} minutes` : `Allow ${name} to turn Strict Mode off`),
    notNowLabel: (name: string) => `Not now, ${name}`,
    allowed: (name: string, minutes: number | null) => (minutes ? `${name} has ${minutes} minutes off Strict Mode` : `Strict Mode is off for ${name}`),
    declined: (name: string) => `${name}’s Strict Mode stays on`,
  },

  // One person's page.
  person: {
    theirDays: 'Their days',
    today: 'Today',
    dayTitle: (name: string) => `${name}’s days`,
    blocked: 'Blocked recently',
    blockWhere: (device: string | null, when: string) => (device ? `${when} · ${device}` : when),
    moreBlocks: (n: number) => `${n} more`,
    whatTheySee: 'What they see of yours',
    since: (date: string) => `Partners since ${date}`,
    stop: 'Stop',
    stopSharing: 'Stop sharing my days',
    stopSharingLine: 'They won’t see your days or allow your unlocks',
    stopSeeing: 'Stop seeing their days',
    stopSeeingLine: 'You can ask again later',
    stoppedSharing: (name: string) => `${name} no longer sees your days`,
    stoppedSeeing: (name: string) => `You no longer see ${name}’s days`,
    undo: 'Undo',
  },

  levels: levelCopy,
  disclosure,
  blockLabel,

  // Someone else's link or code, opened here.
  incoming: {
    bar: 'Partner link',
    checkTitle: 'Couldn’t check this link',
    shareTitle: (name: string) => `${name} wants to share their days with you`,
    shareLine: (l: Level | 'custom') => `You’ll see ${theirs(l)}. They can change this any time.`,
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

  // Whatever goes wrong: said plainly, with what to do. Never the server's own words.
  errors: {
    makeLink: 'Check your connection and try again.',
    makeLinkTitle: 'Couldn’t make your link',
    copy: 'Couldn’t copy. Press and hold the link.',
    cancelLink: 'Couldn’t cancel the link. Try again.',
    stopSharing: 'Couldn’t stop sharing. Try again.',
    stopSeeing: 'Couldn’t stop seeing their days. Try again.',
    saveScope: 'Couldn’t save that. Try again.',
    answer: 'Couldn’t send your answer. Try again.',
    askEnded: 'That request has ended.',
    checkCode: 'Couldn’t check the code. Check your connection and try again.',
    accept: 'Couldn’t accept. Check your connection and try again.',
    linkEnded: 'That link has ended',
    personGone: 'That partner is no longer in your list',
  },
}
