// Small web-only helpers for "When you're blocked": the icon for each kind, the add buttons, ids.
import { linkInfo, type Anchor, type AnchorKind } from '../../../shared/anchors'
import type { IconName } from '../ui/Icon'

export function kindIcon(a: Pick<Anchor, 'kind' | 'url'>): IconName {
  switch (a.kind) {
    case 'breathe': return 'air'
    case 'note': return 'note'
    case 'think': return 'schedule'
    case 'do': return 'task'
    case 'link': return linkInfo(a.url ?? '')?.kind.startsWith('youtube') ? 'video' : 'globe'
    case 'app': return 'apps'
  }
}

/** The kinds a person adds (Breathe is built in). */
export const STARTERS: { kind: AnchorKind; label: string }[] = [
  { kind: 'note', label: 'Note to self' },
  { kind: 'think', label: 'Think it through' },
  { kind: 'do', label: 'Something to do' },
  { kind: 'link', label: 'Link' },
  { kind: 'app', label: 'App to open' },
]

export const newId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
