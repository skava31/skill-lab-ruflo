import sys
out = sys.argv[1]
rows = [("Time to build", 402, 338, "6m 42s", "5m 38s"),
        ("Tokens used", 2.77, 1.22, "2.8M", "1.2M"),
        ("Tests written", 63, 18, "63", "18")]
themes = {"light": dict(s1="#257de0", s2="#f47230", t1="#191919", t2="#666666"),
          "dark":  dict(s1="#338ced", s2="#e76624", t1="#efefef", t2="#9c9c9c")}
X0, MAXW, BH, GAP, W = 72, 400, 14, 2, 640
def bar(x, y, w, c):
    w = max(w, 8)
    return (f'<path d="M{x},{y} h{w-4} a4,4 0 0 1 4,4 v{BH-8} a4,4 0 0 1 -4,4 h{-(w-4)} z" fill="{c}"/>')
for name, t in themes.items():
    f = 'font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif"'
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="284" viewBox="0 0 {W} 284" {f} role="img" aria-label="ruflo vs plain Claude Code: time 6m42s vs 5m38s, tokens 2.8M vs 1.2M, tests 63 vs 18">']
    # legend
    p.append(f'<rect x="{X0}" y="12" width="12" height="12" rx="3" fill="{t["s1"]}"/><text x="{X0+18}" y="22" font-size="13" fill="{t["t1"]}">ruflo</text>')
    p.append(f'<rect x="{X0+80}" y="12" width="12" height="12" rx="3" fill="{t["s2"]}"/><text x="{X0+98}" y="22" font-size="13" fill="{t["t1"]}">plain Claude Code</text>')
    y = 52
    for title, a, b, la, lb in rows:
        m = max(a, b)
        p.append(f'<text x="{X0-60}" y="{y}" font-size="14" font-weight="600" fill="{t["t1"]}">{title}</text>')
        y += 10
        for i, (v, lab, c, who) in enumerate([(a, la, t["s1"], "ruflo"), (b, lb, t["s2"], "plain")]):
            by = y + i*(BH+GAP)
            w = v/m*MAXW
            p.append(f'<text x="{X0-8}" y="{by+11}" font-size="12" text-anchor="end" fill="{t["t2"]}">{who}</text>')
            p.append(bar(X0, by, w, c))
            p.append(f'<text x="{X0+w+8}" y="{by+11}" font-size="12" fill="{t["t1"]}">{lab}</text>')
        y += 2*BH + GAP + 34
    p.append(f'<text x="{X0-60}" y="{y-6}" font-size="11" fill="{t["t2"]}">Each row has its own scale. One run per build.</text>')
    p.append('</svg>')
    open(f"{out}/numbers-{name}.svg", "w").write("\n".join(p))
print("ok")
