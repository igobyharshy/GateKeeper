// A profile's name on the phone (owner's list 5): its own full-width line under the top bar (the
// M3 medium top app bar), wrapping to two lines, so the switch and ⋮ never squeeze it. It is the
// rename field too: tap, type, done; empty puts the old name back. [onHidden] tells the page when
// it has scrolled away, so the bar can show the name instead.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export function ProfileHeader({ name, summary, editable, select, onRename, onHidden }: {
  name: string; summary: string; editable: boolean
  /** A new profile: the name is selected, ready to type over. */
  select?: boolean
  onRename: (name: string) => void
  onHidden?: (hidden: boolean) => void
}) {
  const [v, setV] = useState(name)
  const box = useRef<HTMLTextAreaElement>(null)
  const head = useRef<HTMLDivElement>(null)
  useEffect(() => { if (document.activeElement !== box.current) setV(name) }, [name])
  // One or two lines, as the name needs.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [v])
  useEffect(() => { if (select) { box.current?.focus(); box.current?.select() } }, [select])
  useEffect(() => {
    const el = head.current
    if (!el || !onHidden || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => onHidden(!e.isIntersecting), { rootMargin: '-120px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [onHidden])
  const done = () => {
    const t = v.trim().replace(/\s+/g, ' ')
    if (!t) { setV(name); return }
    if (t !== name) onRename(t)
  }
  return (
    <div className="prof-head" ref={head}>
      <textarea ref={box} className="prof-name" rows={1} value={v} aria-label="Profile name" readOnly={!editable} spellCheck={false}
        onChange={(e) => setV(e.target.value.replace(/\n/g, ''))} onBlur={done}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } if (e.key === 'Escape') { setV(name); e.currentTarget.blur() } }} />
      <span className="prof-sum">{summary}</span>
    </div>
  )
}
