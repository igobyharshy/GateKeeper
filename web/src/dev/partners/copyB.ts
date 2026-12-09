// Variation B, what's new first: every string on screen, in one place for review.
// Voice: short, plain, warm. Say what will happen. Never watch over or shame anyone.
// Verbs: everything you send is a *request* to a named person ("Ask Robin to see my days").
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

const short: Record<Level | 'custom', string> = { all: 'All my days', categories: 'Categories', score: 'Score only', custom: 'Some parts' }
const mine: Record<Level | 'custom', string> = { all: 'all my days', categories: 'my categories and score', score: 'my score', custom: 'parts of my days' }
const theirs: Record<Level | 'custom', string> = { all: 'all their days', categories: 'their categories and score', score: 'their score', custom: 'parts of their days' }
const sees: Record<Level | 'custom', string> = { all: 'Sees all your days', categories: 'Sees your categories', score: 'Sees your score', custom: 'Sees parts of your days' }
const name = (n: string) => n.trim() || 'them'
const names = (n: string) => (n.trim() ? `${n.trim()}’s` : 'their')

export const B = {
  page: 'Partners',
  load: {
    failed: 'Couldn’t load your partners',
    failedLine: 'Check your connection and try again.',
    retry: 'Try again',
  },

  sections: {
    news: 'New',
    youShare: 'You share with',
    sharedWithYou: 'Shared with you',
  },

  // Nobody yet: the request form is the page.
  empty: {
    title: 'Partners help you stay on track',
    line: 'Ask someone you trust to see your days, or ask to see theirs.',
  },

  // Making a request (the FAB's sheet and the empty page).
  add: {
    fab: 'Add partner',
    sheet: 'Add a partner',
    name: 'Their name',
    nameHelp: 'Only you see this',
    toSeeMine: (n: string) => `Ask ${name(n)} to see my days`,
    toSeeMineLine: 'You choose what they see',
    toSeeTheirs: (n: string) => `Ask to see ${names(n)} days`,
    toSeeTheirsLine: 'They choose what you see',
    whatTheySee: 'What they’ll see',
    theyChoose: (n: string) => `${n.trim() || 'They'} will choose what you see.`,
    blocks: 'Tell them when something is blocked',
    includes: 'They can also allow your Strict Mode unlocks.',
    preview: 'Your message',
    messageMine: (n: string, l: Level | 'custom', link: string) => `Hi${n.trim() ? ` ${n.trim()}` : ''}, I’d like you to see my screen time in Gatekeeper. You’ll see ${mine[l]}. Open this link to say yes: ${link}`,
    messageTheirs: (n: string, link: string) => `Hi${n.trim() ? ` ${n.trim()}` : ''}, would you share your screen time with me in Gatekeeper? You choose what I see. Open this link: ${link}`,
    send: (n: string) => (n.trim() ? `Send to ${n.trim()}` : 'Send request'),
    copy: 'Copy',
    copied: 'Message copied',
    expires: (code: string) => `Works once, for 14 days · code ${code}`,
    haveCode: 'Have a code or link?',
  },

  code: {
    title: 'Have a code or link?',
    field: 'Code or link',
    hint: '6 letters and numbers, or paste the link',
    checking: 'Checking…',
    wrong: 'That code doesn’t work. Check it, or ask for a new link.',
    own: (n?: string) => `That’s your own request${n ? ` to ${n}` : ''}. You can send it again.`,
  },

  // Requests I sent that nobody has answered.
  waiting: {
    title: (n: string) => (n.trim() ? `Waiting for ${n.trim()}` : 'Waiting for an answer'),
    line: (sent: string, daysLeft: number) => `Sent ${sent.toLowerCase()} · ends in ${daysLeft} days`,
    resend: 'Send again',
    cancel: 'Cancel request',
    cancelled: 'Request cancelled',
  },

  // Rows.
  row: {
    sees: (l: Level | 'custom') => sees[l],
    level: (l: Level | 'custom') => short[l],
    levelLabel: (n: string, l: Level | 'custom') => `What ${n} sees: ${short[l]}`,
    today: (t: string) => `Today ${t}`,
  },

  // The menu on a "You share with" row.
  menu: {
    title: (n: string) => `What ${n} sees`,
    blocks: 'Tell them about blocks',
    pickParts: 'Pick each part…',
    stop: 'Stop sharing',
  },
  parts: {
    sheet: (n: string) => `What ${n} sees`,
  },

  // What's new: unlock asks.
  ask: {
    unlock: (n: string, minutes: number) => `${n} asks for ${minutes} minutes off Strict Mode`,
    off: (n: string) => `${n} asks to turn Strict Mode off, no end time`,
    where: (device: string, when: string) => `${when} · ${device}`,
    allow: 'Allow',
    notNow: 'Not now',
    allowLabel: (n: string, minutes?: number) => (minutes ? `Allow ${n}’s ${minutes} minutes` : `Allow ${n} to turn Strict Mode off`),
    notNowLabel: (n: string) => `Not now, ${n}`,
    allowed: (n: string, minutes?: number) => (minutes ? `${n} has ${minutes} minutes off Strict Mode` : `Strict Mode is off for ${n}`),
    declined: (n: string) => `${n}’s Strict Mode stays on`,
  },

  // What's new: blocks (the app doing its job, never a slip).
  block: {
    // [what] is null when their level hides names; [limit] when a time limit ran out.
    line: (what: string | null, limit: boolean, times: number, n: string) =>
      what === null ? `Gatekeeper blocked something for ${n}`
      : limit ? `${n} reached the ${what} time limit`
      : `Gatekeeper blocked ${what} for ${n}${times > 1 ? `, ${times} times` : ''}`,
    where: (device: string, when: string) => `${when} · ${device}`,
  },

  // What's new: someone's link or code.
  incoming: {
    shareTitle: (n: string) => `${n} wants to share their days with you`,
    shareLine: (l: Level | 'custom') => `You’ll see ${theirs[l]}. They can ask you to allow their Strict Mode unlocks.`,
    askTitle: (n: string) => `${n} would like to see your days`,
    askLine: 'Choose what they see. They can also allow your Strict Mode unlocks.',
    accept: 'Accept',
    shareMine: 'Share my days',
    notNow: 'Not now',
    accepted: (n: string) => `You can now see ${n}’s days`,
    shared: (n: string) => `${n} can now see your days`,
    dead: 'This link doesn’t work any more',
    deadLine: 'Links work once, for 14 days. Ask the person who sent it for a new one.',
    close: 'Close',
  },

  // Their days.
  day: {
    title: (n: string) => `${n}’s days`,
    today: 'Today',
    shares: (l: Level | 'custom') => `Shares ${theirs[l]} with you`,
    blocked: 'Blocked recently',
    blockLine: (what: string | null, limit: boolean, times: number) =>
      what === null ? 'Something was blocked' : limit ? `${what} time limit reached` : `${what} blocked${times === 2 ? ' twice' : times > 2 ? ` ${times} times` : ''}`,
    blockWhere: (device: string, when: string) => `${when} · ${device}`,
    stop: 'Stop seeing their days',
    stopLine: 'You can ask again later',
    stopped: (n: string) => `You no longer see ${n}’s days`,
  },

  stoppedSharing: (n: string) => `${n} no longer sees your days`,
  undo: 'Undo',
  levels: levelCopy,

  demo: { incomingShare: 'Link: shares with me', incomingAsk: 'Link: asks to see me', deadLink: 'Link: expired', newAsk: 'Partner asks', newBlock: 'Partner blocked' },
}
