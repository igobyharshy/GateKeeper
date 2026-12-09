from h import *
def mainx(page): return page.evaluate("()=>document.querySelector('.main').innerText").replace('\n',' | ')
def dstate(page): return (page.url.split('4173')[1], page.evaluate("()=>history.length"), page.evaluate("()=>history.state&&history.state.idx"))
def mk():
    shares = [share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam'), share('s5','viewer','Alex'), share('s4','owner','Priya',scope=SC_SCORE)]
    asks = [{"id": "a1", "who": "Alex", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"},
            {"id": "a2", "who": "Alex", "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:45:00Z"}]
    blocks = [{"id": f"b{i}", "share": "s5", "who": "Alex", "at": f"2026-11-30T{5+i:02d}:10:00Z", "kind": "site", "what": f"site{i}.com", "app_name": None, "device": "PC" if i%2 else None} for i in range(12)][::-1]
    return World(shares=shares, asks=asks, blocks=blocks)
