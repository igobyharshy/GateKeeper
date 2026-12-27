// The float timer in a real Chromium with the built extension: fake Reddit, YouTube Shorts and an article page
// (Playwright routes), counting posts at 1.5 s, the Shorts pill, limits, the menu and dragging to a corner.
// Usage: OUT=/tmp/float node tools/screens/ext_float_timer.js [plain|limits|words] [--dark]  (build the extension first)
// Loads the built extension in Chromium, serves fake Reddit/YouTube pages, and screenshots the float timer.
const { chromium } = require('playwright')
const path = require('path')
const EXT = require('path').resolve(__dirname, '../../extension/dist/chrome')
const OUT = process.env.OUT || '/tmp/float'; require('fs').mkdirSync(OUT, { recursive: true }); const out = (n) => `${OUT}/${n}.png`
const posts = (n) => Array.from({ length: n }, (_, i) => `<shreddit-post id="t3_p${i}" subreddit-prefixed-name="r/${i % 2 ? 'GTA6' : 'pics'}" post-title="Post number ${i}" style="display:block;height:420px;margin:12px auto;max-width:640px;border-radius:16px;background:${i % 2 ? '#e8e6f0' : '#dfe9e2'};padding:16px;font:16px sans-serif">r/${i % 2 ? 'GTA6' : 'pics'} · Post number ${i}<a href="/r/x/comments/p${i}/t/" style="display:block">comments</a></shreddit-post>`).join('')
const PAGES = {
  'https://www.reddit.com/': `<!doctype html><html><head><title>Reddit - Home</title></head><body style="margin:0;background:#fff">${posts(30)}</body></html>`,
  'https://www.reddit.com/r/GTA6/': `<!doctype html><html><head><title>r/GTA6</title></head><body style="margin:0;background:#fff">${posts(30)}</body></html>`,
  'https://www.youtube.com/shorts/abcDEF12345': `<!doctype html><html><head><title>Short - YouTube</title></head><body style="margin:0;background:#0f0f0f;height:100vh"><div style="width:360px;height:640px;margin:24px auto;border-radius:16px;background:linear-gradient(#444,#222)"></div></body></html>`,
  'https://www.youtube.com/shorts/xyzXYZ98765': `<!doctype html><html><head><title>Short 2 - YouTube</title></head><body style="margin:0;background:#0f0f0f;height:100vh"><div style="width:360px;height:640px;margin:24px auto;border-radius:16px;background:linear-gradient(#335,#113)"></div></body></html>`,
  'https://example.org/article': `<!doctype html><html><head><title>An article</title></head><body style="margin:0;background:#fafafa;font:18px Georgia;padding:40px">${'<p>Lorem ipsum dolor sit amet. '.repeat(80)}</p></body></html>`,
}
;(async () => {
  const dark = process.argv.includes('--dark')
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  })
  await ctx.route('**/*', (r) => {
    const u = r.request().url().split('#')[0]
    if (PAGES[u]) return r.fulfill({ contentType: 'text/html', body: PAGES[u] })
    if (/reddit|youtube|example\.org|ytimg|googlevideo/.test(u)) return r.fulfill({ status: 204, body: '' })
    return r.continue()
  })
  let [sw] = ctx.serviceWorkers()
  if (!sw) sw = await ctx.waitForEvent('serviceworker')
  const scenario = process.argv[2] || 'plain'
  await sw.evaluate(async (scenario) => {
    const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const mid = new Date(); mid.setHours(0, 0, 0, 0)
    const set = (id, name, phone, minutes) => ({ id, name, enabled: true, position: 0, config: { block: [{ field: 'domain', op: 'equals', value: id === 'yt' ? 'youtube.com' : 'reddit.com' }], allow: [], allowanceMinutes: minutes, days: [0,1,2,3,4,5,6], resetMinute: 0, phone } })
    const st = { today: { day, sites: { 'reddit.com': 522, 'youtube.com': 1310, 'example.org': 95 } }, seenToday: { day, sites: { 'reddit.com': { reels: 0, posts: 37 }, 'youtube.com': { reels: 12, posts: 0 } } }, floatPrefs: { on: true } }
    if (scenario === 'limits') {
      st.sets = [set('rd', 'Social', { posts: 60 }, 45), set('yt', 'Video', { reels: 30 }, 60)]
      st.usage = { [`rd@${mid.getTime()}`]: 1440 }
      st.counts = { [`rd#posts@${mid.getTime()}`]: 48, [`yt#reels@${mid.getTime()}`]: 12 }
    }
    if (scenario === 'words') st.floatPrefs = { on: true, format: 'words', corner: 'tr', size: 120 }
    await chrome.storage.local.set(st)
  }, scenario)
  await new Promise((r) => setTimeout(r, 1200))
  await sw.evaluate(async (scenario) => {
    const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const mid = new Date(); mid.setHours(0, 0, 0, 0)
    const set = (id, name, phone, minutes) => ({ id, name, enabled: true, position: 0, config: { block: [{ field: 'domain', op: 'equals', value: id === 'yt' ? 'youtube.com' : 'reddit.com' }], allow: [], allowanceMinutes: minutes, days: [0,1,2,3,4,5,6], resetMinute: 0, phone } })
    const st = { today: { day, sites: { 'reddit.com': 522, 'youtube.com': 1310, 'example.org': 95 } }, seenToday: { day, sites: { 'reddit.com': { reels: 0, posts: 37 }, 'youtube.com': { reels: 12, posts: 0 } } }, floatPrefs: { on: true } }
    if (scenario === 'limits') {
      st.sets = [set('rd', 'Social', { posts: 60 }, 45), set('yt', 'Video', { reels: 30 }, 60)]
      st.usage = { [`rd@${mid.getTime()}`]: 1440 }
      st.counts = { [`rd#posts@${mid.getTime()}`]: 48, [`yt#reels@${mid.getTime()}`]: 12 }
    }
    if (scenario === 'words') st.floatPrefs = { on: true, format: 'words', corner: 'tr', size: 120 }
    await chrome.storage.local.set(st)
  }, scenario)
  await new Promise((r) => setTimeout(r, 1500))
  const page = await ctx.newPage()
  const shot = async (name, url, fn) => {
    await page.goto(url)
    await page.waitForTimeout(1800)
    if (fn) await fn()
    await page.screenshot({ path: out(`${scenario}-${name}${dark ? '-dark' : ''}`), clip: { x: 760, y: 560, width: 520, height: 240 } })
  }
  const shotFull = async (name) => page.screenshot({ path: out(`${scenario}-${name}${dark ? '-dark' : ''}-full`) })
  await shot('reddit', 'https://www.reddit.com/')
  // Scroll slowly so posts stay 1.5 s each, then a fast flick that shouldn't count.
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 430); await page.waitForTimeout(1900) }
  await page.waitForTimeout(800)
  await page.screenshot({ path: out(`${scenario}-reddit-after-scroll${dark ? '-dark' : ''}`), clip: { x: 760, y: 560, width: 520, height: 240 } })
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 430); await page.waitForTimeout(150) }
  await page.waitForTimeout(2500)
  const seen = await sw.evaluate(async () => (await chrome.storage.local.get(['seenToday', 'seenQueue'])))
  console.log('after scrolling:', JSON.stringify(seen.seenToday.sites['reddit.com']), 'queued', Object.keys(seen.seenQueue || {}).length, JSON.stringify(Object.values(seen.seenQueue || {})[0]))
  await shot('short', 'https://www.youtube.com/shorts/abcDEF12345')
  await shotFull('short')
  await shot('article', 'https://example.org/article')
  // The menu.
  await page.goto('https://www.reddit.com/r/GTA6/'); await page.waitForTimeout(1500)
  const box = await page.evaluate(() => { const h = document.querySelector('gatekeeper-float'); const r = h.getBoundingClientRect(); return { x: r.right - 30, y: r.bottom - 20 } })
  await page.mouse.click(box.x, box.y); await page.waitForTimeout(300)
  await page.screenshot({ path: out(`${scenario}-menu${dark ? '-dark' : ''}`), clip: { x: 880, y: 380, width: 400, height: 420 } })
  await page.keyboard.press('Escape')
  // Drag to the top-left corner.
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(400, 200, { steps: 8 }); await page.mouse.move(120, 80, { steps: 8 }); await page.mouse.up()
  await page.waitForTimeout(600)
  await page.screenshot({ path: out(`${scenario}-dragged${dark ? '-dark' : ''}`), clip: { x: 0, y: 0, width: 520, height: 200 } })
  console.log('corner now', JSON.stringify((await sw.evaluate(async () => (await chrome.storage.local.get('floatPrefs')).floatPrefs))))
  await ctx.close()
})().catch((e) => { console.error(e); process.exit(1) })
