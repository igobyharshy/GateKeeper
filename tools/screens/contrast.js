(sel) => {
  // WCAG contrast of every text leaf matching [sel] against its composited background (opacity included).
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2], p.length>3?p[3]:1]; };
  const lum = ([r,g,b]) => { const f = v => { v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4) }; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
  const blend = (fg, bg) => [0,1,2].map(i => fg[i]*fg[3] + bg[i]*(1-fg[3])).concat(1);
  const bgOf = (el) => { const stack=[]; let e=el; while(e){ const c=parse(getComputedStyle(e).backgroundColor); if(c && c[3]>0) stack.push(c); if(c && c[3]>=1) break; e=e.parentElement; } let b=[255,255,255,1]; if(!stack.length||stack[stack.length-1][3]<1) b = parse(getComputedStyle(document.body).backgroundColor)||b; for(let i=stack.length-1;i>=0;i--) b=blend(stack[i],b); return b; };
  const out = [];
  const seen = new Set();
  document.querySelectorAll(sel).forEach(el => {
    if (!el.childNodes.length) return;
    const txt = [...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
    if (!txt) return;
    const r = el.getBoundingClientRect(); if (r.width===0||r.height===0) return;
    const s = getComputedStyle(el); if (s.visibility==='hidden') return;
    if (el.closest(':disabled')) return; // WCAG 1.4.3 exempts inactive controls
    let op = 1, e = el; while (e) { op *= +getComputedStyle(e).opacity; e = e.parentElement; }
    const bg = bgOf(el); let fg = parse(s.color); fg = [fg[0],fg[1],fg[2], fg[3]*op];
    const f = blend(fg, bg);
    const L1 = lum(f), L2 = lum(bg); const cr = (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
    const fs = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const large = fs >= 24 || (fs >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    const key = s.color + '|' + bg.join(',') + '|' + fs;
    if (cr < need && !seen.has(key)) { seen.add(key); out.push(`${cr.toFixed(2)} need ${need} ${fs}px "${txt.slice(0,30)}" ${el.className && el.className.baseVal===undefined ? el.className : ''} fg=${s.color} op=${op.toFixed(2)} bg=rgb(${bg.slice(0,3).map(Math.round)})`); }
  });
  return out;
}
