// The built-in "Adult content" rule on both layouts: what it catches, said plainly, and the things
// you've said aren't adult (each can be taken back). The detector is shared/adult.ts, via
// adultHit in shared/rules.ts; see docs/adult-content-rule.md for its sources and limits.
import type { Rule } from '../../../../shared/rules'
import { IBtn } from '../../ui/kit'

export const ADULT_HELP = 'Catches sites on a built-in list of adult sites, and pages or apps with explicit words in their address or title. Gatekeeper checks this itself; nothing is sent to another service. It’s careful, so it can miss some. If it catches something that isn’t adult, say so in Where would this go?'

/** Shown where a rule's value would be. */
export function AdultRuleInfo({ rule, disabled, onChange }: { rule?: Rule; disabled?: boolean; onChange?: (r: Rule) => void }) {
  const except = rule?.except ?? []
  return (
    <div className="adult-rule col gap-8">
      <span className="t-bm c-muted adult-rule-help">{ADULT_HELP}</span>
      {except.length > 0 && rule && (
        <div className="col gap-4">
          <span className="t-ll c-muted">Not adult</span>
          <div className="adult-except">
            {except.map((e) => (
              <span key={e} className="adult-except-chip t-bm">
                <span className="ellipsis">{e}</span>
                {!disabled && onChange && <IBtn sm icon="close" label={`Count ${e} again`} onClick={() => onChange({ ...rule, except: except.filter((x) => x !== e) })} />}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** A rule line's words: "Adult content" and how many things were cleared. */
export const adultLine = (r: Rule) => `Built-in detection${r.except?.length ? ` · ${r.except.length} not adult` : ''}`
