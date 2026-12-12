// The tile in front of an app or site: its own logo where we know it, otherwise a coloured letter.
import type { IconType } from 'react-icons'
import {
  SiYoutube, SiReddit, SiX, SiInstagram, SiDiscord, SiFigma, SiSpotify, SiSteam, SiGithub, SiWhatsapp, SiClaude,
  SiTwitch, SiNetflix, SiGooglechrome, SiVivaldi, SiFirefoxbrowser, SiGmail, SiGoogle, SiTelegram, SiNotion, SiWikipedia,
  SiStackoverflow, SiPinterest, SiFacebook, SiTiktok, SiBrave, SiOpera, SiPerplexity, SiDuolingo, SiMedium, SiSubstack,
  SiQuora, SiSnapchat, SiMessenger, SiSignal, SiZoom, SiGooglemeet, SiGoogledocs, SiGoogledrive, SiGooglecalendar,
  SiGooglemaps, SiObsidian, SiVercel, SiSupabase, SiAndroidstudio, SiBlender, SiChessdotcom, SiLichess, SiEpicgames,
  SiPlaystation, SiApplemusic, SiSoundcloud, SiYoutubemusic, SiThreads, SiBluesky, SiMastodon, SiProtonmail,
  SiAndroid, SiGoogleplay, SiGooglegemini, SiGitlab, SiNpm, SiJetbrains, SiDocker, SiPostman, SiPenpot, SiLibrewolf,
} from 'react-icons/si'
import { VscVscode } from 'react-icons/vsc'
import { MdTerminal, MdWeb } from 'react-icons/md'
import { cx } from './kit'

interface Brand { icon: IconType; color: string }
const B = (icon: IconType, color: string): Brand => ({ icon, color })

/** By site (without www.) and by app name / package / exe, lower case. */
const BRANDS: Record<string, Brand> = {
  'youtube.com': B(SiYoutube, '#ff0000'), youtube: B(SiYoutube, '#ff0000'), 'com.google.android.youtube': B(SiYoutube, '#ff0000'),
  'music.youtube.com': B(SiYoutubemusic, '#ff0000'), 'youtube music': B(SiYoutubemusic, '#ff0000'),
  'reddit.com': B(SiReddit, '#ff4500'), reddit: B(SiReddit, '#ff4500'), 'com.reddit.frontpage': B(SiReddit, '#ff4500'),
  'x.com': B(SiX, 'var(--on-surface)'), 'twitter.com': B(SiX, 'var(--on-surface)'), twitter: B(SiX, 'var(--on-surface)'), x: B(SiX, 'var(--on-surface)'),
  'instagram.com': B(SiInstagram, '#e4405f'), instagram: B(SiInstagram, '#e4405f'), 'com.instagram.android': B(SiInstagram, '#e4405f'),
  'discord.com': B(SiDiscord, '#5865f2'), discord: B(SiDiscord, '#5865f2'),
  'figma.com': B(SiFigma, '#f24e1e'), figma: B(SiFigma, '#f24e1e'),
  'open.spotify.com': B(SiSpotify, '#1db954'), spotify: B(SiSpotify, '#1db954'),
  steam: B(SiSteam, '#1b2838'), 'store.steampowered.com': B(SiSteam, '#1b2838'), steamwebhelper: B(SiSteam, '#1b2838'),
  'github.com': B(SiGithub, 'var(--on-surface)'), github: B(SiGithub, 'var(--on-surface)'), 'github desktop': B(SiGithub, 'var(--on-surface)'),
  'web.whatsapp.com': B(SiWhatsapp, '#25d366'), whatsapp: B(SiWhatsapp, '#25d366'),
  'claude.ai': B(SiClaude, '#d97757'), claude: B(SiClaude, '#d97757'),
  'twitch.tv': B(SiTwitch, '#9146ff'), twitch: B(SiTwitch, '#9146ff'),
  'netflix.com': B(SiNetflix, '#e50914'), netflix: B(SiNetflix, '#e50914'),
  chrome: B(SiGooglechrome, '#4285f4'), 'google chrome': B(SiGooglechrome, '#4285f4'),
  vivaldi: B(SiVivaldi, '#ef3939'), firefox: B(SiFirefoxbrowser, '#ff7139'), librewolf: B(SiLibrewolf, '#00acff'),
  brave: B(SiBrave, '#fb542b'), opera: B(SiOpera, '#ff1b2d'),
  'mail.google.com': B(SiGmail, '#ea4335'), gmail: B(SiGmail, '#ea4335'),
  'google.com': B(SiGoogle, '#4285f4'),
  'web.telegram.org': B(SiTelegram, '#26a5e4'), telegram: B(SiTelegram, '#26a5e4'),
  'notion.so': B(SiNotion, 'var(--on-surface)'), notion: B(SiNotion, 'var(--on-surface)'),
  'wikipedia.org': B(SiWikipedia, 'var(--on-surface)'), 'en.wikipedia.org': B(SiWikipedia, 'var(--on-surface)'),
  'stackoverflow.com': B(SiStackoverflow, '#f58025'),
  'pinterest.com': B(SiPinterest, '#bd081c'), pinterest: B(SiPinterest, '#bd081c'),
  'facebook.com': B(SiFacebook, '#0866ff'), facebook: B(SiFacebook, '#0866ff'),
  'tiktok.com': B(SiTiktok, 'var(--on-surface)'), tiktok: B(SiTiktok, 'var(--on-surface)'),
  'perplexity.ai': B(SiPerplexity, '#1fb8cd'),
  'duolingo.com': B(SiDuolingo, '#58cc02'), duolingo: B(SiDuolingo, '#58cc02'),
  'medium.com': B(SiMedium, 'var(--on-surface)'), 'substack.com': B(SiSubstack, '#ff6719'),
  'quora.com': B(SiQuora, '#b92b27'), snapchat: B(SiSnapchat, '#fffc00'), messenger: B(SiMessenger, '#0084ff'),
  signal: B(SiSignal, '#3a76f0'), zoom: B(SiZoom, '#0b5cff'), 'meet.google.com': B(SiGooglemeet, '#00897b'),
  'docs.google.com': B(SiGoogledocs, '#4285f4'), 'drive.google.com': B(SiGoogledrive, '#1fa463'),
  'calendar.google.com': B(SiGooglecalendar, '#4285f4'), 'maps.google.com': B(SiGooglemaps, '#34a853'),
  obsidian: B(SiObsidian, '#7c3aed'), 'vercel.com': B(SiVercel, 'var(--on-surface)'), 'supabase.com': B(SiSupabase, '#3ecf8e'),
  'android studio': B(SiAndroidstudio, '#3ddc84'), studio64: B(SiAndroidstudio, '#3ddc84'), blender: B(SiBlender, '#e87d0d'),
  'chess.com': B(SiChessdotcom, '#81b64c'), 'lichess.org': B(SiLichess, 'var(--on-surface)'),
  'epic games launcher': B(SiEpicgames, 'var(--on-surface)'), epicgameslauncher: B(SiEpicgames, 'var(--on-surface)'),
  'playstation.com': B(SiPlaystation, '#0070d1'), 'music.apple.com': B(SiApplemusic, '#fa243c'), 'soundcloud.com': B(SiSoundcloud, '#ff5500'),
  'threads.net': B(SiThreads, 'var(--on-surface)'), 'bsky.app': B(SiBluesky, '#1185fe'), 'mastodon.social': B(SiMastodon, '#6364ff'),
  'mail.proton.me': B(SiProtonmail, '#6d4aff'), 'play.google.com': B(SiGoogleplay, '#01875f'), 'gemini.google.com': B(SiGooglegemini, '#8e75b2'),
  'gitlab.com': B(SiGitlab, '#fc6d26'), 'npmjs.com': B(SiNpm, '#cb3837'), docker: B(SiDocker, '#2496ed'), 'docker desktop': B(SiDocker, '#2496ed'),
  postman: B(SiPostman, '#ff6c37'), 'penpot.app': B(SiPenpot, 'var(--on-surface)'), 'design.penpot.app': B(SiPenpot, 'var(--on-surface)'),
  'visual studio code': B(VscVscode, '#2f80ed'), code: B(VscVscode, '#2f80ed'), vscodium: B(VscVscode, '#2f80ed'),
  'intellij idea': B(SiJetbrains, 'var(--on-surface)'),
  terminal: B(MdTerminal, 'var(--on-surface-variant)'), windowsterminal: B(MdTerminal, 'var(--on-surface-variant)'), 'windows terminal': B(MdTerminal, 'var(--on-surface-variant)'),
  'powershell': B(MdTerminal, 'var(--on-surface-variant)'), cmd: B(MdTerminal, 'var(--on-surface-variant)'),
  android: B(SiAndroid, '#3ddc84'),
}

export function brandOf(label: string, domain?: string | null, app?: string | null): Brand | null {
  const d = (domain ?? '').toLowerCase().replace(/^(www|m|mobile)\./, '')
  if (d) {
    if (BRANDS[d]) return BRANDS[d]
    // a sub-site of a known one (gaming.youtube.com, old.reddit.com)
    const parent = d.split('.').slice(-2).join('.')
    if (BRANDS[parent] && parent !== 'google.com') return BRANDS[parent]
  }
  const exe = (app ?? '').split(/[\\/]/).pop()?.toLowerCase().replace(/\.exe$/, '') ?? ''
  return BRANDS[label.toLowerCase()] ?? BRANDS[(app ?? '').toLowerCase()] ?? BRANDS[exe] ?? null
}

/** A calm colour per name, so the same app always gets the same letter tile. */
const TINTS = ['purple', 'blue', 'teal', 'green', 'yellow', 'peach', 'grey']
function tint(s: string) {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0
  return TINTS[Math.abs(h) % TINTS.length]
}

export function AppMark({ label, domain, app, web, size = 32, className }: { label: string; domain?: string | null; app?: string | null; web?: boolean; size?: number; className?: string }) {
  // A site's line never borrows its browser's icon (the app of a site line is the browser that showed it).
  const b = brandOf(label, domain, web ? null : app)
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.28) }
  if (b) {
    const I = b.icon
    return <span className={cx('appmark', className)} style={style} aria-hidden><I style={{ width: size * 0.56, height: size * 0.56, color: b.color }} /></span>
  }
  if (web) {
    return <span className={cx('appmark', className)} style={style} aria-hidden><MdWeb style={{ width: size * 0.56, height: size * 0.56 }} className="c-muted" /></span>
  }
  const t = tint(label.toLowerCase())
  const ch = label.replace(/^www\./, '').match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? '•'
  return (
    <span className={cx('appmark letter', size >= 28 && 'big', className)} aria-hidden
      style={{ ...style, background: `var(--c-${t}-bg)`, color: `var(--c-${t}-fg)`, fontSize: `var(--mark-fs, ${Math.round(size * 0.42)}px)` }}>{ch}</span>
  )
}
