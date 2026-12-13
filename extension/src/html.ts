/**
 * Safe HTML for the popup and block page, without innerHTML.
 *
 * `html\`...\`` escapes every value put into it, so text from pages, profiles or the server can
 * never become markup. Only other `html` results (icons, nested pieces) and lists of them go in
 * as markup. `mount()` parses the result into a detached document and moves its nodes in.
 */
export class Html {
  constructor(readonly value: string) {}
  toString() {
    return this.value
  }
}

type Part = Html | string | number | boolean | null | undefined | Part[]

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c])

function part(v: Part): string {
  if (v instanceof Html) return v.value
  if (Array.isArray(v)) return v.map(part).join('')
  if (v == null || v === false) return ''
  return escape(String(v))
}

export function html(strings: TemplateStringsArray, ...values: Part[]): Html {
  let out = strings[0]
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1]
  return new Html(out)
}

/** Fixed markup written in this extension's own source (never anything from outside). */
export const trusted = (s: string) => new Html(s)

/** Replace `el`'s contents with `content`. */
export function mount(el: Element, content: Html) {
  const doc = new DOMParser().parseFromString(`<body>${content.value}</body>`, 'text/html')
  el.replaceChildren(...[...doc.body.childNodes])
}
