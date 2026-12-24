import json, math, base64, pathlib
G = json.load(open('/home/claude/lanka-weather/site/assets/districts.geojson'))
F = pathlib.Path('/tmp/ogbuild/node_modules/@fontsource')
def font(p): return base64.b64encode((F/p).read_bytes()).decode()
# map box on the card
X0, Y0, W, H = 70, 55, 340, 520
pts = [c for f in G['features'] for poly in (f['geometry']['coordinates'] if f['geometry']['type']=='MultiPolygon' else [f['geometry']['coordinates']]) for ring in poly for c in ring]
lons=[p[0] for p in pts]; lats=[p[1] for p in pts]
k = math.cos(math.radians(7.8))
sx = W/((max(lons)-min(lons))*k); sy = H/(max(lats)-min(lats)); s = min(sx, sy)
ox = X0 + (W - (max(lons)-min(lons))*k*s)/2; oy = Y0 + (H - (max(lats)-min(lats))*s)/2
P = lambda lo, la: (ox + (lo-min(lons))*k*s, oy + (max(lats)-la)*s)
paths=[]
for f in G['features']:
    polys = f['geometry']['coordinates'] if f['geometry']['type']=='MultiPolygon' else [f['geometry']['coordinates']]
    d=''
    for poly in polys:
        for ring in poly:
            d += 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x,y in (P(*c[:2]) for c in ring)) + 'Z '
    paths.append(d)
svg = ''.join(f'<path d="{d}"/>' for d in paths)
html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:N;font-weight:400;src:url(data:font/woff2;base64,{font('noto-sans/files/noto-sans-latin-400-normal.woff2')})}}
@font-face{{font-family:N;font-weight:700;src:url(data:font/woff2;base64,{font('noto-sans/files/noto-sans-latin-700-normal.woff2')})}}
@font-face{{font-family:N;font-weight:800;src:url(data:font/woff2;base64,{font('noto-sans/files/noto-sans-latin-800-normal.woff2')})}}
@font-face{{font-family:S;font-weight:400;src:url(data:font/woff2;base64,{font('noto-sans-sinhala/files/noto-sans-sinhala-sinhala-400-normal.woff2')})}}
@font-face{{font-family:S;font-weight:700;src:url(data:font/woff2;base64,{font('noto-sans-sinhala/files/noto-sans-sinhala-sinhala-700-normal.woff2')})}}
@font-face{{font-family:T;font-weight:400;src:url(data:font/woff2;base64,{font('noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff2')})}}
@font-face{{font-family:T;font-weight:700;src:url(data:font/woff2;base64,{font('noto-sans-tamil/files/noto-sans-tamil-tamil-700-normal.woff2')})}}
html,body{{margin:0}}
.c{{width:1200px;height:630px;position:relative;overflow:hidden;font-family:N,sans-serif;color:#fff;
 background:radial-gradient(900px 600px at 20% 30%,#1f6fd1 0%,#134a9e 45%,#0b2f6b 100%)}}
svg.map{{position:absolute;left:0;top:0}}
svg.map path{{fill:rgba(255,255,255,.16);stroke:rgba(255,255,255,.85);stroke-width:1.3;stroke-linejoin:round}}
.drops span{{position:absolute;width:3px;border-radius:2px;background:linear-gradient(rgba(255,255,255,0),rgba(170,215,255,.55));transform:rotate(12deg)}}
.t{{position:absolute;left:470px;top:92px;right:50px}}
h1{{margin:0;font-weight:800;font-size:76px;line-height:1.02;letter-spacing:-1px}}
.si{{font-family:S;font-weight:700;font-size:36px;margin-top:18px;color:#dbe9ff}}
.ta{{font-family:T;font-weight:700;font-size:31px;margin-top:6px;color:#dbe9ff}}
.tag{{margin-top:26px;font-size:27px;color:#e8f1ff}}
.f{{margin-top:8px;font-size:23px;color:#b9d2f5}}
.url{{position:absolute;left:470px;bottom:52px;font-weight:700;font-size:34px;color:#ffd166}}
.pill{{position:absolute;right:50px;bottom:56px;font-size:20px;color:#0b2f6b;background:#ffd166;border-radius:999px;padding:6px 16px;font-weight:700}}
</style></head><body><div class="c">
<div class="drops">{''.join(f'<span style="left:{x}px;top:{y}px;height:{h}px"></span>' for x,y,h in (((i*137)%1180+10,(i*71)%560-20,26+(i*13)%30) for i in range(46)) if not (x>440 and 60<y<600))}</div>
<svg class="map" width="1200" height="630" viewBox="0 0 1200 630">{svg}</svg>
<div class="t"><h1>Sri Lanka<br>Weather Lab</h1>
<div class="si">ශ්‍රී ලංකා කාලගුණ විද්‍යාගාරය</div>
<div class="ta">இலங்கை வானிலை ஆய்வகம்</div>
<div class="tag">Free, honest forecasts for all 25 districts</div>
<div class="f">Rain · Live sky · Rivers · Sea · Cricket</div></div>
<div class="url">lankaweatherlab.org</div>
</div></body></html>'''
open('/tmp/ogbuild/og.html','w',encoding='utf8').write(html)
