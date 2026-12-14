// "Where would this go?": type an app, site, title, YouTube channel or subreddit and see the
// category it lands in and the rule that decides, or that nothing catches it. One component for
// the PC card and the phone section; useWhereTest is the one test both use.
import { useState } from 'react'
import { adultKey, describeRule, ruleMatches, specificity } from '../../../../shared/rules'
import { supabase } from '../../supabase'
import type { Category } from '../../../../shared/model'
import { bandOf, categorize, pathOf, ratingOf, UNCATEGORIZED } from '../../../../shared/stats'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Btn, Field, SectionHeader } from '../../ui/kit'
import { Dot } from '../parts'
import type { TestResult } from './model'

/** What you typed, as everything it could be: an app, a site or address, a title, a channel, a subreddit. */
export function subjectFor(q: string) {
  const domain = q.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
  return { app: q, appName: q, title: q, domain, url: /^https?:\/\//.test(q) ? q : `https://${q}`, page: q, ytChannel: q, reddit: q }
}

export function useWhereTest(): (q: string) => TestResult {
  const { catIndex, reload, toast } = useStore()
  // "This isn't adult": remembered on that category's Adult content rule (as its site, app or title).
  const clear = async (cat: Category, key: string) => {
    const before = cat.rules
    const rules = before.map((r) => (r.field === 'adult' ? { ...r, except: [...new Set([...(r.except ?? []), key])] } : r))
    const res = await supabase.from('categories').update({ rules }).eq('id', cat.id)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast(`${key} won’t count as adult content`, { action: { label: 'Undo', run: async () => { await supabase.from('categories').update({ rules: before }).eq('id', cat.id); await reload() } } })
  }
  return (q) => {
    const subject = subjectFor(q)
    const win = categorize(subject, catIndex)
    if (win === UNCATEGORIZED) return { winner: null, others: [] }
    const best = (c: Category) => (c.rules ?? []).filter((r) => ruleMatches(r, subject)).sort((a, b) => specificity(b) - specificity(a))[0]
    const w = catIndex.byId.get(win)!
    const wr = best(w)!
    const path = (cid: string) => pathOf(cid, catIndex).map((c) => c.name).join(' › ')
    const others = [...catIndex.byId.values()].filter((c) => c.id !== win).map((c) => ({ c, r: best(c) })).filter((x) => x.r)
      .map(({ c, r }) => ({ path: path(c.id), rule: describeRule(r!),
        why: specificity(r!) < specificity(wr) ? `less specific than ${w.name}’s rule` : (catIndex.depth.get(c.id) ?? 0) < (catIndex.depth.get(win) ?? 0) ? `${w.name} sits deeper` : `${w.name} is listed first` }))
    const r = ratingOf(win, catIndex)
    const key = adultKey(subject)
    const notAdult = wr.field === 'adult' && key ? () => void clear(w, key) : undefined
    return { winner: { id: win, path: path(win), rule: describeRule(wr), feeling: bandOf(r).name, color: w.color ?? bandOf(r).color, notAdult }, others }
  }
}

const HELP = 'Type an app, site, page title, YouTube channel or subreddit to see which category it lands in, and the rule that puts it there.'

/** `card` on a PC (in the left column), `section` on a phone (under the list). Same parts, same words. */
export function WhereWouldThisGo({ test, frame }: { test: (q: string) => TestResult; frame: 'card' | 'section' }) {
  const [q, setQ] = useState('')
  const res = q.trim() ? test(q.trim()) : null
  const body = (
    <>
      <span className="t-bm c-muted cat-test-help" id="where-help">{HELP}</span>
      <Field value={q} onChange={setQ} placeholder="youtube.com, Steam, @handle, r/name" sm={frame === 'card'} aria-label="Where would this go?" aria-describedby="where-help" />
      <div className="cat-test-out" aria-live="polite">
        {res && (res.winner ? (
          <div className="cat-test-result">
            <span className="cat-test-line"><Dot color={res.winner.color} /><span className="t-bl grow">{res.winner.path}</span><span className="t-bm c-muted">{res.winner.feeling}</span></span>
            <span className="t-bm c-muted">Rule: {res.winner.rule}</span>
            {res.winner.notAdult && <Btn kind="text" className="cat-test-fix" onClick={res.winner.notAdult}>This isn’t adult</Btn>}
            {res.others.length > 0 && (
              <div className="cat-test-others">
                <span className="t-ll">Also matches</span>
                {res.others.map((o) => <span key={o.path} className="t-bm"><b>{o.path}</b> · {o.rule} <span className="c-muted">({o.why})</span></span>)}
              </div>
            )}
          </div>
        ) : (
          <span className="cat-test-line t-bm c-muted"><Icon name="info" size={18} />Not sorted: no rule matches it.</span>
        ))}
      </div>
    </>
  )
  if (frame === 'card') return <section className="card pad cat-test card-test"><h2 className="t-tm">Where would this go?</h2>{body}</section>
  return <><SectionHeader title="Where would this go?" /><div className="set-fields cat-test">{body}</div></>
}
