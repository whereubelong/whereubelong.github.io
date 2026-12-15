#!/usr/bin/env python3
"""Assemble the single-file app: data + map + fonts + css + js -> livable.html
Agent data files are optional; whatever has landed gets merged, the rest stays null."""
import json, math, os, re, glob, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from countries import CA as CFG, other as other_country

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # repo root, this file lives in src/
D = lambda *p: os.path.join(ROOT, *p)

def load(p, default=None):
    try:
        with open(D(p)) as f: return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default

# ---- base: climate carries name/prov/lat/lon/elev/climate/stations_used/smoke
places = load('data/climate.json')

# Drop treaty settlement lands (CSDTYPE "TWL") the way reserves were dropped:
# Tsawwassen Lands is First Nation treaty land, not a normal move-to place, and
# its +176.5% growth on a missing home value was gaming the ranking.
_cd = load('data/csd_coords.json') or {}
_drop = {(r.get('name'), r.get('prov')) for r in (load('data/census.json') or [])
         if (_cd.get(r.get('code')) or {}).get('type') == 'TWL'}
places = [p for p in places if (p.get('name'), p.get('prov')) not in _drop]

# Border-split cities appear as two "(Part)" subdivisions at the same spot, so one
# dot is unreachable and "(Part)" reads as a glitch. Keep the larger part, drop the
# rest now, and rename to the plain city name AFTER the data joins (below), since
# those still key on the original "(Part)" name. Lloydminster (SK+AB), Flin Flon.
_partpop = {}
for r in (load('data/census.json') or []):
    if '(Part)' in (r.get('name') or ''):
        base = r['name'].replace(' (Part)', '').strip()
        _partpop.setdefault(base, []).append((r.get('pop') or 0, r['name'], r['prov']))
RENAME_PART = {}          # (name,prov) -> clean base name, applied after merges
_kill = set()
for base, lst in _partpop.items():
    lst.sort(reverse=True)
    RENAME_PART[(lst[0][1], lst[0][2])] = base
    for _, nm, pr in lst[1:]: _kill.add((nm, pr))
places = [p for p in places if (p.get('name'), p.get('prov')) not in _kill]

# ---- same Lambert projection the map sheet was built in
P1, P2, LAT0, LON0 = map(math.radians, (49.0, 77.0, 63.390675, -91.866666666))
def lcc(lon, lat):
    phi, lam = math.radians(lat), math.radians(lon)
    t = lambda p: math.tan(math.pi/4 + p/2)
    n = math.log(math.cos(P1)/math.cos(P2)) / math.log(t(P2)/t(P1))
    F = math.cos(P1)*(t(P1)**n)/n
    rho, rho0 = F/(t(phi)**n), F/(t(LAT0)**n)
    th = n*(lam - LON0)
    return rho*math.sin(th), rho0 - rho*math.cos(th)

# Fit the sheet to the inhabited band, not the full national extent. Canada reaches
# 83N but nobody in this survey lives past 64N, so a full-extent map spends most of
# the plate on empty arctic. Pad generously; the provinces bleed off the sheet edge
# the way they do on a real map series.
proj = [lcc(p['lon'], p['lat']) for p in places]
px_, py_ = [q[0] for q in proj], [q[1] for q in proj]
padx = (max(px_) - min(px_)) * 0.045
pady = (max(py_) - min(py_)) * 0.10
vx0, vx1 = min(px_) - padx, max(px_) + padx
vy0, vy1 = min(py_) - pady * 0.7, max(py_) + pady
sc = 1000 / (vx1 - vx0)
view_h = round((vy1 - vy0) * sc, 1)
for p, (qx, qy) in zip(places, proj):
    p['x'] = round((qx - vx0) * sc, 1)
    p['y'] = round((vy1 - qy) * sc, 1)

rings = load('data/canada_rings.json')
mapgeo = {
    'height': view_h,
    'prov': {n: [[[round((x - vx0) * sc, 1), round((vy1 - y) * sc, 1)] for x, y in r] for r in rs]
             for n, rs in rings['prov'].items()},
}

key = lambda n, pr: (n.strip().lower(), pr.strip().upper())
by = {key(p['name'], p['prov']): p for p in places}

def merge(fname, field, pick):
    """Merge an agent's file into places under `field`. Returns hit count."""
    rows = load(fname)
    if not rows: return 0
    if isinstance(rows, dict): rows = list(rows.values())
    hit = 0
    for r in rows:
        if not isinstance(r, dict) or 'name' not in r: continue
        k = key(r['name'], r.get('prov', ''))
        if k not in by: continue
        v = pick(r)
        if v: by[k][field] = v; hit += 1
    return hit

stats = {}

# population, income, housing: 2021 Census profile, census subdivision level
for r in (load('data/census.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k not in by: continue
    for f in ('pop','density','settlement_type','area_km2'):
        if r.get(f) is not None: by[k][f] = r[f]
    # prefer the July 2025 population estimate for size + display; keep the 2021
    # census count for reference. Density/income/dwellings stay on the census.
    if r.get('pop_2025') is not None:
        by[k]['pop_2021'] = r.get('pop')
        by[k]['pop'] = r['pop_2025']
        by[k]['pop_year'] = 2025
        pp = r['pop_2025']
        by[k]['settlement_type'] = ('big city' if pp >= 500000 else 'mid city' if pp >= 100000 else
            'small city' if pp >= 25000 else 'town' if pp >= 5000 else 'village')
    by[k]['csd'] = r.get('csd')
    cost = {
        'home_price': r.get('dwell_avg'),
        'home_price_median': r.get('dwell_median'),
        'rent_2br': r.get('rent_median'),
        'median_hh_income': r.get('median_hh_income'),
        'source': '2021 Census, census subdivision',
    }
    if any(v is not None for k2, v in cost.items() if k2 != 'source'):
        by[k]['cost'] = cost
    # what living there is actually like, all from the same census profile
    life = {f: r.get(f) for f in (
        'pop_change','median_age','unemployment','tenant_burden','owner_burden',
        'major_repairs_pct','immigrants_pct','visible_minority_pct','french_pct','bilingual_pct',
        'commute_car_pct','commute_transit_pct','commute_walk_pct','commute_bike_pct',
        'commute_short_pct','commute_long_pct')}
    if any(v is not None for v in life.values()):
        # one derived field: everything that is not a car
        cw = [life.get('commute_transit_pct'), life.get('commute_walk_pct'), life.get('commute_bike_pct')]
        life['carfree_pct'] = round(sum(x for x in cw if x is not None), 1) if any(x is not None for x in cw) else None
        by[k]['life'] = life
import re as _re
for _p in places:
    if _p.get('csd'):
        _p['csd'] = _re.sub(r'\s*\(([A-Z]{1,3}|RGM|RDA|HAM)\)', '', _p['csd'])  # drop "Town (T)" codes
# StatCan's verbose subdivision descriptor leaked into a place name:
# "Antigonish (Subd. A, Subdivision of county municipality)". The "Subd. A" is real
# and disambiguates it from Antigonish (Town), so keep that and drop the rest. This
# only surfaced because a share card renders the name at 132px.
for _p in places:
    _p['name'] = _re.sub(r'\(Subd\. ([A-Z]),[^)]*\)', r'(Subd. \1)', _p['name'])

# now that census/politics/prox/lived are attached under the original names, give
# the kept border-split part its clean city name for display
for _p in places:
    _nk = RENAME_PART.get((_p.get('name'), _p.get('prov')))
    if _nk: _p['name'] = _nk
stats['census'] = sum(1 for p in places if p.get('pop') is not None)
stats['life'] = sum(1 for p in places if p.get('life'))

# age structure, sex ratio, marital status and religion: same 2021 Census Profile,
# joined on the CSD code rather than the name so accented Quebec names cannot drift.
_bycode = {}
for r in (load('data/census.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k in by and r.get('code'): _bycode[str(r['code'])] = by[k]
_demo_fields = ('children_pct','working_age_pct','seniors_pct','males_per_100_females',
                'never_married_pct','not_in_couple_pct','no_religion_pct','christian_pct',
                'muslim_pct','jewish_pct','sikh_pct','hindu_pct','buddhist_pct')
for r in (load('data/demographics.json') or []):
    p = _bycode.get(str(r.get('code')))
    if not p: continue
    d = {f: r.get(f) for f in _demo_fields if r.get(f) is not None}
    if d: p['demo'] = d
stats['demo'] = sum(1 for p in places if p.get('demo'))

# pro sports and rapid transit. Only the places that have either are in the file;
# absent means none, which is the honest default for the other 630-odd.
for r in (load('data/civic.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k not in by: continue
    c = {f: r.get(f) for f in ('has_pro_team','pro_league_count','teams',
                               'rapid_transit','transit_type','transit_name')
         if r.get(f) is not None}
    if c: by[k]['civic'] = c
stats['civic'] = sum(1 for p in places if p.get('civic'))

# distance to ocean / large lake, computed off Natural Earth polygon boundaries
for r in (load('data/water.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k not in by or r.get('km_to_water') is None: continue
    by[k]['water'] = {f: r.get(f) for f in
        ('km_to_water','km_to_ocean','km_to_lake','nearest_water_name','nearest_water_type','on_water')}
stats['water'] = sum(1 for p in places if p.get('water'))

# OpenStreetMap amenity counts within a 15km drive of the place. The overlapping
# radius column is the right one here: "is there a synagogue within driving
# distance" is a question about what you can reach, not about who owns it.
for r in (load('data/osm.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k not in by: continue
    a = {f: r.get(f) for f in ('soccer_pitches','churches','mosques','synagogues',
         'gurdwaras','temples_hindu','temples_buddhist','worship_total','ice_rinks',
         'dog_parks','vets','arts_venues','arts_venues_exclusive','local_food',
         'learning','health_facilities','volunteer_orgs')
         if r.get(f) is not None}
    if a: a['radius_km'] = r.get('radius_km'); by[k]['osm'] = a
stats['osm'] = sum(1 for p in places if p.get('osm'))

# Straight-line km to the nearest operating lift-served downhill area.
for r in (load('data/ski.json') or []):
    k = key(r.get('name',''), r.get('prov',''))
    if k in by:
        by[k]['ski'] = {f: r.get(f) for f in
            ('km_to_ski','nearest_ski','nearest_ski_vert','km_to_big_ski')
            if r.get(f) is not None}
stats['ski'] = sum(1 for p in places if p.get('ski'))

# Language spoken most often at home, 2021 Census, and gigabit availability.
for fname, field, keys in (
    ('data/language_ca.json', 'lang', None),
    ('data/broadband_ca.json', 'net', ('gigabit_pct', 'fast_pct', 'basic_pct')),
    ('data/quake_ca.json', 'quake', ('quake',)),
):
    for r in (load(fname) or []):
        k = key(r.get('name', ''), r.get('prov', ''))
        if k not in by:
            continue
        by[k][field] = r['lang'] if keys is None else {
            f: r[f] for f in keys if r.get(f) is not None}
    stats[field] = sum(1 for p in places if p.get(field))

stats['politics'] = merge('data/politics.json', 'politics', lambda r: {
    'lean': r.get('lean'), 'lean_label': r.get('lean_label'),
    'riding': r.get('riding'), 'winner': r.get('riding_2021_winner'),
} if r.get('lean') is not None else None)

stats['prox'] = merge('data/proximity.json', 'prox', lambda r: {
    'nearest_big_city': r.get('nearest_big_city'),
    'km_to_big_city': r.get('km_to_big_city'),
    'drive_min_to_big_city': r.get('drive_min_to_big_city'),
    'routed': r.get('routed'), 'note': r.get('note'),
} if r.get('nearest_big_city') else None)

stats['vibe'] = merge('data/vibe.json', 'vibe', lambda r: {
    'blurb': r.get('blurb'), 'tags': r.get('vibe_tags'), 'outdoors': r.get('outdoors'),
    'walkable': r.get('walkable_downtown'), 'nature': r.get('nature_access'),
    'arts': r.get('arts_culture'),
} if r.get('vibe_tags') or r.get('outdoors') else None)

# lived experience: what residents actually say, from forums / local news / blogs
lived = 0
# Match on name AND province. Windsor exists in Ontario and Quebec, Stratford in
# Ontario and PEI: on name alone the Ontario research attached to the Quebec and
# PEI towns, because those sort first.
byname = {}
for p in places: byname[(p['name'].strip().lower(), p['prov'])] = p
# the research was done under the names the 129-place list used; the expansion
# renamed places to their census names (Dawson City -> Dawson)
for p in load('data/allplaces.json') or []:
    if p.get('alias'):
        t = byname.get((p['name'].strip().lower(), p['prov']))
        if t: byname.setdefault((p['alias'].strip().lower(), p['prov']), t)
for r in (load('data/lived.json') or []):
    p = byname.get(((r.get('name') or '').strip().lower(), r.get('prov')))
    if not p: continue
    p['lived'] = {
        'loved': r.get('loved'), 'hated': r.get('hated'),
        'honest_downside': r.get('honest_downside'),
        'quotes': [q for q in (r.get('quotes') or []) if q.get('quote') and q.get('source_url')],
        'sentiment': {k2: v for k2, v in (r.get('topic_sentiment') or {}).items() if v is not None},
        'confidence': r.get('confidence'),
        'evidence_count': r.get('evidence_count'), 'source_count': r.get('source_count'),
    }
    lived += 1
stats['lived'] = lived

# ---- trim payload: drop the raw monthly cache for elements the app only uses annually
for p in places:
    for el in ('days_rain','days_lt_m20','days_gt30','humidex30','sun','precip','snow'):
        c = p['climate'].get(el)
        if isinstance(c, dict) and el not in ('tmean',):
            p['climate'][el] = {'13': c.get('13')} if c.get('13') is not None else None
    for el in ('tmax','tmin'):
        c = p['climate'].get(el)
        if isinstance(c, dict): p['climate'][el] = {'13': c.get('13'), '1': c.get('1'), '7': c.get('7')}
    if p.get('smoke'): p['smoke'].pop('by_year', None)
    p['stations_used'] = {k2: v for k2, v in p['stations_used'].items() if k2 == 'tmean'}

# ---- assemble
html = open(D('app/index.html')).read()

# country-specific prose and tokens. Anything naming a country, an agency, a
# statistical geography or a projection comes from src/countries.py, never from app/.
html = html.replace('<!--__HEADNOTE__-->', open(D('app/head.%s.html' % CFG['cc'].lower())).read())
html = html.replace('<!--__FOOT__-->', open(D('app/foot.%s.html' % CFG['cc'].lower())).read())
html = html.replace('__SOURCES__', CFG['meta_sources'])
html = html.replace('__FINDHINT__', CFG['find_hint'])
# A per-RESULT preview image is impossible here: the whole answer lives in the
# URL hash, and a hash fragment is never sent to the server, so static hosting
# can never see which result to render. Title and description still improve the
# link card in iMessage, Slack and Twitter, and the share CARD covers the rest.
html = html.replace('__OGTITLE__', CFG['og_title'])
html = html.replace('__OGDESC__', CFG['og_desc'])
html = html.replace('__OGURL__', CFG['og_url'])
html = html.replace('__OGIMG__', CFG['og_image'])
html = html.replace('__COUNTRY__', CFG['country'])
_o = other_country(CFG['cc'])
html = html.replace('<!--__SWITCH__-->',
    '  <a class="cswitch" href="%s"><span class="only-wide">Looking at <b>%s</b>. </span>'
    'Switch to <b>%s</b> &rsaquo;</a>'
    % (_o['href'], CFG['country'], _o['label']))

# self-healing counts: these drifted stale ("71 of 712") as the place list changed.
# compute them from the actual data so they can never go wrong again.
N = len(places)
smallest = min(places, key=lambda p: p.get('pop') or 9e9)
html = re.sub(r'all <b>\d+ places in Canada</b>', f'all <b>{N} places in Canada</b>', html)
html = re.sub(r'<b>\d+</b> cities and towns', f'<b>{N}</b> cities and towns', html)
html = re.sub(r'Residents have been researched for \d+ of \d+ places',
              f'Residents have been researched for {lived} of {N} places', html)
html = re.sub(r'Toronto down to <b>[^<]+</b>, pop\. [\d,]+',
              f"Toronto down to <b>{smallest['name']}</b>, pop. {int(smallest.get('pop') or 0):,}", html)

# ---- saturation for the OSM count questions, measured per country rather than
# shared. The distributions genuinely differ - the 90th percentile for libraries
# and campuses is 33 in Canada and 75 in the US - and one constant would push a
# whole country down the curve and flatten its grading. p90 is the point where a
# place is well served; above it the question stops discriminating anyway.
def _p90(field):
    xs = sorted(v for v in ((r.get('osm') or {}).get(field)
                            for r in places if isinstance(r, dict))
                if v is not None)
    if not xs:
        return None
    return max(1, int(round(xs[int((len(xs) - 1) * 0.90)])))

CFG['osmsat'] = {f: _p90(f) for f in
                 ('dog_parks', 'vets', 'arts_venues_exclusive', 'local_food',
                  'learning', 'health_facilities', 'volunteer_orgs')}
print("  osm saturation", CFG['osmsat'])

from politics_scale import calibrate as _cal
_pl = load('data/politics.json') or {}
_pl = list(_pl.values()) if isinstance(_pl, dict) else _pl
CFG['politics'] = _cal([r.get('lean') for r in _pl if isinstance(r, dict)]) or \
    dict(left=-20.0, centre=0.0, right=45.0, tol=22.0)
print("  politics scale", CFG['politics'])

# Centre = where the median PERSON votes, not the median riding/county. Rural units
# outnumber city ones, so the unit median sat well right (Canada +16.7, US +42: solid-red
# Tennessee suburbs for "Centre"). Roham's accuracy pass, Monday 14 December 2026.
_pw = sorted((p['politics']['lean'], p.get('pop') or 0) for p in places
             if isinstance(p.get('politics'), dict) and p['politics'].get('lean') is not None and p.get('pop'))
if _pw:
    _half, _acc = sum(w for _, w in _pw) / 2, 0
    for _l, _w in _pw:
        _acc += _w
        if _acc >= _half:
            CFG['politics']['centre'] = round(_l, 1); break
print("  politics centre (pop-weighted)", CFG['politics']['centre'])

# Guard: app.js reads design tokens as literal strings through getComputedStyle,
# so a CSS rename fails silently at runtime rather than at build. A stale --z5
# lookup once left the share card's rank badges three different colours.
_css = open(D('app/style.css')).read()
_js = open(D('app/app.js')).read()
_defined = {m.group(1) for m in re.finditer(r'^\s*(--[a-z0-9-]+)\s*:', _css, re.M)}
_read = {m.group(1) for m in re.finditer(r"css\('(--[a-z0-9-]+)'\)", _js)}
_missing = sorted(t for t in _read if t not in _defined)
if _missing:
    raise SystemExit('build_app: app.js reads tokens the stylesheet does not define: '
                     + ', '.join(_missing))

fonts = open(D('fonts/faces.css')).read()
css  = open(D('app/style.css')).read()
js   = open(D('app/app.js')).read()

def put(marker, payload):
    global html
    i = html.index(marker)
    html = html[:i] + payload + html[i+len(marker):]

put('/*__CFG__*/', json.dumps({k: v for k, v in CFG.items()
    if k in ('cc','country','adjective','unit','riding_label','sources',
             'prov_line','detail_note','climate_period','pop_year','census_year','vote_year','growth','politics')},
    separators=(',', ':'), ensure_ascii=False))
put('/*__DATA__*/', json.dumps(places, separators=(',', ':'), ensure_ascii=False))
put('/*__MAP__*/',  json.dumps(mapgeo, separators=(',', ':')))
put('/*__FONTS__*/', fonts)
put('/*__CSS__*/', css)
put('/*__JS__*/', js)

# index.html so GitHub Pages serves it at the repo root; the file is fully self-contained
# (fonts, data and map all inlined) so it also works opened straight off disk.
out = D(CFG['out'])
open(out, 'w').write(html)
kb = os.path.getsize(out) / 1024
print(f"built {out}  {kb:.0f}KB")
print(f"  places        {len(places)}")
for k, v in stats.items():
    bar = '#' * round(v / len(places) * 24)
    print(f"  {k:9s} {v:3d}/129  {bar}")
missing = [k for k, v in stats.items() if v == 0]
if missing: print(f"  NOT YET LANDED: {', '.join(missing)}")

# staging copy, generated here rather than by a separate script. The old
# make_staging.py anchored on an exact tag, stopped matching when the root div
# gained attributes, and served a stale build for several commits while the build
# reported success.
_banner = ('<div style="background:#B33A1E;color:#fff;font:600 12px/1.35 system-ui,sans-serif;'
           'padding:7px 14px;text-align:center;letter-spacing:.02em">'
           'STAGING &middot; work in progress, may be rough &middot; '
           '<a href="../../canada/" style="color:#fff">the stable version is here &rarr;</a></div>')
_m = re.search(r'<div class="sheet"[^>]*>', html)
if not _m:
    raise SystemExit("build_app: could not find the root div to anchor the staging banner")
_stg = html[:_m.start()] + _banner + html[_m.start():]
_stg = re.sub(r'<title>([^<]*)</title>', lambda t: '<title>[STAGING] ' + t.group(1) + '</title>',
              _stg, count=1)
_stg = _stg.replace('<a class="cswitch" href="../"', '<a class="cswitch" href="../"')
os.makedirs(D(os.path.dirname(CFG['staging'])), exist_ok=True)
open(D(CFG['staging']), 'w').write(_stg)
print("staging %s  %.0fKB" % (CFG['staging'], os.path.getsize(D(CFG['staging'])) / 1024))
