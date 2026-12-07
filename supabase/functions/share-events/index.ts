// @ts-nocheck
// Generated from main.ts by build.mjs; edit main.ts.

// shared/rules.ts
var regexCache = /* @__PURE__ */ new Map();
function regex(source) {
  if (regexCache.has(source)) return regexCache.get(source) ?? null;
  let re = null;
  try {
    re = new RegExp(source, "i");
  } catch {
    re = null;
  }
  regexCache.set(source, re);
  return re;
}
function values(s, field) {
  const pick = (...v) => v.filter((x) => !!x);
  switch (field) {
    case "app":
      return pick(s.app, s.appName);
    case "title":
      return pick(s.title);
    case "domain":
      return pick(s.domain);
    case "url":
      return pick(s.url);
    case "page":
      return pick(s.page, s.title);
    // The extension sends every name a channel goes by, one per line (name, @handle, UC… id).
    // "@AsmonTV" and "AsmonTV" both match the handle.
    case "ytChannel": {
      const lines = (s.ytChannel ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
      return pick(...lines, ...lines.filter((x) => x.startsWith("@")).map((x) => x.slice(1)), s.ytChannel);
    }
    case "ytCategory":
      return pick(s.ytCategory);
    case "reddit":
      return redditValues(s);
    case "any":
      return pick(s.app, s.appName, s.title, s.domain, s.url, s.page, s.ytChannel, s.ytCategory, ...redditValues(s));
  }
}
function redditValues(s) {
  const lines = (s.reddit ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  lines.push(...redditOf(s.url ?? ""));
  const norm = [...new Set(lines.map(normReddit).filter(Boolean))];
  return [...norm, ...norm.filter((x) => /^[ru]\//.test(x)).map((x) => x.slice(2))];
}
function normReddit(v) {
  const t = v.trim().replace(/^https?:\/\/[^/]*reddit\.com/i, "").replace(/^\/+|\/+$/g, "");
  const m = t.match(/^(r|u|user)\/([\w-]+)$/i);
  if (!m) return t;
  return `${m[1].toLowerCase() === "r" ? "r" : "u"}/${m[2]}`;
}
function redditOf(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return [];
  }
  if (!/(^|\.)reddit\.com$/i.test(u.hostname)) return [];
  const m = u.pathname.match(/^\/(r|u|user)\/([\w-]+)/i);
  if (!m || /^(popular|all)$/i.test(m[2]) && m[1].toLowerCase() === "r") return [];
  return [`${m[1].toLowerCase() === "r" ? "r" : "u"}/${m[2]}`];
}
function testCond(c, s) {
  const needle = c.field === "reddit" && c.op !== "regex" ? normReddit(c.value) : c.value.trim();
  if (!needle) return false;
  const hay = values(s, c.field);
  if (hay.length === 0) return false;
  if (c.op === "regex") {
    const re = regex(needle);
    return !!re && hay.some((h) => re.test(h));
  }
  const n = needle.toLowerCase();
  return hay.some((raw) => {
    const h = raw.toLowerCase();
    switch (c.op) {
      case "contains":
        return h.includes(n);
      case "equals":
        return h === n;
      case "prefix":
        return h.startsWith(n);
      case "suffix":
        return h.endsWith(n);
      default:
        return false;
    }
  });
}
function ruleMatches(r, s) {
  return (testCond(r, s) || channelByName(r, s)) && (r.and ?? []).every((c) => testCond(c, s));
}
function channelByName(r, s) {
  return r.field === "ytChannel" && r.op === "equals" && !!r.label && r.label.trim() !== r.value.trim() && testCond({ field: "ytChannel", op: "equals", value: r.label }, s);
}
var FIELD_WEIGHT = { app: 1, domain: 2, any: 3, title: 3, url: 3, page: 3, ytChannel: 3, ytCategory: 3, reddit: 3 };
function specificity(r) {
  return FIELD_WEIGHT[r.field] * 10 + (r.op === "equals" ? 2 : 0) + (r.and ?? []).length * 5;
}

// shared/stats.ts
var UNCATEGORIZED = "__uncategorized__";
var NEUTRAL = 5;
function browserOfWindow(app) {
  const exe = (app.split(/[\\/]/).pop() ?? app).toLowerCase().replace(/\.exe$/, "");
  if (exe === "chrome") return "chrome";
  if (exe === "msedge") return "msedge";
  if (["firefox", "librewolf", "waterfox", "floorp", "zen", "palemoon", "mercury"].includes(exe)) return "firefox";
  if (exe === "brave") return "brave";
  if (exe === "opera" || exe === "opera_gx") return "opera";
  if (["vivaldi", "arc", "chromium", "thorium", "yandex", "supermium"].includes(exe)) return "chromium";
  return null;
}
function isPhoneBrowser(pkg) {
  return /^(com\.android\.chrome|com\.chrome\.(beta|dev|canary)|org\.mozilla\.|com\.microsoft\.emmx|com\.sec\.android\.app\.sbrowser|com\.brave\.browser|com\.opera\.|com\.duckduckgo\.mobile|com\.vivaldi\.browser|app\.vanadium\.browser|com\.kiwibrowser\.|org\.cromite\.|org\.bromite\.|io\.github\.forkmaintainers\.iceraven|us\.spotco\.fennec|org\.ironfoxoss\.)/.test(pkg);
}
function subjectOf(r) {
  return { app: r.app, appName: r.app_name, title: r.title, domain: r.domain, url: r.url ?? r.domain, page: r.title, ytChannel: r.yt_channel ?? null, ytCategory: r.yt_category ?? null };
}
function indexCategories(categories, uncategorizedRating = NEUTRAL) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const children = /* @__PURE__ */ new Map();
  for (const c of categories) {
    const k = c.parent_id && byId.has(c.parent_id) ? c.parent_id : null;
    children.set(k, [...children.get(k) ?? [], c]);
  }
  for (const list of children.values()) list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  const depth = /* @__PURE__ */ new Map();
  const walk = (parent, d) => {
    for (const c of children.get(parent) ?? []) {
      depth.set(c.id, d);
      walk(c.id, d + 1);
    }
  };
  walk(null, 0);
  return { byId, depth, children, uncategorizedRating };
}
function categorize(s, idx) {
  let best = null;
  let bestKey = [-1, -1, 0];
  for (const c of idx.byId.values()) {
    let spec = -1;
    for (const r of c.rules ?? []) if (ruleMatches(r, s)) spec = Math.max(spec, specificity(r));
    if (spec < 0) continue;
    const key = [spec, idx.depth.get(c.id) ?? 0, -c.position];
    if (key[0] > bestKey[0] || key[0] === bestKey[0] && (key[1] > bestKey[1] || key[1] === bestKey[1] && key[2] > bestKey[2])) {
      best = c;
      bestKey = key;
    }
  }
  return best?.id ?? UNCATEGORIZED;
}
function makeCategorizer(idx) {
  const cache = /* @__PURE__ */ new Map();
  return (r) => {
    if (r.cat) return r.cat;
    const k = `${r.source}|${r.app}|${r.app_name}|${r.domain}|${r.title}|${r.url}|${r.yt_channel ?? ""}|${r.yt_category ?? ""}`;
    let c = cache.get(k);
    if (c === void 0) {
      c = categorize(subjectOf(r), idx);
      cache.set(k, c);
    }
    return c;
  };
}
var PRIOR_S = 30 * 60;

// shared/overlap.ts
function fillPhoneMedia(evs) {
  const pages = /* @__PURE__ */ new Map();
  for (const e of evs) {
    if (e.source !== "web" || !e.domain || !isPhoneBrowser(e.app)) continue;
    const k = `${e.device_id}|${e.app}`;
    let l = pages.get(k);
    if (!l) pages.set(k, l = []);
    l.push({ s: e.s, domain: e.domain });
  }
  if (!pages.size) return evs;
  for (const l of pages.values()) l.sort((a, b) => a.s - b.s);
  for (const e of evs) {
    if (e.source !== "background" || e.domain || !isPhoneBrowser(e.app) || e.title === "Call" || e.title === "Phone call") continue;
    const l = pages.get(`${e.device_id}|${e.app}`);
    if (!l) continue;
    let hit = null;
    for (const p of l) {
      if (p.s <= e.s + 6e4) {
        if (e.s - p.s < 6 * 36e5) hit = p.domain;
      } else break;
    }
    if (!hit) continue;
    e.domain = hit;
    const cut = e.title?.lastIndexOf(" \xB7 ") ?? -1;
    if (hit === "youtube.com" && e.title && cut > 0 && !e.yt_channel) {
      e.yt_channel = e.title.slice(cut + 3);
      e.title = e.title.slice(0, cut);
    }
  }
  return evs;
}

// supabase/functions/share-events/main.ts
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
function serviceKey() {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (k) return k;
  try {
    return Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"))[0];
  } catch {
    return "";
  }
}
async function token(key, kind, v) {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${kind}|${v.toLowerCase()}`)));
  return `${kind}-${[...sig.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const base = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const svc = serviceKey();
    const auth = req.headers.get("Authorization") ?? "";
    const who = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon || svc } });
    if (!who.ok) return json({ error: "Sign in first" }, 401);
    const viewer = (await who.json()).id;
    const { id, from, to } = await req.json();
    const res = await fetch(`${base}/rest/v1/rpc/share_pack`, {
      method: "POST",
      headers: { apikey: svc, ...svc.startsWith("ey") ? { Authorization: `Bearer ${svc}` } : {}, "Content-Type": "application/json" },
      body: JSON.stringify({ p_viewer: viewer, p_id: id, p_from: from, p_to: to })
    });
    if (!res.ok) return json({ error: (await res.json().catch(() => ({})))?.message ?? "Not shared with you" }, 403);
    const pack = await res.json();
    const sc = pack.scope;
    const idx = indexCategories(pack.categories.map((c) => ({ ...c, rules: c.rules ?? [] })), pack.uncategorized ?? 5);
    const cat = makeCategorizer(idx);
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${svc}|${id}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const memo = /* @__PURE__ */ new Map();
    const tok = (kind, v) => {
      const k = `${kind}|${v}`;
      let t = memo.get(k);
      if (!t) memo.set(k, t = token(key, kind, v));
      return t;
    };
    const out = [];
    fillPhoneMedia(pack.events.map((e) => Object.assign(e, { s: Date.parse(e.started_at) })));
    for (const e of pack.events) {
      const c = cat({ ...e, seconds: e.duration_s });
      const ev = { ...e, cat: c };
      if (!sc.apps) {
        if (!(e.source === "web" || e.source === "window" && browserOfWindow(e.app) || e.source === "app" && isPhoneBrowser(e.app))) {
          ev.app = await tok("app", e.app);
          ev.app_name = null;
        }
        ev.domain = e.domain ? await tok("site", e.domain) : null;
      }
      if (!sc.apps || !sc.titles) {
        ev.title = null;
        ev.yt_channel = null;
        ev.yt_category = null;
      }
      if (!sc.apps || !sc.addresses) ev.url = null;
      out.push(ev);
    }
    return json({ scope: sc, events: out });
  } catch (e) {
    return json({ error: String(e.message ?? e) }, 500);
  }
});
