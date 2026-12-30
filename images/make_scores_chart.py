import sys, math
out = sys.argv[1]
axes = [("Works end to end", 8, 6.5), ("Code structure", 8, 7.5), ("Data safety", 7.5, 8),
        ("Validation &amp; security", 9, 6), ("Tests", 9, 6), ("UI and UX", 7, 8.5), ("Process", 8, 8)]
themes = {"light": dict(s1="#257de0", s2="#f47230", t1="#191919", t2="#666666", grid="#d0d7de", surf="#ffffff"),
          "dark":  dict(s1="#338ced", s2="#e76624", t1="#efefef", t2="#9c9c9c", grid="#30363d", surf="#0d1117")}
W, H, CX, CY, R = 640, 540, 320, 285, 165
n = len(axes)
def pt(i, v):
    a = -math.pi/2 + 2*math.pi*i/n
    return CX + R*v/10*math.cos(a), CY + R*v/10*math.sin(a)
f = 'font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif"'
for name, t in themes.items():
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" {f} role="img" aria-label="Judge scores out of 10, ruflo vs plain Claude Code: ' + "; ".join(f"{a} {x} vs {y}" for a,x,y in axes) + '">']
    p.append(f'<rect x="200" y="14" width="12" height="12" rx="3" fill="{t["s1"]}"/><text x="218" y="24" font-size="13" fill="{t["t1"]}">ruflo (8.1)</text>')
    p.append(f'<rect x="318" y="14" width="12" height="12" rx="3" fill="{t["s2"]}"/><text x="336" y="24" font-size="13" fill="{t["t1"]}">plain Claude Code (7.0)</text>')
    for ring in (2, 4, 6, 8, 10):
        pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in (pt(i, ring) for i in range(n)))
        p.append(f'<polygon points="{pts}" fill="none" stroke="{t["grid"]}" stroke-width="1"/>')
    for i in range(n):
        x, y = pt(i, 10)
        p.append(f'<line x1="{CX}" y1="{CY}" x2="{x:.1f}" y2="{y:.1f}" stroke="{t["grid"]}" stroke-width="1"/>')
    for ring in (5, 10):
        p.append(f'<text x="{CX+4}" y="{CY - R*ring/10 + 12:.1f}" font-size="10" fill="{t["t2"]}">{ring}</text>')
    for k, c in ((1, t["s1"]), (2, t["s2"])):
        pts = [pt(i, a[k]) for i, a in enumerate(axes)]
        s = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        p.append(f'<polygon points="{s}" fill="{c}" fill-opacity="0.14" stroke="{c}" stroke-width="2" stroke-linejoin="round"/>')
        for x, y in pts:
            p.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4" fill="{c}" stroke="{t["surf"]}" stroke-width="2"/>')
    for i, (lab, a, b) in enumerate(axes):
        x, y = pt(i, 11.6)
        anchor = "middle" if abs(x-CX) < 20 else ("start" if x > CX else "end")
        dy = -14 if y < CY - R*0.9 else 0
        p.append(f'<text x="{x:.1f}" y="{y+dy:.1f}" font-size="13" font-weight="600" text-anchor="{anchor}" fill="{t["t1"]}">{lab}</text>')
        p.append(f'<text x="{x:.1f}" y="{y+dy+16:.1f}" font-size="12" text-anchor="{anchor}" fill="{t["t2"]}">{a:g} vs {b:g}</text>')
    p.append(f'<text x="{CX}" y="{H-10}" font-size="11" text-anchor="middle" fill="{t["t2"]}">AI judge scores out of 10 (ruflo vs plain). Further out is better.</text>')
    p.append('</svg>')
    open(f"{out}/scores-{name}.svg", "w").write("\n".join(p))
print("ok")
