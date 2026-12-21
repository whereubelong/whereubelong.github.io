#!/usr/bin/env python3
"""Generate the Open Graph preview image for each country.

Why this exists: the app had og:title and og:description but no og:image, and Meta
will not render a preview card without one, so every link shared anywhere previewed
as a bare grey text row.

Why it is a STATIC image per country rather than per result: the entire answer lives
in the URL fragment, and RFC 3986 sec 3.5 says the fragment is separated from the URI
before dereference and never reaches the server. GitHub Pages has no request-time
runtime. So a crawler asking for this page cannot be told which result to draw. One
honest generic image per country is the answer; per-city static stubs would be the
upgrade, and that is thousands of files.

Run: python3 src/build_og.py     (needs the scratchpad venv for woff2 decoding)
Output: og-us.png, og-canada.png at 1200x630, the ratio Meta and Vercel both document.
"""
import base64, io, json, math, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, *p)

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
# Blue, white and sun (Roham picked it 2026-11-19): white ground, navy type, blue
# action, a navy-to-gold fit ramp. STOCK is the type colour on the ground here.
INK    = (255, 255, 255)
INK2   = (244, 246, 251)
STOCK  = (13, 26, 48)
ONINK2 = (69, 82, 107)
ONINK3 = (93, 105, 131)
SIGNAL = (11, 92, 255)
FIT    = [(43, 58, 107), (53, 102, 201), (69, 166, 224), (157, 217, 210), (255, 200, 61)]
PAPER, SINK, RULE2, INK3, WARM = INK, INK2, INK2, ONINK3, SIGNAL


def woff2_to_ttf(cache_dir):
    """Pull the two faces out of fonts/faces.css and convert them. They are inlined
    as base64 woff2 because the app ships as one self-contained file."""
    os.makedirs(cache_dir, exist_ok=True)
    css = open(D('fonts/faces.css')).read()
    out = {}
    # Each family ships TWO subsets: Latin Extended (U+0100-02BA...) and basic Latin
    # (U+0000-00FF). Taking the first block per family grabbed the extended one,
    # which contains no ASCII at all, and every character rendered as a tofu box.
    # Match on the unicode-range instead of on order.
    blocks = re.findall(r"font-family:'([^']+)'.*?base64,([A-Za-z0-9+/=]+)\)[^}]*?unicode-range:([^;]+);", css, re.S)
    for fam, b64, urange in blocks:
        if 'U+0000-00FF' not in urange.replace(' ', '').upper():
            continue                      # not the block with the alphabet in it
        path = os.path.join(cache_dir, fam.replace(' ', '_') + '.ttf')
        if fam in out:
            continue
        try:
            from fontTools.ttLib import TTFont
            f = TTFont(io.BytesIO(base64.b64decode(b64)))
            f.flavor = None
            f.save(path)
            out[fam] = path
        except Exception as e:
            print('  could not convert %s: %s' % (fam, e))
    return out


def load(p, default=None):
    try:
        with open(D(p)) as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def build(cc, page, out_name):
    """page is the built html we read DATA and MAPGEO back out of, so the image can
    never drift from what the app actually ships."""
    html = open(D(page)).read()
    data = json.loads(re.search(r'const DATA=(\[.*?\]);const MAPGEO', html, re.S).group(1))
    mapgeo = json.loads(re.search(r';const MAPGEO=(\{.*?\});</script>', html, re.S).group(1))
    cfg = json.loads(re.search(r'const CFG=(\{.*?\});const DATA=', html, re.S).group(1))

    img = Image.new('RGB', (W, H), INK)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 14], fill=SIGNAL)

    fonts = woff2_to_ttf(os.path.join(os.environ.get('OG_CACHE', '/tmp/og-fonts')))
    big = fonts.get('Radio Canada Big') or fonts.get('Radio Canada')
    reg = fonts.get('Radio Canada') or big
    F = lambda path, sz: ImageFont.truetype(path, sz) if path else ImageFont.load_default()

    M = 64
    d.text((M, 76), 'WHERE U BELONG', font=F(reg, 26), fill=SIGNAL)
    d.text((M, 126), 'WHERE DO', font=F(big, 82), fill=STOCK)
    d.text((M, 214), 'YOU BELONG?', font=F(big, 82), fill=STOCK)
    # same words as the landing screen, so the card and the page agree
    d.text((M, 340), 'Tap what matters to you and see', font=F(reg, 32), fill=ONINK2)
    d.text((M, 384), 'the town that fits you.', font=F(reg, 32), fill=ONINK2)
    d.text((M, 480), '{:,} places in {}'.format(len(data), cfg['country']), font=F(reg, 30), fill=STOCK)
    d.text((M, 522), 'Takes about a minute', font=F(reg, 28), fill=ONINK3)

    # the landing map: the whole outline (it runs above y=0 in Canada), every place
    # as a dot, one pin with the question on it. Drawn at 3x and shrunk for clean edges.
    box_x, box_y, box_w, box_h, S = 640, 50, W - 640 - 40, H - 100, 3
    pts = [pt for rings in mapgeo['prov'].values() for rg in rings for pt in rg]
    x0, x1 = min(q[0] for q in pts), max(q[0] for q in pts)
    y0, y1 = min(q[1] for q in pts), max(q[1] for q in pts)
    k = min(box_w / (x1 - x0), box_h / (y1 - y0)) * S
    ox = (box_w * S - (x1 - x0) * k) / 2 - x0 * k
    oy = (box_h * S - (y1 - y0) * k) / 2 - y0 * k
    layer = Image.new('RGB', (box_w * S, box_h * S), INK)
    ld = ImageDraw.Draw(layer)
    for rings in mapgeo['prov'].values():
        for rg in rings:
            pg = [(px * k + ox, py * k + oy) for px, py in rg]
            if len(pg) > 2:
                ld.polygon(pg, fill=(226, 233, 244))
                ld.line(pg + pg[:1], fill=(198, 208, 224), width=S)
    live = [p for p in data if p.get('x') is not None and p.get('y') is not None]
    r = 2.4 * S if len(live) < 1500 else 1.5 * S
    for p in live:
        cx, cy = p['x'] * k + ox, p['y'] * k + oy
        ld.ellipse([cx - r, cy - r, cx + r, cy + r], fill=FIT[1])
    med = lambda a: sorted(a)[len(a) // 2]
    cx, cy, R = med([p['x'] for p in live]) * k + ox, med([p['y'] for p in live]) * k + oy, 34 * S
    ld.polygon([(cx, cy), (cx - R * .62, cy - R * 1.25), (cx + R * .62, cy - R * 1.25)], fill=SIGNAL)
    ld.ellipse([cx - R, cy - R * 2.6, cx + R, cy - R * .6], fill=SIGNAL)
    ld.text((cx, cy - R * 1.6), '?', font=F(big, int(R * 1.4)), fill=(255, 255, 255), anchor='mm')
    img.paste(layer.resize((box_w, box_h), Image.LANCZOS), (box_x, box_y))

    path = D(out_name)
    img.save(path, 'PNG', optimize=True)
    print('  %-16s %dx%d  %.0f KB' % (out_name, W, H, os.path.getsize(path) / 1024))
    return path


if __name__ == '__main__':
    print('open graph images:')
    build('US', 'index.html', 'og-us.png')
    build('CA', 'canada/index.html', 'og-canada.png')
