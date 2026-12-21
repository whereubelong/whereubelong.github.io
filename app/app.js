/* WHERE TO LIVE / CANADA. DATA and MAPGEO injected by src/build_app.py */

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const M = ['J','F','M','A','M','J','J','A','S','O','N','D'];
const cv = (p, el, m = '13') => (p.climate && p.climate[el]) ? p.climate[el][m] : null;
/* 0 = mild summers, 1 = the muggiest in the country. Canada: humidex-over-30
   days (p90 is 47). US: July mean daily high, 26 to 36. */
const heatOf = (p) => { if (CFG.cc === 'CA') { const h = cv(p, 'humidex30');
    return h == null ? null : clamp(h / 50, 0, 1); }
  const t = cv(p, 'tmax', '7'); return t == null ? null : clamp((t - 26) / 10, 0, 1); };
const railOf = (p) => { const c = p.civic; if (!c || !c.rapid_transit) return 0;
  return { subway: 1, 'light rail': 0.9, 'commuter rail': 0.5 }[c.transit_type] || 0.5; };
const NA = '..';   // StatCan's published symbol for "not available", not an invented dash
const near = (x, t, tol) => x == null ? null : clamp(1 - Math.abs(x - t) / tol, 0, 1);
/* how far the year swings, July mean minus January mean. Doug's "seasonality
   1-5": Ottawa lands at 31 degrees of swing, Victoria at 10. */
const swingOf = (p) => { const a = cv(p, 'tmean', '7'), b = cv(p, 'tmean', '1');
  return (a == null || b == null) ? null : a - b; };
const LIVED_N = DATA.filter((p) => p.lived).length;   // researched places, live count
/* Doug, Thursday 10 December 2026: "Is the Temperature you used for the USA in
   Fahrenheit or Celsius?" It was Celsius in both countries. The data and the
   scoring stay Celsius; only what a US reader sees is Fahrenheit. */
const US_F = CFG.cc === 'US';
const tF = (c) => US_F ? Math.round(c * 9 / 5 + 32) : c;    // a temperature
const dF = (d) => US_F ? d * 9 / 5 : d;                     // a gap between two
const DEG = US_F ? '°F' : '°C';
/* where a place sits among all of them, 0 to 1. Pay and prices are in different
   currencies on each side of the border, so a percentile is the only honest
   common scale. */
const pctRank = (vals) => {
  const s = vals.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  return (x) => { if (x == null || !s.length) return null;
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < x) lo = m + 1; else hi = m; }
    return lo / Math.max(1, s.length - 1); }; };
const ratioOf = (p) => (p.cost && p.cost.home_price && p.cost.median_hh_income)
  ? p.cost.home_price / p.cost.median_hh_income : null;
const RATIO_P = pctRank(DATA.map(ratioOf));
const PAY_P = pctRank(DATA.map((p) => p.cost ? p.cost.median_hh_income : null));

/* "Longueuil is 30%" leaves out what the 30% are. */
const LANGCA_NOUN = { punjabi: 'Punjabi', mandarin: 'Mandarin', cantonese: 'Cantonese',
  tagalog: 'Tagalog', spanish: 'Spanish', arabic: 'Arabic', persian: 'Persian',
  urdu: 'Urdu', korean: 'Korean', tamil: 'Tamil', russian: 'Russian', german: 'German' };
const LANG_NOUN = { spanish: 'Spanish', chinese: 'Chinese', tagalog: 'Tagalog',
  vietnamese: 'Vietnamese', korean: 'Korean', arabic: 'Arabic', french: 'French',
  slavic: 'Slavic-language', indoeuro: 'Indo-European-language',
  asian_pi: 'Asian or Pacific language' };
const FAITH_NOUN = { christian: 'Christian', muslim: 'Muslim', jewish: 'Jewish',
  sikh: 'Sikh', hindu: 'Hindu', buddhist: 'Buddhist' };

/* ---------- the dimensions ----------
   Each is one column of the plate, in a fixed order that never changes.
   `show` renders the value; a place with no data still gets its cell. */
const Q_ALL = [
  {
    id: 'winter', g: 'Climate', label: 'Winter', col: 'Jan', hint: 'The January you want to wake up in.',
    kind: 'range', min: -26, max: 6, step: 1, nudge: 2, def: -5, w: 2,
    fmt: (v) => US_F ? `${tF(v)}°F` : `${v > 0 ? '+' : ''}${v}°`, ends: ['Deep freeze', 'No winter'],
    score: (p, v) => near(cv(p, 'tmean', '1'), v, 16),
    show: (p) => { const x = cv(p, 'tmean', '1'); return x == null ? null : [US_F ? String(tF(x)) : x.toFixed(1), '°']; },
  },
  {
    /* Doug's own scale, "How uncomfortable is it for you when the day becomes
       much hotter and more humid?". Canada answers it with the real thing:
       Environment Canada's days a year with humidex over 30, which is heat AND
       humidity together (Toronto 50, Halifax 14, Vancouver 5). NOAA's US normals
       carry no humidity element, so the US reads July afternoon highs and the
       hint says so. Answer 1 is "I like changes", so it leans warm rather than
       going flat; 2 to 5 penalise heat harder each step. */
    id: 'summer', g: 'Climate', label: 'Heat and humidity', col: 'Heat',
    hint: CFG.cc === 'CA' ? 'Days a year the humidex goes over 30. Environment Canada normals.'
      : 'Average July afternoon high. NOAA normals carry no humidity, so this is heat alone.',
    ask: 'How uncomfortable is it for you when the day gets much hotter and more humid?',
    kind: 'opts', def: 'h3', w: 1,
    opts: [['h1','I love the heat.'],
           ['h2',"Heat doesn\u2019t bother me."],
           ['h3','A few hot, sticky days are fine.'],
           ['h4',"I get uncomfortable when it\u2019s hot and humid."],
           ['h5',"I hate it. I\u2019d stay inside all day."]],
    score: (p, v) => { const s = heatOf(p); if (s == null) return null;
      return { h1: 0.5 + 0.5 * s, h2: 1 - 0.25 * s, h3: 1 - 0.5 * s,
               h4: 1 - 0.8 * s, h5: clamp(1 - 1.3 * s, 0, 1) }[v]; },
    show: (p) => { if (CFG.cc === 'CA') { const h = cv(p, 'humidex30');
        return h == null ? null : [Math.round(h), 'd']; }
      const t = cv(p, 'tmax', '7'); return t == null ? null : [String(tF(t)), '°']; },
    sent: (v) => CFG.cc === 'CA' ? `gets <b>${v[0]} muggy days</b> a year`
      : `has July highs around <b>${v[0]}°</b>`,
  },
  {
    id: 'swing', g: 'Climate', label: 'Seasons', col: 'Swing',
    hint: US_F ? 'The gap between January and July. Ottawa swings 56°F, Victoria 18°F.'
      : 'The gap between January and July. Ottawa swings 31°, Victoria 10°.',
    ask: 'How important is it to have the same temperature all year round?',
    kind: 'opts', def: 'big', w: 1,
    opts: [['big',"I don\u2019t care at all. Bring on four real seasons."],
           ['bigish','A bit of change is okay.'],
           ['mid',"It\u2019s not too important to me."],
           ['mildish','It bothers me when the temperature changes too much.'],
           ['mild','I much prefer the same weather all year.']],
    score: (p, v) => { const s = swingOf(p); if (s == null) return null;
      return near(s, { big: 34, bigish: 28, mid: 22, mildish: 16, mild: 11 }[v], 12); },
    show: (p) => { const s = swingOf(p); return s == null ? null : [dF(s).toFixed(0), '°']; },
  },
  {
    id: 'rain', g: 'Climate', label: 'Rain and snow', col: 'Rain', hint: 'Total precipitation in a year.',
    ask: 'How much do you prefer dry weather over a lot of rain and snow?',
    kind: 'opts', def: 'dry', w: 0,
    opts: [['dry',"Dry, please. I\u2019d rather not own an umbrella or snow boots."],
           ['drier','Not a big fan of rain and snow, but I can handle it.'],
           ['mid',"It\u2019s not a deal-breaker either way."],
           ['wetter','Rain and snow are part of life. Just not too much.'],
           ['wet',"I don\u2019t mind rain and snow. In fact, I like it."]],
    score: (p, v) => { const r = cv(p, 'precip'); if (r == null) return null;
      if (v === 'dry') return clamp(1 - (r - 300) / 900, 0, 1);
      if (v === 'wet') return clamp((r - 400) / 900, 0, 1);
      return near(r, { drier: 550, mid: 800, wetter: 1100 }[v], 450); },
    show: (p) => { const r = cv(p, 'precip'); return r == null ? null : [Math.round(r), 'mm']; },
  },
  {
    id: 'snow', g: 'Climate', label: 'Snow', col: 'Snow', hint: 'How much shovelling.',
    kind: 'opts', def: 'some', w: 1,
    opts: [['none','As little as possible'],['some','Some is fine'],['lots','Bring it on']],
    score: (p, v) => {
      const s = cv(p, 'snow'); if (s == null) return null;
      if (v === 'none') return clamp(1 - s / 250, 0, 1);
      if (v === 'lots') return clamp(s / 400, 0, 1);
      // "Some is fine" is tolerance, not a wish for 170 cm: fine up to 200 cm, fading after
      return s <= 200 ? 1 : clamp(1 - (s - 200) / 250, 0, 1);
    },
    show: (p) => { const x = cv(p, 'snow'); return x == null ? null : [Math.round(x), 'cm']; },
  },
  {
    /* Canada only. NOAA's US normals carry no sunshine element, so every one of
       the 4,197 US places returned "not recorded here" while the tile sat there
       looking pickable. A tile that can never answer is worse than a missing
       one: it spends a pick and hands back a winner chosen on nothing. */
    id: 'sun', cc: ['CA'], g: 'Climate', label: 'Sun', col: 'Sun', hint: 'Hours of it a year.',
    kind: 'opts', def: 'yes', w: 1,
    opts: [['yes','I need sun'],['grey','Grey suits me fine']],
    score: (p, v) => { const s = cv(p, 'sun'); if (s == null) return null;
      return v === 'grey' ? clamp(1 - (s - 1500) / 1000, 0, 1) : clamp((s - 1500) / 1000, 0, 1); },
    show: (p) => { const x = cv(p, 'sun'); return x == null ? null : [Math.round(x), 'h']; },
  },
  {
    /* Which hazard, not FEMA's composite. The composite is expected annual loss
       weighted by social vulnerability and community resilience, so it partly
       measures how much there is to lose - Los Angeles County scores 100 in
       large part because it is Los Angeles. Asking which one answers the
       question a person actually has.

       RFLD is RIVERINE flood and CFLD is coastal, and they are labelled apart
       for a reason: on riverine alone Corpus Christi reads among the safest in
       the country, which is true and would look like a bug. */
    id: 'hazard', cc: ['US'], g: 'Climate', label: 'Disaster risk', col: 'Risk',
    hint: 'FEMA National Risk Index, published per county, so neighbouring towns share a figure.',
    kind: 'opts', def: 'wildfire', w: 0,
    opts: [['wildfire','Away from wildfire'],['hurricane','Away from hurricanes'],
           ['tornado','Away from tornadoes'],['flood','Away from river flooding'],
           ['coastal','Away from coastal flooding'],['quake','Away from earthquakes'],
           ['any','Away from all of it']],
    score: (p, v) => { const h = p.hazard; if (!h || h[v] == null) return null;
      return clamp(1 - h[v] / 100, 0, 1); },
    show: (p) => { const h = p.hazard; if (!h) return null;
      const x = h[state.hazard];
      return x == null ? null : [x.toFixed(0), ''];
    },
    sent: (v) => `scores <b>${v[0]} out of 100</b> for that risk`,
  },
  {
    /* Canada has no all-hazard index. What it does have, keyed straight to the
       census subdivision, is NRCan's seismic risk assessment - so Canada asks
       about earthquakes and the US asks which hazard. Different questions
       because the data is different, rather than one forced onto the other.
       It discriminates properly: Vancouver Island tops it, Newfoundland floors it. */
    id: 'quake', cc: ['CA'], g: 'Climate', label: 'Earthquake risk', col: 'Quake',
    hint: 'NRCan seismic risk index per census subdivision. Higher means more at risk.',
    kind: 'flag', def: 1, w: 0, want: 'Away from earthquake country',
    score: (p) => { const q = p.quake; if (!q || q.quake == null) return null;
      return clamp(1 - q.quake / 30, 0, 1); },
    show: (p) => p.quake && p.quake.quake != null ? [p.quake.quake.toFixed(1), ''] : null,
    sent: (v) => `scores <b>${v[0]}</b> on the seismic index`,
  },
  {
    id: 'smoke', g: 'Climate', label: 'Wildfire smoke', col: 'Smoke',
    hint: 'Modelled smoke from fire only, 12-year average.',
    kind: 'opts', def: 'less', w: 2,
    opts: [['deal','Dealbreaker'],['less','Prefer less']],
    score: (p, v) => { const s = p.smoke ? p.smoke.mean_ugm3 : null;
      if (s == null) return null; return clamp(1 - s / 2.6, 0, 1); },
    hard: (p, v) => v === 'deal' && p.smoke && p.smoke.mean_ugm3 > 1.5,
    hardWhy: 'the smoke',
    show: (p) => p.smoke ? [p.smoke.mean_ugm3.toFixed(2), ''] : null,
    sent: (v) => `gets <b>${v[0]} µg/m³</b>`,
  },
  {
    /* The answers are Doug's, from his own draft before the AI rewrite. His are
       funnier than the rewrite, and "make it funnier" was his ask. */
    id: 'size', g: 'The place', label: 'Size', col: 'People', hint: 'Population, from the latest census.',
    ask: 'How does the size of a city or town affect you?',
    kind: 'opts', def: 'small', w: 2,
    opts: [['village',"I\u2019m a small-towner. In fact, I prefer rural living."],
           ['town','I like smaller places where I know more people.'],
           ['small','If it has everything I need, the size is fine.'],
           ['mid','I prefer cities. I like the action and energy.'],
           ['big','Big cities are the most fun. I love them!']],
    score: (p, v) => { if (p.pop == null) return null;
      const t = { village:3.4, town:4.1, small:4.8, mid:5.4, big:6.2 }[v];
      return near(Math.log10(Math.max(p.pop, 300)), t, 1.5); },
    show: (p) => p.pop == null ? null : [fmtNum(p.pop), ''],
    sent: (v) => `has <b>${v[0]} people</b>`,
  },
  {
    id: 'prox', g: 'The place', label: 'Near a city', col: 'Drive', hint: 'To the nearest metro over 300,000.',
    kind: 'opts', def: 'hour', w: 2,
    opts: [['in','In one'],['hour','Within an hour'],['half','Half a day is fine'],['far','As far as possible']],
    score: (p, v) => { const d = p.prox ? p.prox.drive_min_to_big_city : null; if (d == null) return null;
      if (v === 'in') return near(d, 0, 70);
      if (v === 'hour') return near(d, 45, 110);
      if (v === 'half') return near(d, 180, 260);
      return clamp(d / 420, 0, 1); },
    show: (p) => { const d = p.prox ? p.prox.drive_min_to_big_city : null;
      if (d == null) return null;
      if (d === 0) return ['here', ''];
      if (d < 150) return [Math.round(d), 'm'];       // minutes, while that still reads
      return [(d / 60).toFixed(d < 600 ? 1 : 0), 'h'];
    },
  },
  {
    id: 'water', g: 'The place', label: 'Near a body of water', col: 'Water',
    hint: 'Distance to the ocean or a big lake, measured to the shoreline.',
    kind: 'opts', def: 'any', w: 0,
    opts: [['ocean','On the ocean'],['lake','On a lake'],['any','Either will do']],
    score: (p, v) => { const W = p.water; if (!W) return null;
      const km = v === 'ocean' ? W.km_to_ocean : v === 'lake' ? W.km_to_lake : W.km_to_water;
      if (km == null) return null;
      return clamp(1 - km / 25, 0, 1); },   // on the shore is 1, a 25km drive is 0
    show: (p) => { const W = p.water; if (!W || W.km_to_water == null) return null;
      return [W.km_to_water < 1 ? '0' : Math.round(W.km_to_water), 'km']; },
  },
  {
    /* Doug: "Outdoor activities ( hiking bicycling proximity to skiing etc)".
       Skiing is the one of the three with a clean current source for both
       countries: OpenSkiMap, rebuilt nightly from OSM, filtered to operating
       downhill areas with at least one lift - 526 US and 236 Canadian. The lift
       filter is what drops tubing hills and abandoned rope tows.

       Distance is STRAIGHT LINE and the hint says so. A mountain range between
       you and the hill makes it optimistic, and the routing engine this repo
       uses elsewhere is a public demo server nobody should ask 4,197 times. */
    id: 'ski', g: 'The place', label: 'Skiing', col: 'Ski',
    hint: 'Straight-line km to the nearest operating lift-served hill. OpenSkiMap.',
    kind: 'flag', def: 1, w: 0, want: 'Skiing I can get to',
    score: (p) => { const s_ = p.ski; if (!s_ || s_.km_to_ski == null) return null;
      return clamp(1 - s_.km_to_ski / 200, 0, 1); },
    show: (p) => p.ski && p.ski.km_to_ski != null
      ? [p.ski.km_to_ski < 1 ? '0' : Math.round(p.ski.km_to_ski), 'km'] : null,
    sent: (v) => `is <b>${v[0]}km</b> from a hill`,
  },
  {
    id: 'pitches', g: 'The place', label: 'Soccer pitches', col: 'Pitch',
    hint: 'Pitches within a 15km drive, counted off OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere I can actually get a game',
    score: (p) => { const n = p.osm ? p.osm.soccer_pitches : null;
      if (n == null) return null;
      return clamp(Math.sqrt(n / 50), 0, 1); },   // 50 within a drive is plenty
    show: (p) => p.osm && p.osm.soccer_pitches != null ? [p.osm.soccer_pitches, ''] : null,
    sent: (v) => `has <b>${v[0]} pitches</b>`,
  },
  {
    id: 'sports', g: 'The place', label: 'Pro sports', col: 'Pro',
    hint: 'A top-tier team that actually plays there. NHL, CFL, MLS, MLB, NBA, WNBA, PWHL, CPL.',
    kind: 'flag', def: 1, w: 0, want: 'A pro team to go and watch',
    // absence is verified, not missing, so it scores zero rather than dropping out
    score: (p) => { const c = p.civic;
      if (!c || !c.has_pro_team) return 0;
      return clamp(0.6 + (c.pro_league_count || 1) / 8 * 0.4, 0, 1); },
    show: (p) => (p.civic && p.civic.pro_league_count)
      ? [p.civic.pro_league_count, ''] : ['0', ''],
    sent: (v) => `has <b>${v[0]} pro teams</b>`,
  },
  {
    /* Doug's five answers run from "love my car" to "no car at all", so one
       number cannot answer them. Two real ones: rail serving the place (transit
       authority sources) and the share who get to work by transit, foot or bike
       (census). The car lover gets the places built for driving, the
       no-car answer leans hardest on the census share because that is what
       living without one actually looks like. */
    id: 'transit', g: 'The place', label: 'Getting around', col: 'Rail',
    hint: 'Rail serving the place, plus the share who get to work by transit, foot or bike.',
    ask: 'How important is it to have ways of getting around besides your own vehicle?',
    kind: 'opts', def: 't3', w: 0,
    opts: [['t1','Love my car or truck and go everywhere in it.'],
           ['t2','Now and then I like to get a ride or take the subway or bus.'],
           ['t3','I own a vehicle but like to take transit to work or school.'],
           ['t4','I hate traffic, so I need choices, but I have a car or truck too.'],
           ['t5',"It\u2019s essential. I don\u2019t own a vehicle and don\u2019t want one."]],
    score: (p, v) => { const t = railOf(p), x = p.life ? p.life.carfree_pct : null;
      if (x == null) return v === 't3' ? 0.25 + 0.75 * t : null;
      const c = clamp(x / (CFG.cc === 'CA' ? 20 : 12), 0, 1);  // ~p90 of each country
      return { t1: 1 - c, t2: 0.6 + 0.4 * (0.6 * t + 0.4 * c), t3: 0.25 + 0.75 * t,
               t4: 0.15 + 0.85 * (0.6 * t + 0.4 * c), t5: 0.6 * c + 0.4 * t }[v]; },
    show: (p) => { const c = p.civic;
      if (!c || !c.rapid_transit) return ['no', ''];
      return [{ subway: 'metro', 'light rail': 'LRT', 'commuter rail': 'GO' }[c.transit_type] || 'yes', '']; },
    sent: (v) => v[0] === 'no' ? 'has <b>no rapid transit</b>'
      : `has <b>${{ metro: 'a metro', LRT: 'light rail', GO: 'commuter rail' }[v[0]] || 'rapid transit'}</b>`,
  },
  {
    /* Gigabit, not 50/10. 50/10 is saturated across Canada and separates almost
       nothing. Gigabit is still flat at the top - the median place is at 99.7%
       and 174 of 688 sit at exactly 100 - so this question is not really a
       ranking of the best, it is a filter against the worst, the same shape as
       rapid transit inverted. Provost AB reads 0.0%, and if you work from home
       that is the whole point of asking. The hint says so. */
    id: 'net', cc: ['CA'], g: 'The place', label: 'Fast internet', col: 'Gig',
    hint: 'Homes that can get gigabit. Most of Canada can, so this mostly rules out the places that cannot. CRTC 2025.',
    kind: 'flag', def: 1, w: 0, want: 'Internet I can work on',
    score: (p) => { const n = p.net; if (!n || n.gigabit_pct == null) return null;
      return clamp(n.gigabit_pct / 100, 0, 1); },
    show: (p) => p.net && p.net.gigabit_pct != null ? [p.net.gigabit_pct.toFixed(0), '%'] : null,
    sent: (v) => `has gigabit at <b>${v[0]}%</b> of homes`,
  },
  {
    id: 'cost', g: 'The place', label: 'Housing budget', col: 'Home', hint: 'What you can pay.',
    kind: 'range', min: 200, max: 1400, step: 25, nudge: 100, def: 600, w: 2,
    fmt: (v) => `$${v}k`, ends: ['$200k', '$1.4M'],
    score: (p, v) => { const h = p.cost ? p.cost.home_price : null; if (h == null) return null;
      const b = v * 1000;
      return h <= b ? clamp(0.6 + 0.4 * (1 - h / b), 0, 1) : clamp(0.6 * (1 - (h - b) / b), 0, 0.6); },
    hard: (p, v) => p.cost && p.cost.home_price != null && p.cost.home_price > v * 1000 * 1.6,
    hardWhy: 'the price',
    show: (p) => (p.cost && p.cost.home_price) ? [fmtNum(p.cost.home_price), ''] : null,
    sent: (v) => `costs <b>$${v[0]}</b>`,
  },
  {
    id: 'politics', g: 'The place', label: 'Politics', col: 'Lean', hint: `Vote-weighted lean of the ${CFG.sources.politics_unit}, ${CFG.vote_year}.`,
    kind: 'opts', def: 'centre', w: 0,
    opts: [['left','Left'],['centre','Centre'],['right','Right']],
    score: (p, v) => { const l = p.politics ? p.politics.lean : null;
      if (l == null) return null;
      const P = CFG.politics;                  // calibrated per country at build time
      // Left and Right are one-sided: overshooting the target is not a miss.
      // Symmetric targets scored Washington DC at zero on "Left" for being the
      // most left-leaning place in the country, which is plainly the wrong answer.
      if (v === 'left')  return l <= P.left  ? 1 : clamp(1 - (l - P.left) / P.tol, 0, 1);
      if (v === 'right') return l >= P.right ? 1 : clamp(1 - (P.right - l) / P.tol, 0, 1);
      return near(l, P.centre, P.tol); },
    show: (p) => p.politics && p.politics.lean != null
      ? [(p.politics.lean > 0 ? '+' : '') + p.politics.lean.toFixed(0), ''] : null,
  },
  /* --- what living there is actually like. all 2021 Census, all 129/129. --- */
  /* Doug's "alternative reasons" list, counted off OpenStreetMap within a 15km
     drive of each place. Saturation is the 90th percentile measured per country
     at build time, because the distributions genuinely differ - libraries and
     campuses saturate at 75 in the US and 33 in Canada, and one shared number
     would push a whole country down the curve. */
  {
    id: 'dog', label: 'Dog friendly', col: 'Dogs', g: "What's nearby",
    hint: 'Off-leash dog parks within a 15km drive, counted from OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere good for a dog',
    score: (p) => osmScore(p, 'dog_parks'),
    show: (p) => osmShow(p, 'dog_parks'),
    sent: (v) => `has <b>${v[0]} dog parks</b> within a 15km drive`,
  },
  {
    id: 'arts', label: 'Arts and makers', col: 'Arts', g: "What's nearby",
    hint: 'Galleries, museums, studios, arts centres and maker workshops. Counted to the nearest place, not by radius, because a 15km disc around a small town next to a big one hands it the big one\u2019s galleries.',
    kind: 'flag', def: 1, w: 0, want: 'An arts and maker scene',
    score: (p) => osmScore(p, 'arts_venues_exclusive'),
    show: (p) => osmShow(p, 'arts_venues_exclusive'),
    sent: (v) => `has <b>${v[0]} arts spots</b> within a 15km drive`,
  },
  {
    id: 'food', label: 'Local food', col: 'Food', g: "What's nearby",
    hint: 'Markets, farm shops and greengrocers within a 15km drive, from OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Farmers markets and local food',
    score: (p) => osmScore(p, 'local_food'),
    show: (p) => osmShow(p, 'local_food'),
    sent: (v) => `has <b>${v[0]} markets and farm shops</b> within a 15km drive`,
  },
  {
    id: 'learn', label: 'Libraries and learning', col: 'Learn', g: "What's nearby",
    hint: 'Libraries, colleges and universities within a 15km drive, from OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Libraries and somewhere to study',
    score: (p) => osmScore(p, 'learning'),
    show: (p) => osmShow(p, 'learning'),
    sent: (v) => `has <b>${v[0]} libraries and campuses</b> within a 15km drive`,
  },
  {
    id: 'health', label: 'Healthcare nearby', col: 'Care', g: "What's nearby",
    hint: 'Hospitals and clinics within a 15km drive, from OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Healthcare close by',
    score: (p) => osmScore(p, 'health_facilities'),
    show: (p) => osmShow(p, 'health_facilities'),
    sent: (v) => `has <b>${v[0]} hospitals and clinics</b> within a 15km drive`,
  },
  {
    id: 'volunteer', label: 'Somewhere to pitch in', col: 'Civic', g: "What's nearby",
    hint: 'Community centres, animal shelters and registered charities within a 15km drive, from OpenStreetMap.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere to volunteer',
    score: (p) => osmScore(p, 'volunteer_orgs'),
    show: (p) => osmShow(p, 'volunteer_orgs'),
    sent: (v) => `has <b>${v[0]} community places</b> within a 15km drive`,
  },
  {
    id: 'growth', label: 'Growing or emptying', col: 'Growth', g: 'Life there',
    hint: 'Population change 2016 to 2021. Some of these towns are shrinking.',
    kind: 'opts', def: 'grow', w: 0,
    opts: [['grow','On the way up'],['steady','Steady suits me']],
    score: (p, v) => { const x = p.life ? p.life.pop_change : null;
      if (x == null) return null;
      const G = CFG.growth;
      return v === 'grow' ? clamp((x + G.offset) / G.span, 0, 1) : near(x, G.steady, G.tol); },
    show: (p) => p.life && p.life.pop_change != null
      ? [(p.life.pop_change > 0 ? '+' : '') + p.life.pop_change.toFixed(1), '%'] : null,
  },
  {
    id: 'age', label: 'Who lives there', col: 'Age', g: 'Life there',
    hint: 'Median age. Under 40 is a working town, over 55 is a retirement one.',
    kind: 'opts', def: 'mixed', w: 0,
    opts: [['young','Younger crowd'],['mixed','A mix'],['older','Older and quieter']],
    score: (p, v) => { const x = p.life ? p.life.median_age : null;
      if (x == null) return null;
      return near(x, { young: 36, mixed: 43, older: 56 }[v], 14); },
    show: (p) => p.life && p.life.median_age != null ? [p.life.median_age.toFixed(0), ''] : null,
    sent: (v) => `runs to a median age of <b>${v[0]}</b>`,
  },
  {
    /* Doug's commute scale. His 3 is "under an hour is fine" and his 4 is
       "under half an hour", so the census long-commute share does the work at
       the low end and the under-15-minutes share at the high end. Canada's long
       bucket is 60 minutes and over; the ACS one used for the US is 45 and over. */
    id: 'commute', label: 'The commute', col: 'Short', g: 'Life there',
    hint: CFG.cc === 'CA' ? 'Share of workers under 15 minutes, and over an hour. Census 2021.'
      : 'Share of workers under 15 minutes, and over 45. American Community Survey.',
    ask: 'As a regular driver, how much do long commutes or traffic bother you?',
    kind: 'opts', def: 'c3', w: 0,
    opts: [['c1',"I don\u2019t mind driving. Commuting is part of life."],
           ['c2','Apart from the worst traffic jams I\u2019m okay, even if I complain a bit.'],
           ['c3','A commute under an hour is fine.'],
           ['c4','It has to be less than half an hour from work or school.'],
           ['c5','I hate traffic and would rather live close to work or school.']],
    score: (p, v) => { const L = p.life || {}, x = L.commute_short_pct, y = L.commute_long_pct;
      if (x == null && y == null) return null;
      const S = x == null ? 0.5 : clamp(x / 70, 0, 1), G = y == null ? 0.5 : clamp(y / (CFG.cc === 'CA' ? 15 : 35), 0, 1);  // 60+ vs 45+ min, ~p90
      return { c1: 0.7 + 0.3 * S, c2: 1 - 0.6 * G, c3: 1 - G,
               c4: 0.6 * S + 0.4 * (1 - G), c5: S }[v]; },
    show: (p) => p.life && p.life.commute_short_pct != null ? [p.life.commute_short_pct.toFixed(0), '%'] : null,
    sent: (v) => `has <b>${v[0]}%</b> of workers there in under 15 minutes`,
  },
  {
    id: 'car', label: 'Life without a car', col: 'Carfree', g: 'Life there',
    hint: 'Share who get to work by transit, foot or bike.',
    kind: 'flag', def: 1, w: 0, want: 'To manage without a car',
    score: (p) => { const x = p.life ? p.life.carfree_pct : null;
      if (x == null) return null; return clamp(x / 40, 0, 1); },
    show: (p) => p.life && p.life.carfree_pct != null ? [p.life.carfree_pct.toFixed(0), '%'] : null,
  },
  {
    id: 'jobs', label: 'The job market', col: 'Unemp', g: 'Life there',
    hint: 'Unemployment rate, 2021.',
    kind: 'flag', def: 1, w: 0, want: 'To find work there',
    score: (p) => { const x = p.life ? p.life.unemployment : null;
      if (x == null) return null; return clamp(1 - (x - 4) / 14, 0, 1); },
    show: (p) => { const x = p.life ? p.life.unemployment : null;
      return x == null ? null : [x.toFixed(1), '%']; },
  },
  {
    id: 'mix', label: 'Mix of people', col: 'Diverse', g: 'Life there',
    hint: 'Share of residents who are immigrants.',
    kind: 'flag', def: 1, w: 0, want: 'A mixed, diverse place',
    score: (p) => { const x = p.life ? p.life.immigrants_pct : null;
      if (x == null) return null; return clamp(x / 35, 0, 1); },
    show: (p) => p.life && p.life.immigrants_pct != null ? [p.life.immigrants_pct.toFixed(0), '%'] : null,
  },
  {
    id: 'french', cc: ['CA'], label: 'French', col: 'French', g: 'Life there',
    hint: 'Share whose first official language is French.',
    kind: 'opts', def: 'yes', w: 0,
    opts: [['yes','I want to live in French'],['some','Some is nice']],
    score: (p, v) => { const x = p.life ? p.life.french_pct : null;
      if (x == null) return null;
      return v === 'yes' ? clamp(x / 70, 0, 1) : near(x, 25, 45); },
    show: (p) => p.life && p.life.french_pct != null ? [p.life.french_pct.toFixed(0), '%'] : null,
  },
  {
    /* Doug's "multilingual or expat density": somewhere your language is already
       spoken, not somewhere you would be the only one. ACS C16001, which is the
       only language table published at place level - B16001 stops at PUMA. The
       three bucket options are named as buckets because that is what the Census
       publishes; Russian and Portuguese do not exist on their own at this level. */
    id: 'lang', cc: ['US'], label: 'Your language', col: 'Lang', g: 'Life there',
    hint: 'Share of people who speak it at home. American Community Survey.',
    kind: 'opts', def: 'spanish', w: 0,
    opts: [['spanish','Spanish'],['chinese','Chinese'],['tagalog','Tagalog or Filipino'],
           ['vietnamese','Vietnamese'],['korean','Korean'],['arabic','Arabic'],
           ['french','French or Haitian Creole'],['slavic','Russian, Polish or Slavic'],
           ['indoeuro','Another Indo-European language'],
           ['asian_pi','Another Asian or Pacific language']],
    /* Saturation per language, measured off the real distribution rather than
       guessed: the 99.9th percentile of the 4,226 places. One number for all of
       them would be wrong in both directions - 5% Spanish is unremarkable and 5%
       Korean is one of the largest Korean communities in the country. */
    score: (p, v) => { const L = p.lang; if (!L) return null;
      const x = L[v]; if (x == null) return null;
      const SAT = { spanish: 96, chinese: 39, tagalog: 14, vietnamese: 14, korean: 15,
                    arabic: 20, french: 27, slavic: 21, indoeuro: 24, asian_pi: 19 }[v];
      return clamp(Math.sqrt(x / SAT), 0, 1); },
    show: (p) => { const L = p.lang; if (!L) return null;
      const x = L[state.lang];
      return x == null ? null : [x.toFixed(x < 10 ? 1 : 0), '%']; },
    sent: (v) => `is <b>${v[0]}%</b> ${(LANG_NOUN[state.lang] || '')}-speaking at home`,
  },
  {
    /* Doug asked for "healthier lifestyle" and named his own test: San Diego
       versus Kansas City. San Diego is 19.8% inactive, Kansas City MO 29.7%,
       Kansas City KS 35.3%, so the measure separates exactly what he meant.

       ONE named measure, not a blended health score. That is CDC's own
       instruction: the data "should not be used for ranking the overall health"
       but individual measures "can be compared". Blending inactivity, obesity,
       smoking and self-rated health would also just re-rank income. Binge
       drinking is deliberately absent for the same reason - it runs backwards,
       and San Diego scores worst of the three cities on it. */
    id: 'active', cc: ['US'], label: 'An active place', col: 'Active', g: 'Life there',
    hint: 'Adults reporting no leisure-time physical activity. CDC PLACES, modelled from BRFSS 2023.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere people are active',
    score: (p) => { const h = p.health; if (!h || h.inactive_pct == null) return null;
      // 15% inactive is about the fittest place in the country, 45% about the
      // least. Linear between, because the published range is already narrow.
      return clamp(1 - (h.inactive_pct - 15) / 30, 0, 1); },
    show: (p) => p.health && p.health.inactive_pct != null
      ? [p.health.inactive_pct.toFixed(1), '%'] : null,
    sent: (v) => `has <b>${v[0]}%</b> of adults getting no exercise`,
  },
  {
    /* Canada's half of the language question. StatCan splits Mandarin from
       Cantonese and publishes Punjabi, Urdu, Persian and Tamil on their own -
       none of which the US census can separate - so the two countries offer
       deliberately different lists rather than a forced common denominator.
       "Spoken most often at home", not mother tongue: the stricter of the two,
       and the one that answers whether you would actually hear it.
       The twelve offered are the twelve with a real community somewhere; the
       rest top out under 4% in the best place in the country. */
    id: 'langca', cc: ['CA'], label: 'Your language', col: 'Lang', g: 'Life there',
    hint: 'Share who speak it most often at home. 2021 Census.',
    kind: 'opts', def: 'punjabi', w: 0,
    opts: [['punjabi','Punjabi'],['mandarin','Mandarin'],['cantonese','Cantonese'],
           ['tagalog','Tagalog or Filipino'],['spanish','Spanish'],['arabic','Arabic'],
           ['persian','Persian or Farsi'],['urdu','Urdu'],['korean','Korean'],
           ['tamil','Tamil'],['russian','Russian'],['german','German']],
    score: (p, v) => { const L = p.lang; if (!L) return null;
      const x = L[v]; if (x == null) return null;
      // 99.9th percentile of the 712 places, per language, same as the US side
      const SAT = { punjabi: 18, mandarin: 12, cantonese: 17, tagalog: 6, spanish: 4,
                    arabic: 4, persian: 8, urdu: 3, korean: 3, tamil: 3,
                    russian: 4, german: 27 }[v];
      return clamp(Math.sqrt(x / SAT), 0, 1); },
    show: (p) => { const L = p.lang; if (!L) return null;
      const x = L[state.langca];
      return x == null ? null : [x.toFixed(1), '%']; },
    sent: (v) => `is <b>${v[0]}%</b> ${(LANGCA_NOUN[state.langca] || '')}-speaking at home`,
  },
  {
    id: 'kids', label: 'Kids around', col: 'Kids', g: 'Life there',
    hint: 'Share of the population under 15. The median place is 16%.',
    kind: 'opts', def: 'many', w: 0,
    opts: [['many','Lots of young families'],['few','Not many children']],
    score: (p, v) => { const x = p.demo ? p.demo.children_pct : null;
      if (x == null) return null;
      return v === 'many' ? clamp((x - 8) / 14, 0, 1) : clamp(1 - (x - 8) / 14, 0, 1); },
    show: (p) => p.demo && p.demo.children_pct != null ? [p.demo.children_pct.toFixed(0), '%'] : null,
  },
  {
    id: 'single', label: 'Single people', col: 'Single', g: 'Life there',
    hint: 'Share of adults who have never married. The median place is 26%.',
    kind: 'opts', def: 'single', w: 0,
    opts: [['single','A lot of single people'],['settled','Mostly settled couples']],
    score: (p, v) => { const x = p.demo ? p.demo.never_married_pct : null;
      if (x == null) return null;
      return v === 'single' ? clamp((x - 15) / 25, 0, 1) : clamp(1 - (x - 15) / 25, 0, 1); },
    show: (p) => p.demo && p.demo.never_married_pct != null
      ? [p.demo.never_married_pct.toFixed(0), '%'] : null,
  },
  {
    id: 'gender', label: 'Gender balance', col: 'M/100F', g: 'Life there',
    hint: 'Men per 100 women. Resource towns run high, retirement towns low.',
    kind: 'opts', def: 'even', w: 0,
    opts: [['women','More women than men'],['even','About even'],['men','More men than women']],
    score: (p, v) => { const x = p.demo ? p.demo.males_per_100_females : null;
      if (x == null) return null;
      return near(x, { women: 88, even: 100, men: 112 }[v], 16); },
    show: (p) => p.demo && p.demo.males_per_100_females != null
      ? [p.demo.males_per_100_females.toFixed(0), ''] : null,
    sent: (v) => `has <b>${v[0]} men per 100 women</b>`,
  },
  {
    id: 'faith', cc: ['CA'], label: 'Faith community', col: 'Faith', g: 'Life there',
    hint: 'Somewhere your own community is actually present.',
    kind: 'opts', def: 'none', w: 0,
    opts: [['christian','Christian'],['muslim','Muslim'],['jewish','Jewish'],['sikh','Sikh'],
           ['hindu','Hindu'],['buddhist','Buddhist'],['none','Somewhere secular']],
    score: (p, v) => {
      const d = p.demo; if (!d) return null;
      const x = d[v === 'none' ? 'no_religion_pct' : v + '_pct'];
      if (x == null) return null;
      // a community is "present" well below a majority: 10% of a city is a lot of
      // people and plenty of institutions, so the curve saturates early.
      return v === 'none' || v === 'christian' ? clamp(x / 70, 0, 1) : clamp(x / 10, 0, 1);
    },
    show: (p) => { const d = p.demo; if (!d) return null;
      const v = state.faith, x = d[v === 'none' ? 'no_religion_pct' : v + '_pct'];
      return x == null ? null : [x.toFixed(x < 10 ? 1 : 0), '%']; },
    sent: (v) => state.faith === 'none'
      ? `is <b>${v[0]}%</b> no religion`
      : `is <b>${v[0]}%</b> ${(FAITH_NOUN[state.faith] || '')}`,
  },
  {
    /* The US census is barred by law from asking about religion, so where the
       Canadian question measures the share of people, this one counts the actual
       buildings you could drive to. Different measurement, said so in the hint.
       Saturation is per religion because the base rates are nothing alike: a town
       with 8 synagogues is a real Jewish community, 8 churches is a small town. */
    id: 'worship', cc: ['US'], label: 'Faith community', col: 'Faith', g: 'Life there',
    hint: 'Places of worship of your faith within a 15km drive, counted from OpenStreetMap.',
    kind: 'opts', def: 'christian', w: 0,
    opts: [['christian','Christian'],['muslim','Muslim'],['jewish','Jewish'],
           ['sikh','Sikh'],['hindu','Hindu'],['buddhist','Buddhist']],
    score: (p, v) => {
      const o = p.osm; if (!o) return null;
      // Saturation per religion, set so the question GRADES rather than just
      // passes. At 6 synagogues everything from a single shul to Brooklyn tied at
      // a perfect score, which answers "is there a community" but cannot tell a
      // reader where the community is largest.
      const F = { christian: ['churches', 250], muslim: ['mosques', 14],
                  jewish: ['synagogues', 18], sikh: ['gurdwaras', 4],
                  hindu: ['temples_hindu', 7], buddhist: ['temples_buddhist', 7] }[v];
      const n = o[F[0]];
      if (n == null) return null;
      return clamp(Math.sqrt(n / F[1]), 0, 1);
    },
    show: (p) => { const o = p.osm; if (!o) return null;
      const f = { christian:'churches', muslim:'mosques', jewish:'synagogues',
                  sikh:'gurdwaras', hindu:'temples_hindu', buddhist:'temples_buddhist' }[state.worship];
      return o[f] == null ? null : [o[f], ''];
    },
  },
  {
    id: 'mood', label: 'What residents say', col: 'Mood', g: 'Life there',
    hint: `Only ${LIVED_N} of ${DATA.length} places are researched.`,
    kind: 'flag', def: 1, w: 0, want: 'Somewhere residents speak well of',
    noPick: true,   // shown as a column, not offered as something to rank on
    score: (p) => { if (!p.lived || !p.lived.sentiment) return null;
      const x = Object.values(p.lived.sentiment).filter((n) => n != null);
      if (!x.length) return null;
      return clamp((x.reduce((a,b)=>a+b,0) / x.length + 2) / 4, 0, 1); },
    show: (p) => { if (!p.lived || !p.lived.sentiment) return null;
      const x = Object.values(p.lived.sentiment).filter((n) => n != null);
      if (!x.length) return null;
      const m = x.reduce((a,b)=>a+b,0) / x.length;
      return [(m > 0 ? '+' : '') + m.toFixed(1), '']; },
  },
  /* Doug, Thursday 10 December 2026: money and work become two topics, and
     affordability matters more in 2027 for "younger, unattached people", the ones
     who can actually choose to move. They mostly rent, so rent is asked on its
     own. These sit at the END of the list on purpose: a shared link names each
     answer by its position here, so a question added in the middle would quietly
     rewrite every link already sent. */
  {
    id: 'rent', g: 'The place', label: 'Rent budget', col: 'Rent',
    hint: CFG.cc === 'CA' ? 'What you could pay a month. Compared with the median rent there, 2021 Census.'
      : 'What you could pay a month. Compared with the median rent there, American Community Survey.',
    kind: 'range', min: 500, max: 3500, step: 50, nudge: 100, def: 1500, w: 0,
    fmt: (v) => `$${v.toLocaleString('en')}`, ends: ['$500 a month', '$3,500'],
    score: (p, v) => { const r = p.cost ? p.cost.rent_2br : null; if (r == null) return null;
      return r <= v ? clamp(0.6 + 0.4 * (1 - r / v), 0, 1) : clamp(0.6 * (1 - (r - v) / v), 0, 0.6); },
    show: (p) => (p.cost && p.cost.rent_2br) ? [Math.round(p.cost.rent_2br).toLocaleString('en'), ''] : null,
    sent: (v) => `rents for about <b>$${v[0]}</b> a month`,
  },
  {
    id: 'stretch', g: 'The place', label: 'Pay that can buy a home', col: 'Stretch',
    hint: 'A typical home there, divided by what a typical household there earns. The lower it is, the further local pay goes.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere a normal paycheque can buy a home',
    score: (p) => { const r = ratioOf(p); return r == null ? null : 1 - RATIO_P(r); },
    show: (p) => { const r = ratioOf(p); return r == null ? null : [r.toFixed(1), '\u00d7']; },
    sent: (v) => `has homes at <b>${v[0]} times</b> what a household earns`,
  },
  {
    id: 'pay', g: 'Life there', label: 'Good local pay', col: 'Pay',
    hint: CFG.cc === 'CA' ? 'What a typical household there earns in a year. 2021 Census.'
      : 'What a typical household there earns in a year. American Community Survey.',
    kind: 'flag', def: 1, w: 0, want: 'Somewhere people earn well',
    score: (p) => PAY_P(p.cost ? p.cost.median_hh_income : null),
    show: (p) => (p.cost && p.cost.median_hh_income) ? [fmtNum(p.cost.median_hh_income), ''] : null,
    sent: (v) => `has households earning about <b>$${v[0]}</b>`,
  },
];


/* a question tagged with `cc` exists only in those countries: French is a
   Canadian question, and the US census does not ask about religion at all. */
const Q = Q_ALL.filter((q) => !q.cc || q.cc.includes(CFG.cc));

/* what each column of the plate actually is, in words, on hover and on the
   help strip. an abbreviation nobody can expand is not a label. */
const COLHELP = {
  winter:  ['Average January temperature', DEG, CFG.sources.climate],
  summer:  CFG.cc === 'CA' ? ['Days a year with humidex over 30', 'days', CFG.sources.climate]
           : ['Average July afternoon high', DEG, CFG.sources.climate],
  swing:   ['How far the year swings, July mean minus January mean', DEG, CFG.sources.climate],
  rain:    ['Total precipitation in a year', 'mm', CFG.sources.climate],
  snow:    ['Snow that falls in a year', 'cm', CFG.sources.climate],
  sun:     ['Hours of bright sunshine in a year', 'h', CFG.sources.climate],
  smoke:   ['Wildfire smoke in the air, 12-year average', 'µg/m³ of fine particulate',
            CFG.sources.smoke],
  size:    ['People who live there', '', CFG.sources.pop],
  prox:    ['Drive to the nearest city over 300,000', 'minutes', 'Routed on real roads'],
  cost:    ['What an average home is worth', '', '2021 Census, what owners estimated in 2021'],
  politics:[`Political lean of the ${CFG.sources.politics_unit}`, '-100 left to +100 right', CFG.sources.politics],
  growth:  ['How much the population changed, 2016 to 2021', '%', CFG.sources.census],
  age:     ['Median age. Under 40 is a working town, over 55 a retirement one', 'years', CFG.sources.census],
  commute: ['Share of workers who get there in under 15 minutes', '%', CFG.sources.census],
  car:     ['Share who get to work by transit, foot or bike', '%', CFG.sources.census],
  jobs:    ['Unemployment rate', '%', CFG.sources.census],
  mix:     ['Share of residents who are immigrants', '%', CFG.sources.census],
  french:  ['Share whose first official language is French', '%', CFG.sources.census],
  water:   ['Distance to the ocean or a big lake', 'km', 'Natural Earth shoreline geometry'],
  pitches: ['Soccer pitches within a 15km drive', '', 'OpenStreetMap'],
  sports:  ['Top-tier pro leagues playing there', '', 'League and team sources, verified 2026'],
  transit: ['Rapid transit serving the place', '', 'Transit authority and line sources, verified 2026'],
  kids:    ['Share of the population under 15', '%', CFG.sources.census],
  single:  ['Share of adults who have never married', '%', CFG.sources.census],
  gender:  ['Men per 100 women', '', CFG.sources.census],
  faith:   ['Share of residents in the community you picked', '%', CFG.sources.religion],
  worship: ['Places of worship of the faith you picked, within a 15km drive', '', 'OpenStreetMap'],
  mood:    ['How residents sound about the place, -2 to +2', '', 'Forums, local news and blogs. Only where researched.'],
  rent:    ['Median monthly rent', '$', CFG.sources.census],
  stretch: ['A typical home, divided by a typical household income', 'times', CFG.sources.census],
  pay:     ['Median household income', '$', CFG.sources.census],
};

const SHORT = { winter:'the winter', summer:'the summers', snow:'the snow', sun:'the sun',
  swing:'the seasons', rain:'the rain',
  smoke:'clean air', size:'the size', prox:'the drive', cost:'the price',
  politics:'the politics', mood:'the mood', growth:'the growth', age:'the crowd',
  commute:'the commute', car:'getting around without a car', jobs:'the job market',
  mix:'the mix of people', french:'the French', kids:'the young families',
  single:'the single crowd', gender:'the gender balance', faith:'your community',
  water:'the water', pitches:'the soccer', sports:'the pro team', transit:'getting around',
  worship:'your faith community', lang:'your language', active:'the active life',
  ski:'the skiing', langca:'your language', net:'the internet',
  hazard:'the safety from disasters', quake:'the quiet ground', dog:'somewhere for a dog', arts:'the arts scene',
  food:'the local food', learn:'the libraries', health:'the healthcare',
  volunteer:'somewhere to pitch in', rent:'the rent', stretch:'what pay can buy', pay:'the pay',
};
/* Lowercasing "Rail I can actually use" for mid-sentence use printed the pronoun
   as "i". Nothing else in English is a bare lowercase "i", so put it back. */
const lc = (s) => s.toLowerCase().replace(/\bi\b/g, 'I');
const said = (q) => q.kind === 'range' ? q.fmt(state[q.id])
  : q.kind === 'flag' ? lc(q.want)
  : (q.opts.find((o) => o[0] === state[q.id]) || ['',''])[1];
/* short name for the picker tile. the survey label is a sentence heading;
   a tile needs two or three words that read at a glance. */
const PICKLABEL = { winter:'Winter', summer:'Heat and humidity', swing:'Seasons', rain:'Rain',
  snow:'Snow', sun:'Sun', smoke:'Clean air', size:'Size of place', prox:'Near a city',
  cost:'Housing cost', politics:'Politics', growth:'Growing', age:'Who lives there',
  commute:'Commute', car:'Life without a car', jobs:'Jobs', mix:'Diverse',
  french:'French', mood:'What locals say', kids:'Kids around', single:'Single people',
  gender:'Gender balance', faith:'Faith community', worship:'Faith community',
  water:'Near a body of water',
  pitches:'Soccer pitches', sports:'Pro sports', transit:'Getting around',
  rent:'Rent', stretch:'Pay vs home prices', pay:'Local pay' };
const listify = (a) => a.length < 2 ? (a[0]||'') : a.slice(0,-1).join(', ') + ' and ' + a[a.length-1];
function fmtNum(n) {
  if (n == null) return NA;
  if (n >= 1e6) return (n/1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k';
  return String(Math.round(n));
}

/* ---------- state, and the shareable link ----------
   You PICK up to five things that matter and RANK them by the order you pick.
   Everything you did not pick is not scored at all.

   This replaced an importance dial on all nineteen dimensions. That dial was
   unreadable ("how much does winter matter" nineteen times), and worse, it let
   seventeen lukewarm answers outvote the one thing someone actually cared
   about. Five ranked picks say the same thing in a fifth of the taps. */
const MAX_PICKS = 5;
/* Deep mode. Doug, Saturday 17 October 2026, after testing five: "The reasons I
   provided 5 questions per topic were to make it more accurate, have the
   questionnaire take a bit longer, and finally to avoid duplicating answers.
   Maybe fewer topics but deeper (up to 5) questions?" So in this mode the tiles
   are his topics, not single questions. You still rank up to five, and each
   topic you pick asks every question under it, up to five. A topic's weight is
   split across its questions, so a five-question topic does not outvote a
   one-question topic just by being longer. Life without a car is left out: it
   is the same answer as "Getting around" asked twice, the duplication he named.
   The default since Wednesday 25 November 2026 (Roham: "make it main"). The
   older one-question-per-tile version is kept on any link with ?quick, and
   old ?deep links still open this one. */
const DEEP = !/[?&]quick\b/.test(location.search);
const TOPICS = [
  ['weather', 'Weather', ['winter', 'summer', 'swing', 'rain', 'snow']],
  ['air', 'Air, sun and natural risk', ['smoke', 'sun', 'hazard', 'quake']],
  ['place', 'Size and location', ['size', 'prox', 'water', 'growth']],
  ['around', 'Getting around', ['transit', 'commute']],
  /* Doug, Thursday 10 December 2026: "Separate money and work into 2 choices.
     Affordability and work/employment opportunities." */
  ['afford', 'Affordability', ['cost', 'rent', 'stretch']],
  ['work', 'Work and jobs', ['jobs', 'pay', 'net']],
  ['outdoors', 'Outdoors and sports', ['ski', 'pitches', 'sports', 'active', 'dog']],
  ['culture', 'Culture and healthy living', ['arts', 'food', 'learn', 'health', 'volunteer']],
  ['people', 'The people', ['mix', 'age', 'kids', 'faith', 'worship']],
  ['politics', 'Politics', ['politics']],
  ['dating', 'Dating potential', ['single', 'gender']],
  ['language', 'Language', ['french', 'langca', 'lang']],
].map(([id, label, qs]) => ({ id, label, qs: qs.filter((x) => Q.some((q) => q.id === x)) }))
 .filter((t) => t.qs.length);
const topicOf = (qid) => TOPICS.find((t) => t.qs.includes(qid));
// the topics in the order they were picked, read off the question order
const pickedTopics = () => { const out = [];
  for (const id of picks) { const t = topicOf(id); if (t && !out.includes(t)) out.push(t); }
  return out; };
const MAX_Q = DEEP ? MAX_PICKS * 5 : MAX_PICKS;
const state = {};
let picks = [];
/* Doug, Thursday 10 December 2026: "we need to have the users spend approximately
   one minute or 2 to answer questions. This is psychological. If they don't have
   to spend too much time, the perceived value is lower." In deep mode the yes/no
   items (skiing, the arts, local pay...) used to count silently with no screen.
   Now each one asks how much it matters, which is also a real answer: "A must"
   doubles its share of the topic, "Don't count it" drops it, so a topic picked
   for the skiing no longer scores you on dog parks you never wanted. */
const IMP = [['nice', 'Nice to have'], ['must', 'A must for me'], ['skip', 'Don\u2019t count it']];
const IMP_W = { nice: 1, must: 2, skip: 0 };
// Checklist screens start blank: tap once to want it, twice for a must, leave it to skip.
if (DEEP) Q.forEach((q) => { if (q.kind === 'flag') q.def = 'skip'; });
/* The highlighted answer is what Next keeps. Seasons and Rain used to sit on their
   extremes ("four real seasons", "dry, please"), so pressing Next on a mild-winter
   run sank the whole BC coast. Start them on the neutral middle answer instead. */
if (DEEP) for (const [id, v] of [['swing', 'mid'], ['rain', 'mid']]) {
  const q = Q.find((x) => x.id === id); if (q && q.opts && q.opts.some((o) => o[0] === v)) q.def = v; }

/* Roham, Monday 14 December 2026: "still hard asf to use". Per the mobile UI skill he
   linked (ceorkm/mobile-app-ui-design): "Selection Over Manual Input ... Include
   icons/emojis alongside options for personality". */
const TEMO = { weather: '\u2600\ufe0f', air: '\ud83c\udf2a\ufe0f', place: '\ud83c\udfd9\ufe0f',
  around: '\ud83d\ude97', afford: '\ud83d\udcb0', work: '\ud83d\udcbc', outdoors: '\ud83c\udfd4\ufe0f',
  culture: '\ud83c\udfa8', people: '\ud83d\udc65', politics: '\ud83d\uddf3\ufe0f',
  dating: '\u2764\ufe0f', language: '\ud83d\udde3\ufe0f' };
const QEMO = { quake: '\ud83c\udf0b', ski: '\u26f7\ufe0f', pitches: '\u26bd', sports: '\ud83c\udfdf\ufe0f',
  net: '\ud83d\udcf6', dog: '\ud83d\udc15', arts: '\ud83c\udfa8', food: '\ud83e\udd55',
  learn: '\ud83d\udcda', health: '\ud83c\udfe5', volunteer: '\ud83e\udd1d', jobs: '\ud83d\udcbc',
  mix: '\ud83c\udf0d', stretch: '\ud83c\udfe0', pay: '\ud83d\udcb5' };
const OEMO = {
  summer: { h1: '\ud83d\ude0e', h2: '\ud83d\ude42', h3: '\ud83d\ude10', h4: '\ud83e\udd75', h5: '\ud83e\udee0' },
  swing: { big: '\ud83c\udf42', bigish: '\ud83c\udf24\ufe0f', mid: '\ud83e\udd37', mildish: '\ud83c\udf21\ufe0f', mild: '\ud83c\udf34' },
  rain: { dry: '\ud83c\udf35', drier: '\u2602\ufe0f', mid: '\ud83e\udd37', wetter: '\ud83c\udf27\ufe0f', wet: '\ud83d\udca7' },
  snow: { none: '\ud83d\udeab', some: '\ud83c\udf28\ufe0f', lots: '\u2603\ufe0f' },
  sun: { yes: '\u2600\ufe0f', grey: '\u2601\ufe0f' },
  smoke: { deal: '\ud83d\udeab', less: '\ud83d\ude37' },
  size: { village: '\ud83c\udf3e', town: '\ud83c\udfe1', small: '\ud83c\udfd8\ufe0f', mid: '\ud83c\udfd9\ufe0f', big: '\ud83c\udf06' },
  prox: { in: '\ud83c\udfd9\ufe0f', hour: '\ud83d\ude97', half: '\ud83d\udee3\ufe0f', far: '\ud83c\udf32' },
  water: { ocean: '\ud83c\udf0a', lake: '\ud83d\udef6', any: '\ud83d\udca7' },
  transit: { t1: '\ud83d\ude99', t2: '\ud83d\ude8c', t3: '\ud83d\ude86', t4: '\ud83d\udea6', t5: '\ud83d\ude87' },
  commute: { c1: '\ud83d\ude97', c2: '\ud83d\ude24', c3: '\u23f1\ufe0f', c4: '\u23f2\ufe0f', c5: '\ud83d\udeb6' },
  politics: { left: '\u2b05\ufe0f', centre: '\u2194\ufe0f', right: '\u27a1\ufe0f' },
  growth: { grow: '\ud83d\udcc8', steady: '\u2696\ufe0f' },
  age: { young: '\ud83e\uddd1', mixed: '\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67', older: '\ud83d\udc74' },
  kids: { many: '\ud83d\udc76', few: '\ud83e\uddd8' },
  single: { single: '\ud83d\udc83', settled: '\ud83d\udc91' },
  gender: { women: '\ud83d\udc69', even: '\u2696\ufe0f', men: '\ud83d\udc68' },
  faith: { christian: '\u26ea', muslim: '\ud83d\udd4c', jewish: '\ud83d\udd4d', sikh: '\u262c',
    hindu: '\ud83d\uded5', buddhist: '\u2638\ufe0f', none: '\ud83c\udfdb\ufe0f' },
  french: { yes: '\ud83d\udde3\ufe0f', some: '\ud83d\udc4c' },
  hazard: { wildfire: '\ud83d\udd25', hurricane: '\ud83c\udf00', tornado: '\ud83c\udf2a\ufe0f', flood: '\ud83c\udf0a',
    coastal: '\ud83c\udfd6\ufe0f', quake: '\ud83c\udf0b', any: '\ud83d\udee1\ufe0f' } };
OEMO.worship = OEMO.faith;
/* the three sliders become four tap cards each. Values sit inside each slider's own
   range, so scoring and old links are untouched; "set an exact number" keeps the slider. */
const PRESETS = {
  winter: [[2, '\ud83c\udf24\ufe0f', 'Mild'], [-5, '\ud83e\udde5', 'Chilly'], [-12, '\ud83e\udd76', 'Cold'], [-20, '\u2744\ufe0f', 'Deep freeze']],
  cost: [[300, '\ud83c\udfe0', 'Tight'], [500, '\ud83c\udfe1', 'Middle'], [750, '\ud83c\udfd8\ufe0f', 'Comfortable'], [1100, '\ud83c\udff0', 'Plenty', '$1M and up']],
  rent: [[900, '\ud83d\udecf\ufe0f', 'Tight'], [1300, '\ud83c\udfe0', 'Middle'], [1800, '\ud83c\udfe1', 'Comfortable'], [2500, '\ud83c\udff0', 'Plenty']] };
const exactOpen = {};
/* US winters: the slider was the Canadian -26..6 C, so nobody could ask for a
   Florida or Arizona winter (US p75 is 9 C, p90 15 C). The US gets its own range and cards. */
if (CFG.cc === 'US') { const w = Q.find((x) => x.id === 'winter');
  if (w) { w.min = -20; w.max = 22; w.def = 0; }
  PRESETS.winter = [[16, '\ud83c\udf34', 'Warm'], [7, '\ud83c\udf24\ufe0f', 'Mild'], [-1, '\ud83e\udde5', 'Chilly'], [-10, '\u2744\ufe0f', 'Cold']]; }
/* Plain questions for the heading. Doug's own wording (q.ask) wins where it exists;
   the data notes (q.hint) stay in "See why" and the table, not on the question. */
const QASK = { winter: 'How cold can your winters get?', snow: 'How much snow do you want?',
  sun: 'How much sun do you need?', smoke: 'How much does wildfire smoke bother you?',
  prox: 'How close to a big city?', water: 'Do you want to live near water?',
  cost: 'What can you spend on a home?', rent: 'What can you pay in rent each month?',
  politics: 'Which way should the place lean?', growth: 'A growing town, or a steady one?',
  age: 'Who do you want as neighbours?', french: 'How much French do you want around you?',
  langca: 'Which language do you want to hear around you?', lang: 'Which language do you want to hear around you?',
  kids: 'Lots of kids around, or not many?', single: 'Lots of single people, or settled couples?',
  gender: 'What gender balance do you want?', faith: 'Which faith community do you want nearby?',
  worship: 'Which faith community do you want nearby?', hazard: 'Which natural risk do you most want to avoid?' };
const askText = (q) => q.ask || QASK[q.id] || q.label;
Q.forEach((q) => { state[q.id] = q.def; });
let selected = null;
let showAll = false;
const PLATE_N = 60;   // a plate shows the confusion set, not the whole book

let query = '';   // the "find a place" filter. keeps each place's true rank.
/* the link carries the picks in rank order, each as questionIndex.value */
const encodeState = () => picks.map((id) => {
  const q = Q.find((x) => x.id === id);
  const v = q.kind === 'range' ? String(state[id])
          : q.kind === 'flag' ? String(Math.max(0, IMP.findIndex((o) => o[0] === state[id])))
          : String(q.opts.findIndex((o) => o[0] === state[id]));
  return Q.indexOf(q) + '.' + v;
}).join('_');
function decodeState(s) {
  const parts = (s || '').split('_').filter(Boolean);
  if (!parts.length || parts.length > MAX_Q) return false;
  const next = [];
  try {
    for (const part of parts) {
      const [qi, val] = part.split('.');
      const q = Q[+qi];
      if (!q || next.includes(q.id)) throw 0;
      if (q.kind === 'range') {
        const n = +val; if (!Number.isFinite(n)) throw 0;
        state[q.id] = clamp(n, q.min, q.max);
      } else if (q.kind === 'flag') {
        // links from before the importance question carry 0, which is "Nice to have"
        const o = IMP[+val]; state[q.id] = o ? o[0] : 'nice';
      } else if (q.kind === 'opts') {
        // A link made before a question changed shape keeps its pick and falls back
        // to the default answer, rather than the whole link failing to open.
        const o = q.opts[+val]; state[q.id] = o ? o[0] : q.def;
      }
      next.push(q.id);
    }
    picks = next;
    return true;
  } catch (e) { return false; }
}
/* Doug's headline idea, in his words: "the key to success is shareability, plus
   the option to complete the quiz for someone else." A guess carries the name it
   was made for ahead of a tilde - "#Charlie~8.0_3.0" - so Charlie opens a result
   about himself, then answers for real and sees how well he was read. */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let guessFor = '', guessBy = '';   // guessBy: the guesser's initials, "DS" (Doug: privacy)
const cleanIni = (v) => String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
let rawHash = location.hash.slice(1);
{ const t = rawHash.indexOf('~');
  if (t > 0) {
    // The name arrives from a URL, so it is length-capped here and escaped everywhere it is shown.
    const head = rawHash.slice(0, t), s = head.indexOf('*');
    try { guessFor = decodeURIComponent(s >= 0 ? head.slice(0, s) : head).trim().slice(0, 24); } catch (e) {}
    if (s >= 0) guessBy = cleanIni(head.slice(s + 1));
    rawHash = rawHash.slice(t + 1);
  } }
let shared = rawHash.length > 1 && decodeState(rawHash);
const guessedFor = shared ? guessFor : '';   // you opened a guess made about you
const guessedBy = shared ? guessBy : '';

/* Doug's note, with the Social Network clip attached: the moment that made
   Facemash was comparison, not data. A shared link already carries the sender's
   entire answer - that is what the hash IS - and the app used to throw it away
   the instant you touched anything. Keep it, and once you have your own result
   you get both side by side. */
/* Snapshot at load, NOT on first change. The picker handler splices picks
   before it calls ownIt(), so a snapshot taken there is already the reader's
   answer wearing the sender's name - it put the sender in Camden when they had
   been sent Buffalo. Nothing can have changed yet at this line. */
let theirs = shared && picks.length
  ? { picks: picks.slice(), state: Object.assign({}, state) } : null;
function ownIt() {   // the moment they change anything, the result is theirs, not the sender's
  steerTo = -1;
  if (!shared) return;
  shared = false; guessFor = ''; guessBy = '';
  const l = $('#lede'); if (l && ORIG_LEDE) l.innerHTML = ORIG_LEDE;
}

/* Score a stashed answer without disturbing the live one. picks is swapped out
   and back; state is copied over a snapshot so a key the sender never set falls
   back to the default rather than reading whatever you last chose. */
function resultFor(snap) {
  if (!snap || !snap.picks.length) return null;
  const p0 = picks.slice(), s0 = Object.assign({}, state);
  picks = snap.picks.slice();
  Object.assign(state, snap.state);
  let out = null;
  try { out = scoreAll().find((r) => !r.excluded) || null; }
  finally { picks = p0; Object.assign(state, s0); }
  return out;
}

/* How much two answers actually agree: same thing picked AND the same thing
   asked of it. Picking winter and wanting opposite winters is not agreement. */
function agreementWith(snap) {
  if (!snap) return null;
  const mine = new Set(picks), same = [];
  for (const id of snap.picks) {
    if (!mine.has(id)) continue;
    const q = Q.find((x) => x.id === id); if (!q) continue;
    const a = snap.state[id], b = state[id];
    if (q.kind === 'range' ? Math.abs(a - b) <= (q.step || 1) * 2 : a === b) same.push(id);
  }
  return { shared: same, n: same.length, of: Math.max(picks.length, snap.picks.length) };
}

/* ---------- scoring ----------
   1. Weight comes from your ranking, on Doug's own points (Tuesday 18 August
      2026): "1st- 10 points, 2nd- 7, 3rd-6, 4th-5, 5th- 1 ... If people put
      something down as 1st, the output needs to reflect this." Fewer than five
      picks take the top of the same scale. It is stated on the page as "your
      first pick counts most", because a weighting nobody can explain is a
      black box.

   2. The fit is a weighted power mean with p<1, not a plain average. A plain
      average is fully compensatory: a place can fail the one thing you care
      most about and still win by being mediocre on everything else. p=0.5
      makes a bad score on a heavy dimension bite instead of averaging out.  */
const P_MEAN = 0.5;
/* Every OSM count question is the same shape: a count, saturating. The
   saturation point is measured per country at build time and arrives in CFG. */
const osmScore = (p, field) => {
  const o = p.osm; if (!o) return null;
  const n = o[field]; if (n == null) return null;
  const sat = (CFG.osmsat || {})[field] || 30;
  return clamp(Math.sqrt(n / sat), 0, 1);
};
const osmShow = (p, field) => {
  const o = p.osm; if (!o || o[field] == null) return null;
  return [o[field], ''];
};

const RANK_W = [10, 7, 6, 5, 1];
/* Answers that say "I don't mind". They used to score as a real wish for a middling
   climate (a 22 degree swing, 800 mm of rain), which pulled mild-winter runs inland. */
const NEUTRAL = { swing: 'mid', rain: 'mid' };
const wOf = (id) => {
  if (!picks.includes(id)) return 0;
  if (DEEP) { const ts = pickedTopics(), t = topicOf(id), ti = ts.indexOf(t);
    if (ti < 0) return 0;
    const m = (x) => { const qq = Q.find((y) => y.id === x);
      if (qq && NEUTRAL[x] === state[x]) return 0;   // "not important to me" counts for nothing
      return qq && qq.kind === 'flag' ? (IMP_W[state[x]] ?? 1) : 1; };
    const tot = picks.filter((x) => topicOf(x) === t).reduce((a, x) => a + m(x), 0);
    return tot ? (RANK_W[ti] || 0) * m(id) / tot : 0; }
  return RANK_W[picks.indexOf(id)] || 0; };

const MISS_S = 0.3;   // what a missing number scores: a weak match
function scoreAll() {
  const out = DATA.map((p) => {
    let num = 0, den = 0;
    const parts = [];
    let excluded = null;
    const cells = {};
    let wantW = 0, missW = 0;    // total weight the user asked for, and the part with no data
    for (const q of Q) {
      const s = q.score(p, state[q.id]);
      cells[q.id] = s;
      const w = wOf(q.id);
      if (!w) continue;
      if (q.hard && q.hard(p, state[q.id])) excluded = q.hardWhy;
      wantW += w;
      if (s == null) {           // missing data counts as a weak match, never a free pass
        num += w * Math.pow(MISS_S, P_MEAN); missW += w; continue; }
      num += w * Math.pow(s, P_MEAN); den += w;
      parts.push({ id: q.id, s, w, pull: w * (s - 0.5) });
    }
    // coverage: a place missing a dimension you weighted heavily used to get a
    // free pass (dropped from the average) and could float to the top on the
    // criterion it lacked. Dock the fit by how much of your weighted preference
    // it actually has data for, so missing your #1 priority hurts.
    const coverage = wantW ? den / wantW : 1;
    /* Provost, Monday 14 December 2026: no January data, asked for a mild winter, and
       it still ranked first, because the old 0.55 + 0.45 x coverage dock was too soft.
       The missing answer now sits in the average as a weak match. */
    const raw = (den + missW) ? Math.pow(num / (den + missW), 1 / P_MEAN) * 100 : 0;
    const missing = Q.filter((q) => wOf(q.id) && cells[q.id] == null && q.col);
    parts.sort((a, b) => b.pull - a.pull);
    return { p, fit: raw, parts, cells, excluded, coverage, missing,
      good: parts.filter((x) => x.s > 0.62).slice(0, 2),
      bad: parts.length ? parts[parts.length-1] : null };
  });
  out.sort((a,b) => (a.excluded?1:0)-(b.excluded?1:0) || b.fit-a.fit);
  return out;
}

/* ---------- the confusion set ----------
   Golden's "similar species" paragraph. Find the places nearest this one on
   overall fit, then name the ONE dimension that actually separates them. That
   dimension gets the arrow. Point at what distinguishes, not at what is good. */
function confusion(r, ranked) {
  const live = ranked.filter((x) => !x.excluded);
  const i = live.indexOf(r);
  if (i < 0) return null;
  const near_ = live.slice(Math.max(0, i-2), i+3).filter((x) => x !== r && Math.abs(x.fit - r.fit) < 6);
  if (near_.length < 1) return null;
  let best = null;
  for (const q of Q) {
    if (!wOf(q.id)) continue;
    const mine = r.cells[q.id];
    if (mine == null) continue;
    let spread = 0, n = 0;
    for (const o of near_) { const s = o.cells[q.id]; if (s == null) continue; spread += Math.abs(mine - s); n++; }
    if (!n) continue;
    const avg = spread / n;
    if (!best || avg > best.avg) best = { id: q.id, avg };
  }
  if (!best || best.avg < 0.12) return null;
  return { others: near_.map((x) => `${x.p.name} ${x.p.prov}`), splitter: best.id };
}

/* ---------- map ---------- */
const cvs = $('#map'), ctx = cvs.getContext('2d');
let hot = -1, ranked = [], pts = [];
const RAMP = ['--fit-0','--fit-1','--fit-2','--fit-3','--fit-4'];
const bandIdx = (f) => clamp(Math.floor(f/100*RAMP.length), 0, RAMP.length-1);
const rampOf = (f) => css(RAMP[bandIdx(f)]);
/* a band used as a TEXT background needs its own foreground; the map ramp alone
   put cream on gold at 1.94:1 */
const inkOn = (f) => css('--on-fit-' + bandIdx(f));
const unitOn = (f) => css('--unit-' + bandIdx(f));

/* ---------- the map ----------
   A hardiness map does not scatter dots, it floods the country in bands.
   So every square of the sheet takes the zone colour of the nearest ranked
   place: 4,197 points become a continuous field at finer resolution than
   the county choropleths this category ships. Drawn into a small ImageData
   and scaled up with smoothing OFF, so the band edges stay hard and printed
   rather than blurring into a gradient. */
let _fieldCache = { key: null, canvas: null };
let ZONE_BREAKS = null;      // the quantile cuts, so the legend can state them

function zoneField(W, H, k) {
  // cache on the ranking, so panning or a tooltip never recomputes it
  const key = W + 'x' + H + ':' + ranked.length + ':' + picks.join(',') +
              ':' + Q.map((q) => state[q.id]).join(',');
  if (_fieldCache.key === key) return _fieldCache.canvas;

  const SC = 4;                                  // one field cell per 4 device px
  const fw = Math.max(1, Math.ceil(W / SC)), fh = Math.max(1, Math.ceil(H / SC));
  const off = document.createElement('canvas');
  off.width = fw; off.height = fh;
  const octx = off.getContext('2d');
  const img = octx.createImageData(fw, fh);
  const d = img.data;

  // bucket the places so each cell searches a handful, not all 4,197
  const BK = 48;
  const bw = Math.ceil(W / BK) + 1, bh = Math.ceil(H / BK) + 1;
  const buckets = new Array(bw * bh);
  const live = ranked.filter((r) => !r.excluded);
  for (const r of live) {
    const bx = Math.min(bw - 1, Math.max(0, (r.p.x * k / BK) | 0));
    const by = Math.min(bh - 1, Math.max(0, (r.p.y * k / BK) | 0));
    (buckets[by * bw + bx] || (buckets[by * bw + bx] = [])).push(r);
  }
  // Class the bands by QUANTILE, not by raw score. Fits cluster in the middle, so
   // splitting 0-100 into five equal slices painted almost everything one green and
   // the map said "everywhere is fine". A printed zone map classes so every band is
   // actually populated; this does the same, and the legend states the breaks.
  const fits = live.map((r) => r.fit).sort((p, q) => p - q);
  const brk = [0.2, 0.4, 0.6, 0.8].map((f) => fits[Math.floor(f * (fits.length - 1))] || 0);
  ZONE_BREAKS = brk;
  const bandOf = (f) => f < brk[0] ? 0 : f < brk[1] ? 1 : f < brk[2] ? 2 : f < brk[3] ? 3 : 4;
  const rgb = RAMP.map((n) => {
    const c = css(n).trim();
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  });

  for (let fy = 0; fy < fh; fy++) {
    const py = fy * SC + SC / 2;
    const by0 = (py / BK) | 0;
    for (let fx = 0; fx < fw; fx++) {
      const px = fx * SC + SC / 2;
      const bx0 = (px / BK) | 0;
      let best = null, bd = Infinity;
      // widen the ring until something is found; empty country is far from anywhere
      for (let ring = 0; ring <= 6 && !best; ring++) {
        for (let by = by0 - ring; by <= by0 + ring; by++) {
          if (by < 0 || by >= bh) continue;
          for (let bx = bx0 - ring; bx <= bx0 + ring; bx++) {
            if (bx < 0 || bx >= bw) continue;
            if (ring && Math.abs(by - by0) !== ring && Math.abs(bx - bx0) !== ring) continue;
            const cell = buckets[by * bw + bx];
            if (!cell) continue;
            for (const r of cell) {
              const dx = r.p.x * k - px, dy = r.p.y * k - py;
              const dd = dx * dx + dy * dy;
              if (dd < bd) { bd = dd; best = r; }
            }
          }
        }
        if (best && ring > 0) break;
      }
      const o = (fy * fw + fx) * 4;
      if (!best) { d[o + 3] = 0; continue; }
      const c = rgb[bandOf(best.fit)];
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  _fieldCache = { key, canvas: off };
  return off;
}

function drawMap() {
  // On a phone the sheet is tall and the country is wide, so fitting the map to the
  // WIDTH shrank it to a 243px strip. Fit it to the available HEIGHT instead and let
  // it pan sideways; a map you can pan is normal, a map too small to read is not.
  const wrap = cvs.parentElement;
  let W;
  if (MOBILE.matches) {
    const avail = Math.max(240, Math.min(innerHeight * 0.78, innerHeight - 210));
    W = Math.round(avail * (1000 / MAPGEO.height));
    cvs.style.width = W + 'px';
  } else {
    cvs.style.width = '100%';
    W = Math.round(cvs.getBoundingClientRect().width) || 800;
  }
  const H = Math.round(W * (MAPGEO.height/1000));
  const dpr = window.devicePixelRatio || 1;
  cvs.width = W*dpr; cvs.height = H*dpr; cvs.style.height = H+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
  const k = W/1000;
  ctx.lineJoin = 'round';

  // 1. clip to the country, so the field stops at the coastline
  ctx.save();
  ctx.beginPath();
  for (const rings of Object.values(MAPGEO.prov)) {
    for (const rg of rings) {
      rg.forEach(([x,y],i) => i ? ctx.lineTo(x*k,y*k) : ctx.moveTo(x*k,y*k));
      ctx.closePath();
    }
  }
  ctx.clip();

  // 2. flood it with zone bands
  const field = zoneField(W, H, k);
  ctx.imageSmoothingEnabled = false;             // hard printed edges, not a gradient
  ctx.drawImage(field, 0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.restore();

  // 3. state and province lines, cut back into the flood in the ground ink
  ctx.strokeStyle = css('--ink');
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.5;
  for (const rings of Object.values(MAPGEO.prov)) {
    for (const rg of rings) {
      ctx.beginPath();
      rg.forEach(([x,y],i) => i ? ctx.lineTo(x*k,y*k) : ctx.moveTo(x*k,y*k));
      ctx.closePath(); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 4. only the top matches get a mark. The field already says where is good.
  const small = MOBILE.matches;
  const NTOP = small ? 5 : 10;
  const topRecs = ranked.filter((r) => !r.excluded).slice(0, NTOP);
  pts = [];
  for (const r of ranked) pts.push({ x: r.p.x*k, y: r.p.y*k, r: small ? 7 : 6, rec: r });
  for (const r of topRecs.slice().reverse()) {
    const x = r.p.x*k, y = r.p.y*k;
    ctx.beginPath(); ctx.arc(x, y, small ? 5 : 6, 0, 6.284);
    ctx.fillStyle = css('--stock'); ctx.fill();
    ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2.5; ctx.stroke();
  }

  const top = topRecs;
  ctx.font = `700 ${Math.max(11, k*13)}px 'Radio Canada', sans-serif`;
  ctx.textBaseline = 'middle';
  const placed = [];
  const hits = (a) => placed.some((b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y);
  for (const r of top) {
    const x = r.p.x*k, y = r.p.y*k, t = r.p.name;
    const w = ctx.measureText(t).width, h = 13;
    let put = null;
    for (const [dx, dy] of [[10, 0], [-10 - w, 0], [0, -15], [0, 15], [10, -15], [-10 - w, 15]]) {
      const box = { x: x + dx, y: y + dy - h / 2, w, h };
      if (box.x < 3 || box.x + w > W - 3 || box.y < 3 || box.y + h > H - 3) continue;
      if (hits(box)) continue;
      put = box; break;
    }
    if (!put) continue;
    placed.push(put);
    // a label on a flooded map needs its own stock behind it or it is unreadable
    ctx.fillStyle = css('--stock');
    ctx.fillRect(put.x - 4, put.y - 2, w + 8, h + 5);
    ctx.fillStyle = css('--on-stock');
    ctx.fillText(t, put.x, put.y + h / 2 + 1);
  }
}

function ribbon(el, p) {
  const w = el.clientWidth || 300, h = 42, dpr = window.devicePixelRatio || 1;
  el.width = w*dpr; el.height = h*dpr;
  const c = el.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0); c.clearRect(0,0,w,h);
  const t = []; for (let m=1; m<=12; m++) t.push(cv(p,'tmean',String(m)));
  if (t.some((x) => x == null)) return;
  const lo = -30, hi = 26, bw = w/12, zero = h - ((0-lo)/(hi-lo))*h;
  c.strokeStyle = css('--rule-2'); c.lineWidth = 1;
  c.beginPath(); c.moveTo(0,zero); c.lineTo(w,zero); c.stroke();
  t.forEach((v,i) => {
    const y = h - ((v-lo)/(hi-lo))*h;
    c.fillStyle = v < 0 ? css('--cool') : css('--warm');   // opposed states, opposed temperature
    c.fillRect(i*bw+1.5, Math.min(y,zero), bw-3, Math.abs(zero-y));
  });
  c.font = `9px 'Radio Canada', sans-serif`; c.fillStyle = css('--on-ink-3');
  t.forEach((v,i) => c.fillText(M[i], i*bw+bw/2-3, h-1));
}

/* ---------- the share card ----------
   A quiz result spreads as an IMAGE, not a link: people screenshot it into a group
   chat. A link cannot carry a rich preview here either, because the whole answer
   lives in the URL hash and a hash fragment is never sent to a server, so GitHub
   Pages can never render a per-result preview image. So the app draws the card
   itself and hands over a real file.

   The map is the point. Any quiz can print a name in big type; almost none can show
   you WHERE on a real projection, drawn from the same geometry as the app. That is
   the bit that makes the screenshot unmistakably this and not a personality test. */
const CARD_W = 1080, CARD_H = 1350;   // 4:5, the tallest a feed will show uncropped

/* Doug, Tuesday 15 December 2026, on Boischatel: "Where the hell is that? I thought I
   knew most towns." Say which big city it sits near, from the routed drive time. */
/* Doug, Tuesday 15 December 2026: "answer the questions in a way that would force
   Goderich (so your mom could influence more)". Pick the town, and a search fills in
   topics and answers that make it come out on top. Every answer is a real answer the
   quiz could have been given, so the result page, Change buttons and link all work.
   Tested on 100 random Canadian towns: 88 reach #1, the rest are near-twins at #2-5. */
let steerTo = -1, steerRank = 0, FORCE = null;
const townKey = (p) => `${p.name}, ${p.prov}`;
const townOptions = () => DATA.map((p) => `<option value="${esc(townKey(p))}">`).join('');
function findTown(v) {
  v = String(v || '').trim().toLowerCase(); if (!v) return -1;
  let i = DATA.findIndex((p) => townKey(p).toLowerCase() === v);
  if (i < 0) i = DATA.findIndex((p) => p.name.toLowerCase() === v);
  if (i < 0) i = DATA.findIndex((p) => p.name.toLowerCase().startsWith(v));
  return i;
}
function forceTo(ti) {
  if (!FORCE) {   // every answer's score for every place, worked out once
    const ids = [...new Set(TOPICS.flatMap((t) => t.qs))], V = {}, S = {}, H = {};
    for (const id of ids) { const q = Q.find((x) => x.id === id);
      let a = q.kind === 'opts' ? q.opts.map((o) => o[0]) : q.kind === 'flag' ? ['skip', 'nice', 'must']
        : PRESETS[id] ? PRESETS[id].map((p) => p[0])
        : [...Array(7)].map((_, i) => q.min + Math.round(i * (q.max - q.min) / 6 / q.step) * q.step);
      if (!a.includes(q.def)) a.push(q.def);
      V[id] = a; S[id] = {}; H[id] = {};
      for (const v of a) { const vv = q.kind === 'flag' ? 'nice' : v;
        S[id][v] = DATA.map((p) => q.score(p, vv));
        H[id][v] = q.hard ? DATA.map((p) => !!q.hard(p, vv)) : null; } }
    FORCE = { V, S, H };
  }
  const { V, S, H } = FORCE, N = DATA.length;
  const margin = () => {
    const ws = picks.map((id) => [id, wOf(id)]).filter((x) => x[1] > 0);
    let best = -1, mine = -1;
    for (let i = 0; i < N; i++) {
      let num = 0, den = 0, ex = false;
      for (const [id, w] of ws) { const v = state[id], h = H[id][v]; if (h && h[i]) ex = true;
        const s = S[id][v][i]; num += w * Math.pow(s == null ? MISS_S : s, P_MEAN); den += w; }
      const f = ex ? -1 : den ? Math.pow(num / den, 1 / P_MEAN) * 100 : 0;
      if (i === ti) mine = f; else if (f > best) best = f;
    }
    return mine < 0 ? -999 : mine - best;
  };
  const ascend = (qs, passes) => { let m = margin();
    for (let k = 0; k < passes; k++) for (const id of qs) { let bv = state[id];
      for (const v of V[id]) { state[id] = v; const mm = margin(); if (mm > m) { m = mm; bv = v; } }
      state[id] = bv; }
    return m; };
  Q.forEach((q) => { state[q.id] = q.def; }); picks = [];
  const used = [];
  for (let k = 0; k < MAX_PICKS; k++) {
    let best = null;
    for (const t of TOPICS) { if (used.includes(t)) continue;
      const sp = picks.slice(), ss = Object.assign({}, state);
      picks.push(...t.qs); const m = ascend(t.qs, 1);
      if (!best || m > best.m) best = { t, m, st: Object.assign({}, state) };
      picks = sp; Object.assign(state, ss); }
    used.push(best.t); picks.push(...best.t.qs); Object.assign(state, best.st);
  }
  ascend(picks, 2);
  const live = scoreAll().filter((x) => !x.excluded);
  return live.findIndex((x) => x.p === DATA[ti]) + 1;
}
/* Doug, Friday 18 December 2026: "is there anyway to add a link for the town chosen?
   ... you belong in Boischatel QC and I don't know anything about it". Wikipedia's
   search jumps straight to the article on an exact "Town, Province" title; Maps shows it. */
const PROV_NAME = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut',
  ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon',
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky',
  LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
// towns whose plain "Town, Province" title is a disambiguation page or has no article
const WIKI = { 'Bedford, QC': 'Bedford, Quebec (city)', 'Valcourt, QC': 'Valcourt (town)',
  'Notre-Dame-du-Bon-Conseil, QC': 'Notre-Dame-du-Bon-Conseil, Quebec (village)',
  'Greater Sudbury / Grand Sudbury, ON': 'Greater Sudbury',
  'Langley (City), BC': 'Langley, British Columbia (city)',
  'Langley (District), BC': 'Langley, British Columbia (district municipality)',
  'North Vancouver (City), BC': 'North Vancouver (city)',
  'North Vancouver (District), BC': 'North Vancouver (district municipality)',
  // US, matched by coordinates; @lat splits two places with one name in one state
  "Agawam Town, MA": "Agawam, Massachusetts",
  "Alum Rock, CA": "Alum Rock (CDP), California",
  "Amherst Town, MA": "Amherst, Massachusetts",
  "Braintree Town, MA": "Braintree, Massachusetts",
  "Bridgewater Town, MA": "Bridgewater, Massachusetts",
  "Brighton, NY": "Brighton, Monroe County, New York",
  "Bull Run, VA": "Bull Run, Prince William County, Virginia",
  "Cherry Hill, VA": "Cherry Hill, Prince William County, Virginia",
  "Cold Springs, NV": "Cold Springs, Washoe County, Nevada",
  "East Lake, FL": "East Lake, Pinellas County, Florida",
  "Edgewater, FL": "Edgewater, Volusia County, Florida",
  "El Sobrante, CA@33.9": "El Sobrante, Riverside County, California",
  "El Sobrante, CA@38.0": "El Sobrante, Contra Costa County, California",
  "Fair Oaks, VA": "Fair Oaks, Fairfax County, Virginia",
  "Fairwood, WA@47.4": "Fairwood, King County, Washington",
  "Fairwood, WA@47.8": "Fairwood, Spokane County, Washington",
  "Franklin, WI": "Franklin, Milwaukee County, Wisconsin",
  "Freehold, NJ": "Freehold Borough, New Jersey",
  "Fulton, NY": "Fulton, Oswego County, New York",
  "Georgetown, GA": "Georgetown, Chatham County, Georgia",
  "Harrison, WI": "Harrison (village), Wisconsin",
  "Highland, IN": "Highland, Lake County, Indiana",
  "Hillcrest, CA": "Hillcrest, Kern County, California",
  "Kailua, HI@19.6": "Kailua-Kona, Hawaii",
  "Kailua, HI@21.4": "Kailua, Honolulu County, Hawaii",
  "Kaneohe Base, HI": "Marine Corps Base Hawaii",
  "Lake Butler, FL": "Lake Butler, Orange County, Florida",
  "Lisbon, WI": "Lisbon, Waukesha County, Wisconsin",
  "Live Oak, CA": "Live Oak, Santa Cruz County, California",
  "Midway, FL": "Midway, Santa Rosa County, Florida",
  "Mountain Park, GA": "Mountain Park, Gwinnett County, Georgia",
  "North Attleborough Town, MA": "North Attleborough, Massachusetts",
  "Pine Ridge, FL": "Pine Ridge, Citrus County, Florida",
  "Randolph Town, MA": "Randolph, Massachusetts",
  "Rose Hill, VA": "Rose Hill, Fairfax County, Virginia",
  "Rutland, VT": "Rutland (city), Vermont",
  "Salisbury, NY": "Salisbury, Nassau County, New York",
  "Shiloh, OH": "Shiloh, Montgomery County, Ohio",
  "Spring Valley, CA": "Spring Valley, San Diego County, California",
  "Sweetwater, FL": "Sweetwater, Miami-Dade County, Florida",
  "Town of Pecos, TX": "Pecos, Texas",
  "University, FL@28.1": "University, Hillsborough County, Florida",
  "University, FL@28.6": "University, Orange County, Florida",
  "Whitehall, PA": "Whitehall, Allegheny County, Pennsylvania",
  "Woodbury, NY": "Woodbury, Orange County, New York",
  "Woodlawn, MD": "Woodlawn, Baltimore County, Maryland",
  "Woodlawn, VA": "Woodlawn, Fairfax County, Virginia" };
function townLinks(p) {
  const nm = p.name.replace(/\s*\([^)]*\)\s*$/, ''), full = `${nm}, ${PROV_NAME[p.prov] || p.prov}`;
  const wiki = `https://en.wikipedia.org/wiki/Special:Search?go=Go&search=${encodeURIComponent(WIKI[`${p.name}, ${p.prov}@${(+p.lat).toFixed(1)}`] || WIKI[`${p.name}, ${p.prov}`] || full)}`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(full)}`;
  return `<p class="v-learn"><a href="${wiki}" target="_blank" rel="noopener"><span aria-hidden="true">\ud83d\udcd6</span>About ${esc(nm)}</a><a
    href="${maps}" target="_blank" rel="noopener"><span aria-hidden="true">\ud83d\uddfa\ufe0f</span>Map</a></p>`;
}
/* Roham, Saturday 19 December 2026: show how much each pick counted, so the
   weighting is on screen instead of taken on trust. Same numbers wOf() scores with. */
function weightBars() {
  const tot = picks.reduce((a, id) => a + wOf(id), 0); if (!tot) return '';
  const rows = DEEP
    ? pickedTopics().map((t) => { const ids = picks.filter((x) => topicOf(x) === t);
        const w = ids.reduce((a, id) => a + wOf(id), 0);
        const kept = ids.filter((id) => wOf(id) > 0).map((id) => (Q.find((q) => q.id === id) || {}).label);
        const must = ids.filter((id) => state[id] === 'must').map((id) => (Q.find((q) => q.id === id) || {}).label);
        return { label: t.label, w, note: kept.length === 1 && kept[0] === t.label && !must.length ? '' : kept.length ? listify(kept) + (must.length ? ` (must: ${listify(must)})` : '') : 'all skipped' }; })
    : picks.map((id) => ({ label: (Q.find((q) => q.id === id) || {}).label, w: wOf(id), note: '' }));
  return `<div class="wbars">${rows.map((r, i) => { const pc = Math.round(r.w / tot * 100);
    return `<div class="wb"><span class="wb-k"><span class="q-rank">${i + 1}</span>${esc(r.label)}</span>
      <span class="wb-p">${pc}%</span><span class="wb-bar"><i style="width:${pc}%"></i></span>
      ${r.note ? `<span class="wb-n">${esc(r.note)}</span>` : ''}</div>`; }).join('')}</div>`;
}
function whereLine(p) {
  const d = p.prox ? p.prox.drive_min_to_big_city : null, c = p.prox ? p.prox.nearest_big_city : null;
  if (d == null || !c || d === 0) return '';
  if (d < 90) return `${Math.max(5, Math.round(d / 5) * 5)} min from ${c}`;
  const h = Math.floor(d / 60), m = Math.round((d % 60) / 15) * 15;
  return d < 600 ? `${m === 60 ? h + 1 : h} h${m && m < 60 ? ` ${m} min` : ''} from ${c}` : `${Math.round(d / 60)} h from ${c}`;
}
async function drawCard() {
  const r = ranked.find((x) => !x.excluded);
  if (!r) return null;
  const p = r.p;
  try { await document.fonts.ready; } catch (e) {}   // never draw in a fallback face

  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const x = c.getContext('2d');
  const INK = css('--ink'), STOCK = css('--stock'), SIGNAL = css('--signal');
  const ONSTOCK = css('--on-stock'), ONSTOCK2 = css('--on-stock-2'), ONSTOCK3 = css('--on-stock-3');
  const ONINK = css('--on-ink'), ONINK2 = css('--on-ink-2'), ONINK3 = css('--on-ink-3');

  x.fillStyle = INK; x.fillRect(0, 0, CARD_W, CARD_H);
  const M = 72;
  x.fillStyle = SIGNAL; x.fillRect(0, 0, CARD_W, 14);

  x.textBaseline = 'alphabetic';
  x.fillStyle = SIGNAL;
  x.font = "700 26px 'Radio Canada', sans-serif";
  x.fillText('WHERE U BELONG', M, 116);

  x.fillStyle = ONINK2;
  x.font = "400 40px 'Radio Canada', sans-serif";
  x.fillText(guessBy && guessFor ? `${guessBy} thinks U belong in` : guessFor ? `${guessFor} belongs in`
    : shared ? 'They belong in' : 'You belong in', M, 200);

  // The name shrinks to fit rather than clipping, and the budget has to reserve the
  // province code AND the score plate. Budgeting for the plate alone let "Cape
  // Breton" push its NS straight under the 88.
  // No score on the card. A fit number invites an argument about the method
  // instead of about the place, and the card's job is a claim about YOU, not a
  // scorecard. The score stays on the result screen where the reasoning is.
  x.font = "700 54px 'Radio Canada', sans-serif";
  const pvW = x.measureText(p.prov).width;
  const maxW = CARD_W - M * 2 - pvW - 28;
  const NAME = p.name.replace(/\s*\([^)]*\)\s*$/, '').toUpperCase();
  let size = 132;
  do { x.font = `700 condensed ${size}px 'Radio Canada', sans-serif`; size -= 4; }
  while (x.measureText(NAME).width > maxW && size > 40);
  x.fillStyle = ONINK;   // text on the card ground, so it follows the ground, not the panel
  x.fillText(NAME, M, 322);
  const nameW = x.measureText(NAME).width;
  x.fillStyle = SIGNAL;
  x.font = "700 54px 'Radio Canada', sans-serif";
  x.fillText(p.prov, M + nameW + 20, 322);
  if (whereLine(p)) { x.fillStyle = ONINK2; x.font = "400 32px 'Radio Canada', sans-serif"; x.fillText(whereLine(p), M, 372); }

  // The map, from the same geometry the app draws. Height is CAPPED and the width
  // follows, because the two countries have very different aspect ratios: the US
  // sheet is wide and Canada's is nearly square, and a fixed width let the US map
  // run long enough to push the rows under the footer.
  const FOOT = 150, ROWS_TOP_GAP = 74;
  const mapY = 404, MAP_MAX_H = 400;
  const k = Math.min((CARD_W - M * 2) / 1000, MAP_MAX_H / MAPGEO.height);
  const mapW = 1000 * k, mapH = MAPGEO.height * k;
  const mapX = (CARD_W - mapW) / 2;               // centred, whatever the country
  x.save();
  // CLIP to the map box. The Canadian sheet is fitted to the inhabited band on
  // purpose, so the arctic islands run to y = -184 and bleed off the top edge the
  // way they do on a real map series. The app's canvas clips that; without the same
  // clip here the arctic painted straight over the province code in the headline.
  x.beginPath(); x.rect(mapX, mapY, mapW, mapH); x.clip();
  x.translate(mapX, mapY); x.lineJoin = 'round';
  // Clip to the COUNTRY as well, exactly as drawMap does. Clipping to the bounding
  // rectangle alone painted open ocean in fit colours: the Arctic came out solid
  // indigo and the Atlantic solid orange, which is both ugly and a claim about
  // water nobody measured.
  x.beginPath();
  for (const rings of Object.values(MAPGEO.prov)) {
    for (const rg of rings) {
      rg.forEach(([px, py], i) => i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k));
      x.closePath();
    }
  }
  x.clip();
  for (const rings of Object.values(MAPGEO.prov)) {
    for (const rg of rings) {
      x.beginPath();
      rg.forEach(([px, py], i) => i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k));
      x.closePath();
      x.fillStyle = css('--ink-2'); x.fill();
    }
  }
  // the same zone flood the app draws, so the card is the map not a legend of it
  const fieldC = zoneField(Math.round(mapW), Math.round(mapH), k);
  x.imageSmoothingEnabled = false;
  x.drawImage(fieldC, 0, 0, mapW, mapH);
  x.imageSmoothingEnabled = true;
  x.strokeStyle = INK; x.lineWidth = 1.4; x.globalAlpha = 0.55;
  for (const rings of Object.values(MAPGEO.prov)) {
    for (const rg of rings) {
      x.beginPath();
      rg.forEach(([px, py], i) => i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k));
      x.closePath(); x.stroke();
    }
  }
  x.globalAlpha = 1;
  x.beginPath(); x.arc(p.x * k, p.y * k, 17, 0, 6.284);
  x.fillStyle = ONINK; x.fill();
  x.strokeStyle = INK; x.lineWidth = 5; x.stroke();
  x.restore();

  // what you asked for, and what it actually is there. Spacing is computed from
  // what is left rather than assumed, so five picks cannot run into the footer.
  const n = Math.min(picks.length, 5);
  let y = mapY + mapH + ROWS_TOP_GAP;
  x.fillStyle = SIGNAL;
  x.font = "700 26px 'Radio Canada', sans-serif";
  x.fillText('WHAT YOU ASKED FOR', M, y);
  y += 20;
  const step = n ? Math.min(62, (CARD_H - FOOT - y) / n) : 0;
  for (let i = 0; i < n; i++) {
    const q = Q.find((z) => z.id === picks[i]), v = q.show(p);
    y += step;
    x.fillStyle = css('--hot'); x.fillRect(M, y - 30, 34, 34);
    x.fillStyle = '#fff'; x.font = "700 22px 'Radio Canada', sans-serif";
    x.fillText(String(i + 1), M + 11, y - 6);
    x.fillStyle = ONINK; x.font = "700 34px 'Radio Canada', sans-serif";
    x.fillText(q.label, M + 52, y);
    if (v) {
      x.fillStyle = ONINK2; x.font = "400 34px 'Radio Canada', sans-serif";
      const t = v[0] + v[1];
      x.fillText(t, CARD_W - M - x.measureText(t).width, y);
    }
    x.strokeStyle = css('--rule'); x.lineWidth = 1;
    x.beginPath(); x.moveTo(M, y + 20); x.lineTo(CARD_W - M, y + 20); x.stroke();
  }

  // The tradeoff, never collapsed. A result with no stated cost is a horoscope.
  const giveUp = r.bad && r.bad.s < 0.45 ? SHORT[r.bad.id] : null;
  if (giveUp) {
    x.fillStyle = SIGNAL;
    x.font = "400 30px 'Radio Canada', sans-serif";
    x.fillText(`What you give up: ${giveUp}.`, M, CARD_H - 136);
  }
  x.fillStyle = ONINK3;
  x.font = "400 28px 'Radio Canada', sans-serif";
  x.fillText(`${DATA.length.toLocaleString()} places in ${CFG.country}, ranked on real data`, M, CARD_H - 92);
  x.fillStyle = ONINK2;
  x.font = "700 28px 'Radio Canada', sans-serif";
  x.fillText(SHARE_HOST, M, CARD_H - 48);
  return c;
}
const SHARE_HOST = location.host + location.pathname.replace(/index\.html$/, '');

/* A phone can hand a file to the system share sheet; a desktop cannot, and gets
   the clipboard instead. Decided once, and the button says which, because
   "Save the picture" promised a file and delivered a Save As dialog. */
const CAN_SHARE_FILES = !!(navigator.canShare && navigator.canShare(
  { files: [new File([new Uint8Array(1)], 'p.png', { type: 'image/png' })] }));
const SHARE_LABEL = CAN_SHARE_FILES ? 'Send the picture' : 'Copy the picture';

/* The picture IS the product - the job is getting it into a chat. A download
   interrupts that with a filename and a folder picker and then leaves the thing
   in Downloads to go and find. Share sheet on a phone, clipboard on a desktop,
   and if both are refused, the card on screen to long-press. No save dialog on
   any path. */
function shareCard() {
  const btn = $('#sharecard');
  const say = (t) => { if (!btn) return; btn.textContent = t;
    setTimeout(() => { btn.textContent = SHARE_LABEL; }, 2600); };

  // The blob is requested but NOT awaited before asking for the clipboard:
  // Safari only honours a write requested inside the click that caused it, and
  // awaiting the canvas first spends the gesture. ClipboardItem takes the promise.
  const blobP = drawCard().then((c) => c && new Promise((res) => c.toBlob(res, 'image/png')));

  if (!CAN_SHARE_FILES && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blobP })])
      .then(() => say('Copied. Paste it anywhere.'))
      .catch(() => blobP.then(showCardSheet));
    return;
  }
  blobP.then(async (blob) => {
    if (!blob) return;
    const top = ranked.find((r) => !r.excluded);
    const file = new File([blob], 'where-u-belong.png', { type: 'image/png' });
    const text = guessFor
      ? `${guessFor}, ${guessBy ? `${guessBy} thinks U belong` : 'I think you belong'} in ${top.p.name}, ${top.p.prov}. Am I right?`
      : `Apparently I belong in ${top.p.name}, ${top.p.prov}. Where do you belong?`;
    if (CAN_SHARE_FILES) {
      // Doug, Wednesday 16 December 2026: his guess arrived as a picture and text with no
      // link, so it could not be opened. The link rides in the text; url is dropped by
      // most share targets when files are attached.
      try { await navigator.share({ files: [file], text: `${text} ${location.href}`, title: 'Where U Belong' }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    showCardSheet(blob);
  });
}

// Last resort, and still not a dialog: the card on screen, theirs to take.
function showCardSheet(blob) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  $('#sheetBody').innerHTML =
    `<img class="card-img" src="${url}" alt="Your result as a picture" width="1080" height="1350">
     <p class="card-hint">Press and hold, or right-click, to save it.</p>`;
  const sh = $('#sheet'); sh.hidden = false;
  if (!history.state || !history.state.sheet)
    history.pushState({ sheet: true }, '', location.href);
  document.body.style.overflow = 'hidden';
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- render ---------- */
function verdict() {
  const r = ranked.find((x) => !x.excluded);
  const host = $('#verdict');
  const steerMiss = steerTo >= 0 && steerRank > 1 && guessFor && !shared
    ? `<p class="v-steer">${esc(DATA[steerTo].name)} came out #${steerRank} on the closest answers we could find. It\u2019s nearly a tie with the towns above it.</p>` : '';
  if (!r) { host.innerHTML = `<p class="empty">Nothing clears your dealbreakers. Loosen one.</p>`; return; }
  // every pick set to skip: there is nothing to rank on, so say that instead of a 0-point town
  if (!picks.some((id) => wOf(id) > 0)) { host.innerHTML = `<p class="empty">Everything you picked is set to skip,
    so there\u2019s nothing to rank on. Go back and choose at least one thing you want.</p>
    <div class="v-foot"><button class="v-again" id="vagain">Start over</button></div>`; return; }
  const p = r.p, L = p.lived || {};
  const reasons = r.good.map((g) => SHORT[g.id]).filter(Boolean);
  const against = r.bad && r.bad.s < 0.45 ? SHORT[r.bad.id] : null;
  const cf = confusion(r, ranked);
  const runners = ranked.filter((x)=>!x.excluded).slice(1,4);
  // a low top score means the answers contradict each other. name the two that fight.
  const live = ranked.filter((x) => !x.excluded).length;
  const cut = ranked.length - live;
  /* Doug ranked the commute first and got a town scoring 41 out of 100 on it,
     with nothing on screen saying so. The note below existed but was gated on
     the OVERALL fit being under 62, and a place can score 79 overall while
     completely failing the one thing you put first - the other four picks carry
     it. Gate on the pick instead: if what you ranked first or second is what
     gave way, that is the sentence the reader needs, whatever the total says.
     "The order you tap is the weighting" has to include admitting when the
     country cannot honour it. */
  let gaveWay = null;
  for (const id of picks.slice(0, 2)) {
    const part = r.parts.find((x) => x.id === id);
    if (part && part.s < 0.45) {
      gaveWay = { q: Q.find((q) => q.id === id), s: part.s, rank: picks.indexOf(id) };
      break;
    }
  }

  let conflict = null;
  if (!gaveWay && r.fit < 62) {
    const worst = r.parts.filter((x) => x.s < 0.4).sort((a,b) => a.s - b.s).slice(0,2);
    const Qof = (id) => Q.find((q) => q.id === id);
    if (worst.length === 2) {
      const a = Qof(worst[0].id), b = Qof(worst[1].id);
      conflict = `Nowhere in ${CFG.country} is both <b>${lc(said(a))}</b> (${lc(a.label)})
        and <b>${lc(said(b))}</b> (${lc(b.label)}). ${p.name} is the closest compromise.`;
    } else if (worst.length === 1) {
      const a = Qof(worst[0].id);
      conflict = `Nowhere that fits the rest of your answers is also <b>${lc(said(a))}</b>
        (${lc(a.label)}). That is the one giving way.`;
    }
  }
  /* The point of ranking 710 places rather than the famous 30 is that the answer
     can be somewhere you have never heard of. Find the best-scoring small place
     that is not already in the top three, and say so out loud. */
  const wild = ranked.find((x) => !x.excluded && x !== r
    && ranked.filter((y) => !y.excluded).indexOf(x) > 2
    && (x.p.pop || 0) < 30000 && x.fit > r.fit - 12);

  const cutMsg = cut > ranked.length * 0.5
    ? `Your dealbreakers rule out ${cut} of ${ranked.length} places.` : null;

  /* Your five answers, each with what this place actually scored on it, and a link
     back to change it. This is the GOV.UK check-answers pattern: it is the "why",
     the decomposition and the edit affordance in one boring, legible component.
     It is deliberately NOT hidden behind a click - the whole argument for the
     result screen is that the reasoning arrives without being asked for.
     `show` returns what the compact table needs, where the column header does the
     labelling, so the value is often a bare number with no unit. "Marinette is 102"
     says nothing and Doug read exactly that, so a question with a value that cannot
     carry the sentence on its own supplies `sent`: the whole predicate, verb and
     unit included, because half of these want "has" or "costs", not "is". */
  const rows = picks.filter((id) => wOf(id) > 0).map((id, i) => {   // "Don't count it" answers drop out
    const q = Q.find((x) => x.id === id);
    // the badge is the rank you gave it: in deep mode that is the topic's rank,
    // so Winter and Heat both read 1 under Weather, not 1 and 2. Only rows with
    // something to answer get a Change button.
    const rk = DEEP ? pickedTopics().indexOf(topicOf(id)) + 1 : i + 1, ai = stepOf(id);
    const sc = r.cells[id], val = q.show(p);
    const bar = sc == null ? '' :
      `<span class="ca-bar"><i style="width:${Math.round(sc*100)}%;background:${rampOf(sc*100)}"></i></span>`;
    return `<div class="ca-row">
      <span class="ca-k"><span class="q-rank">${rk}</span>${q.label}</span>
      <span class="ca-v">${((t) => t.charAt(0).toUpperCase() + t.slice(1))(said(q))}</span>
      <span class="ca-got"><span class="ca-said">${val
        ? (q.sent ? `${p.name} ${q.sent(val)}` : `${p.name} is <b>${val[0]}${val[1]}</b>`)
        : `<span class="na">not recorded here</span>`}</span>${bar}</span>
      ${ai >= 0 ? `<button class="ca-ch" data-goq="${ai}">Change</button>` : ''}
    </div>`;
  }).join('');

  /* Someone else's result (a link a friend sent, or a guess you are making for
     a friend) says "they" all the way down, not "they belong" then "gets you". */
  const other = shared ? !guessedFor : !!guessFor;
  const you = other ? 'them' : 'you', You = other ? 'They' : 'You',
        your = other ? 'their' : 'your', subj = other ? 'they' : 'you';
  host.innerHTML = `${steerMiss}<div class="v-main">
    <div class="v-hero v-card">
      ${guessedFor && shared && guessedBy ? `<p class="v-kick">${esc(guessedBy)} thinks U belong in</p>` : ''}
      <h2 class="v-name">${p.name}<span class="pv">${p.prov}</span></h2>
      <p class="v-lead"${guessedFor && shared && guessedBy ? ' hidden' : ''}>${guessedFor && shared ? 'is where somebody thinks you belong.'
        : shared ? 'is where they belong.'
        : guessFor ? `is where ${esc(guessFor)} belongs.`
        : 'is where you belong.'}</p>
      ${whereLine(p) ? `<p class="v-where">${esc(whereLine(p))}</p>` : ''}
      <p class="v-line">${reasons.length ? `It gets ${you} ${listify(reasons)}.` : `It is the closest thing to what ${subj} asked for.`}
        ${against ? `<span class="cut">${You} give up ${against}.</span>` : ''}</p>
      <p class="v-score">Fit <b class="v-num">${Math.round(r.fit)}</b> out of 100${
        r.coverage < 0.999 ? `, on the ${Math.round(r.coverage*100)}% of ${your} answers it has data for` : ''}</p>
      ${(() => {
        /* The app searches thousands of places and then shows one, which reads
           like a lookup rather than a search. Saying how close the field got
           puts the other 4,196 back on screen, and it costs nothing - the
           ranking is already computed. */
        const live = ranked.filter((x) => !x.excluded);
        const close = live.filter((x) => x.fit >= r.fit - 5).length - 1;
        return `<p class="v-rare">${close === 0
          ? `Nothing else in ${CFG.country} came within 5 points.`
          : close === 1 ? `One other place came within 5 points.`
          : `${close.toLocaleString()} other places came within 5 points.`}</p>`;
      })()}
      <canvas class="vmap" id="vmap" role="img" aria-label="Where ${esc(p.name)} is on the map"></canvas>
      ${townLinks(p)}
      <p class="v-link">Find where you belong<br><b>${esc(SHARE_HOST)}</b></p>
    </div>

    ${guessedFor && shared ? `<div class="v-guessed">
        <p>${guessedBy ? `<b>${esc(guessedBy)}</b>` : 'Somebody'} answered this <b>as you</b>. Are they right?</p>
        <button class="v-self" id="answerSelf" type="button">Answer for yourself</button>
      </div>`
      : theirs ? '' : guessFor ? `<p class="v-invite">Send it to ${esc(guessFor)}. When they answer
        for themselves, you both see how well you know them.</p>`
      : `<p class="v-invite">Send it to a friend and see where they land.</p>`}
    <div class="v-acts">
      <button class="v-big" id="share">Send to a friend</button>
      <button class="v-share" id="sharecard">${SHARE_LABEL}</button>
      <button class="v-again v-all" type="button">See all ${DATA.length}</button>
    </div>

    ${(() => {
      // The comparison band. Only ever shown once you have made the answer your
      // own, because before that "they" and "you" are the same person. The guard
      // has to be explicit: the sender's answer is snapshotted at load, so without
      // it the band appeared on arrival comparing their answer with itself.
      if (shared) return '';
      const t = resultFor(theirs); if (!t) return '';
      const ag = agreementWith(theirs);
      const same = t.p.name === p.name && t.p.prov === p.prov;
      const names = ag.shared.map((id) => SHORT[id]).filter(Boolean);
      const g = !!guessedFor;
      return `<div class="vs">
        <p class="vs-h">${g ? (same ? 'They guessed it exactly' : 'How well do they know you?')
          : same ? 'You landed in the same place' : 'You and whoever sent you this'}</p>
        ${same ? '' : `<p class="vs-row"><span>${g ? 'They guessed' : 'They belong in'}</span>
          <b>${t.p.name}<span class="pv">${t.p.prov}</span></b></p>
        <p class="vs-row"><span>You belong in</span>
          <b>${p.name}<span class="pv">${p.prov}</span></b></p>`}
        <p class="vs-agree">${g
          ? (ag.n ? `They got <b>${ag.n} of ${ag.of}</b> of your answers right${
                names.length ? ': ' + listify(names) : ''}.`
              : `They did not get a single one of your ${ag.of} answers right.`)
          : ag.n ? `You asked for the same thing on <b>${ag.n} of ${ag.of}</b>${
              names.length ? ': ' + listify(names) : ''}.`
          : `You did not agree on a single one of ${ag.of}.`}</p>
      </div>`;
    })()}

    ${runners.length ? `<p class="v-next">Also a great fit: ${runners.map((x)=>
      `<b>${x.p.name}<span class="pv">${x.p.prov}</span></b>`).join(', ')}.</p>` : ''}
    <details class="v-why" id="vwhy"${whyOpen ? ' open' : ''}><summary>See why ${p.name}</summary>
    ${gaveWay ? `<p class="v-warn">You ranked <b>${lc(SHORT[gaveWay.q.id] || gaveWay.q.label)}</b>
      ${gaveWay.rank ? 'second' : 'first'} and it is the pick that gave way: ${p.name} scores
      <b>${Math.round(gaveWay.s * 100)} out of 100</b> on it. That is as close as anything gets
      to the rest of your answers. Drop a pick to get it back.</p>` : ''}
    ${conflict || cutMsg ? `<p class="v-warn">${[cutMsg, conflict].filter(Boolean).join(' ')}</p>` : ''}
    ${cf ? `<p class="v-catch">Nearly the same on your answers: <b>${cf.others.join(', ')}</b>.
      What separates them is <b>${SHORT[cf.splitter]}</b>.</p>` : ''}
    ${L.honest_downside ? `<p class="v-catch"><b>The catch, from people who live there.</b> ${L.honest_downside}</p>` : ''}
    ${wild ? `<p class="v-wild"><b>One you were probably not thinking of.</b>
      <span class="v-wn">${wild.p.name}<span class="pv">${wild.p.prov}</span></span>
      population ${fmtNum(wild.p.pop)}, and it scores ${Math.round(wild.fit)} on the same answers.</p>` : ''}

    <div class="checkans">
      <p class="ca-head">Why, answer by answer</p>
      ${rows}
    </div>
    <div class="v-how"><span class="vh-t">How this was scored</span>
      ${weightBars()}
      <ul>
        ${DEEP && pickedTopics().length > 1 ? `<li><b>${pickedTopics()[0].label}</b> counted most.
          You tapped it first. Each topic's weight is split across its questions.</li>`
        : !DEEP && picks.length > 1 ? `<li><b>${Q.find((q) => q.id === picks[0]).label}</b> counted most.
          You tapped it first.</li>` : '<li>Only what you picked counted.</li>'}
        <li>Nothing is guessed. A missing number lowers the score.</li>
      </ul></div>
    <p class="v-prov">${CFG.prov_line} Nothing here is a recommendation, and where a number
      is missing it is dropped rather than guessed at.</p>
    </details>
    <div class="v-foot"><button class="v-again" id="vagain">Start over</button></div>
    </div>`;
}

function cellHTML(q, r) {
  const v = q.show(r.p);
  if (!v) return `<span class="cell"><span class="na">${NA}</span></span>`;
  const s = r.cells[q.id];
  const lit = s != null && wOf(q.id);
  const tint = lit ? `background:${rampOf(s*100)};color:${inkOn(s*100)}` : '';
  const ut = lit ? ` style="color:${unitOn(s*100)}"` : '';
  return `<span class="cell" style="${tint}"><span class="v">${v[0]}</span><span class="u"${ut}>${v[1]}</span></span>`;
}

function detailHTML(r) {
  const p = r.p, L = p.lived || {}, st = (p.stations_used||{}).tmean;
  const row = (k,v,u) => `<div class="drow"><span>${k}</span><b>${v}${u?`<span class="u"> ${u}</span>`:''}</b></div>`;
  const s = (el,m) => { const x = cv(p,el,m); return x == null ? NA : Math.round(x); };
  const sT = (m) => { const x = cv(p,'tmean',m); return x == null ? NA : US_F ? tF(x) : Math.round(x); };
  const quotes = (L.quotes||[]).slice(0,2).map((q) =>
    `<p class="quote">“${q.quote}”<cite><a href="${q.source_url}" target="_blank" rel="noopener">${
      new URL(q.source_url).hostname.replace('www.','')}</a></cite></p>`).join('');
  const sent = L.sentiment ? Object.entries(L.sentiment).map(([k,v]) => `<div class="sr">
      <span class="sk">${k}</span><span class="st"><i style="${v<0?`right:50%;width:${Math.abs(v)/2*50}%`
      :`left:50%;width:${v/2*50}%`};background:${v<0?css('--warm'):css('--cool')}"></i></span>
      <span class="sv">${v>0?'+':''}${v.toFixed(1)}</span></div>`).join('') : '';
  return `<div class="dwrap"><div class="dgrid">
    <div>
      <p class="dh">Climate</p>
      <canvas class="ribbon" data-rib></canvas>
      <div class="rib-k"><span>Mean monthly temperature</span><span>${sT('1')}° to ${sT('7')}°</span></div>
      ${row('Snow', s('snow'), 'cm/yr')}
      ${row('Precipitation', s('precip'), 'mm/yr')}
      ${row('Sun', s('sun'), 'h/yr')}
      ${row('Days below -20', s('days_lt_m20'), '')}
      ${row('Wildfire smoke', p.smoke ? p.smoke.mean_ugm3.toFixed(2) : NA, 'µg/m³')}
      <p class="prov-note">${st ? `From <em>${st.name}</em>, ${st.km}km away${
        st.delev != null ? `, ${st.delev}m difference in elevation` : ''}. ${
        st.code === 'COMPUTED' ? st.note + '.' : CFG.sources.climate + '.'}`
        : 'No station close enough. These are blank, not estimated.'}</p>
    </div>
    <div>
      <p class="dh">The place</p>
      ${row(p.pop_year === 2025 ? 'People (2025 estimate)' : 'People', fmtNum(p.pop), '')}
      ${row('Home, average value', p.cost && p.cost.home_price ? '$'+fmtNum(p.cost.home_price) : NA, '')}
      ${row('Rent and utilities', p.cost && p.cost.rent_2br ? '$'+Math.round(p.cost.rent_2br) : NA, '/mo')}
      ${row('Median household income', p.cost && p.cost.median_hh_income ? '$'+fmtNum(p.cost.median_hh_income) : NA, '')}
      ${row('Unemployment', p.cost && p.cost.unemployment != null ? p.cost.unemployment : NA, '%')}
      ${row('Nearest city over 300k', p.prox ? p.prox.nearest_big_city : NA,
        p.prox && p.prox.drive_min_to_big_city != null ? `${Math.round(p.prox.drive_min_to_big_city)}min` : '')}
      ${row(CFG.riding_label, p.politics ? p.politics.riding : NA, '')}
      ${row('Lean', (p.politics && (p.politics.lean_label || p.politics.winner)) || NA, '')}
      <p class="prov-note">${p.csd ? `Census figures are for <em>${p.csd}</em>.` : ''} ${CFG.detail_note}</p>
    </div>
    <div>
      <p class="dh">What residents say</p>
      ${L.evidence_count ? `
        <div class="sent">${sent}</div>
        ${L.hated && L.hated.length ? `<p class="dh" style="margin-top:.7rem">They complain about</p>
          <ul class="pts">${L.hated.slice(0,2).map((x)=>`<li>${x}</li>`).join('')}</ul>` : ''}
        ${quotes ? `<p class="dh" style="margin-top:.7rem">In their words</p>${quotes}` : ''}
        <p class="prov-note"><em>Researched.</em> ${L.evidence_count} findings from ${L.source_count} pages.</p>`
        : `<p class="prov-note"><em>Not researched.</em> Nobody has read what residents say about
           ${p.name} yet, so this column is empty rather than guessed. ${LIVED_N} of ${DATA.length} places are done.
           This place is scored on measured data only.</p>`}
    </div>
  </div></div>`;
}

/* The plate is 129 rows by 21 columns, so a full rebuild is ~70ms. That is fine
   for a click and terrible for a slider drag, which fires per pixel. Coalesce to
   one render per frame. */
let pending = false;
function render() {
  if (pending) return;
  // requestAnimationFrame never fires in a hidden tab, so a page opened in a
  // background tab would sit blank until focused. Coalesce only when visible.
  if (document.hidden) { draw(); return; }
  pending = true;
  requestAnimationFrame(() => { pending = false; draw(); });
}
// which places to list, each carrying its TRUE rank in the full ranking. When
// searching, show every name match (not just the top slice) so "Goderich" is
// findable at rank 334 without scrolling.
function displayList() {
  if (query) {
    const q = query.toLowerCase();
    return ranked.map((r, i) => ({ r, rank: i })).filter((x) => x.r.p.name.toLowerCase().includes(q));
  }
  const shown = showAll ? ranked.length : Math.min(PLATE_N, ranked.length);
  return ranked.slice(0, shown).map((r, i) => ({ r, rank: i }));
}

function draw() {
  ranked = scoreAll();
  history.replaceState(null, '', picks.length
    ? '#' + (guessFor ? encodeURIComponent(guessFor) + (guessBy ? '*' + guessBy : '') + '~' : '') + encodeState()
    : location.pathname + location.search);   // keep ?us, or a reload of the US page lands on Canada
  // only the screen on show gets built. The table is 710 rows by 27 columns and
  // there is no reason to pay for it while someone is still picking.
  if (screen === 'result') { verdict(); drawVmap(); if (reveal) { reveal = false; countUp(); } return; }
  if (screen !== 'explore') return;
  drawExplore();
}

function drawExplore() {
  const live = ranked.filter((r) => !r.excluded);
  const list = displayList();
  $('.plate').dataset.view = exView;
  $('#total').textContent = DATA.length;
  $('#count').innerHTML = query
    ? `${list.length} match${list.length === 1 ? '' : 'es'} for “${query}”` +
      ` &nbsp;<button class="showall" id="clearsearch">clear</button>`
    : `${live.length} of ${DATA.length} clear your dealbreakers` +
      (ranked.length > PLATE_N ? ` &nbsp;<button class="showall" id="showall">${
        showAll ? 'show the top 60' : `show all ${ranked.length}`}</button>` : '');
  if (exView === 'list') { drawCards(); return; }
  if (exView === 'map')  { drawMap(); return; }
  drawTable();
}

function drawTable() {
  const list = displayList();
  const cols = Q.filter((q) => q.col);
  $('#thead').innerHTML = `<tr><th></th><th class="l">Place</th><th>Fit</th>
    ${cols.map((q) => { const h = COLHELP[q.id] || [q.label,'',''];
      return `<th${wOf(q.id) ? '' : ' style="opacity:.45"'} title="${h[0]}${h[1] ? ' ('+h[1]+')' : ''}. ${h[2]}">${q.col}</th>`; }).join('')}
    <th title="Provenance"></th></tr>`;

  $('#tbody').innerHTML = list.map(({ r, rank }) => {
    const p = r.p, key = p.name + p.prov, cf = !r.excluded ? confusion(r, ranked) : null;
    // width axis carries settlement size: a big city sets wide, a village narrow
    const wd = p.pop ? clamp(75 + (Math.log10(Math.max(p.pop,300)) - 2.5) / 4 * 25, 75, 100) : 88;
    return `<tr class="${r.excluded ? 'cut' : ''}">
      <td class="rank">${r.excluded ? '' : rank+1}</td>
      <td class="pname" style="--w:${wd.toFixed(0)}%"><button data-i="${rank}">${p.name}<span class="pv">${p.prov}</span></button></td>
      <td class="fit"><span class="b" style="background:${r.excluded ? css('--rule') : rampOf(r.fit)};color:${r.excluded ? css('--on-ink-3') : inkOn(r.fit)}">${
        r.excluded ? '—' : Math.round(r.fit)}</span></td>
      ${cols.map((q) => `<td class="${cf && cf.splitter === q.id ? 'split' : ''}">${cellHTML(q, r)}</td>`).join('')}
      <td class="prov"><i class="${p.lived ? 'full' : 'none'}" title="${
        p.lived ? 'Residents researched' : 'Not researched'}"></i></td>
    </tr>` + (selected === key ? `<tr class="detail"><td colspan="${cols.length + 4}">${detailHTML(r)}</td></tr>` : '');
  }).join('');

  const rib = $('[data-rib]');
  if (rib) { const r = ranked.find((x) => x.p.name + x.p.prov === selected); if (r) ribbon(rib, r.p); }
}

/* ---------- mobile: ranked cards + detail sheet ----------
   Each card is a place with the 2-3 stats that decided it, per the mobile
   research: a comparison table only helps at <=5 items, so 712 places on a
   phone are a ranked list, not a grid. Tapping opens the full record in a sheet. */
const MOBILE = matchMedia('(max-width: 760px)');

function drawCards() {
  const list = displayList();
  const live = ranked.filter((r) => !r.excluded).length;
  const head = `<li class="cards-head">` + (query
    ? `${list.length} match${list.length === 1 ? '' : 'es'} for “${query}” · <button class="showall" id="clearsearch">clear</button>`
    : `${live} of ${DATA.length} clear your dealbreakers` +
      (ranked.length > 80 ? ` · <button class="showall" id="showall">${showAll ? 'top 80' : 'show all'}</button>` : '')) + `</li>`;
  $('#cards').innerHTML = head + (list.length ? list.map(({ r, rank }) => {
    const p = r.p;
    // the 2-3 dimensions the user weighted most, with this place's actual value
    const chips = r.parts.slice(0, 3).map((pt) => {
      const q = Q.find((x) => x.id === pt.id); const v = q.show(p);
      return v ? `<span class="chip">${q.col} <b>${v[0]}${v[1]}</b></span>` : '';
    }).filter(Boolean).join('');
    const cf = r.excluded ? null : confusion(r, ranked);
    const why = r.excluded
      ? `<span class="cut">Ruled out on ${r.excluded}</span>`
      : cf ? `What sets it apart from ${cf.others[0]} is ${SHORT[cf.splitter]}`
      : (r.good.length ? `Gets you ${listify(r.good.map((g) => SHORT[g.id]).filter(Boolean))}`
         : 'the closest to what you asked');
    return `<li><button class="pcard ${r.excluded ? 'excl' : ''}" data-i="${rank}">
      <span class="pr">${r.excluded ? '—' : rank + 1}</span>
      <span class="pn">${p.name}<span class="pv">${p.prov}</span></span>
      <span class="pf" style="background:${r.excluded ? 'var(--rule)' : rampOf(r.fit)};color:${r.excluded ? 'var(--on-ink-3)' : inkOn(r.fit)}">${r.excluded ? '—' : Math.round(r.fit)}</span>
      <span class="pwhy">${why}</span>
      <span class="chips">${chips}</span>
    </button></li>`;
  }).join('') : `<li class="cards-head" style="color:var(--on-ink-3)">No place named “${query}”. Try part of the name.</li>`);
}

function openSheet(r) {
  $('#sheetBody').innerHTML = `<div class="sheet-name">${r.p.name}<span class="pv">${r.p.prov}</span></div>` + detailHTML(r);
  const sh = $('#sheet'); sh.hidden = false;
  const rib = sh.querySelector('[data-rib]'); if (rib) ribbon(rib, r.p);
  if (!history.state || !history.state.sheet)
    history.pushState({ sheet: true }, '', location.href);   // back-button closes it, hash stays put
  document.body.style.overflow = 'hidden';
}
function closeSheet(pop) {
  const sh = $('#sheet'); if (sh.hidden) return;
  sh.hidden = true; document.body.style.overflow = '';
  if (!pop && history.state && history.state.sheet) history.back();
}
$('#sheetClose').addEventListener('click', () => closeSheet());
$('#sheetScrim').addEventListener('click', () => closeSheet());
addEventListener('popstate', () => closeSheet(true));

$('#cards').addEventListener('click', (e) => {
  const b = e.target.closest('.pcard'); if (!b) return;
  openSheet(ranked[+b.dataset.i]);
});

/* ---------- first run ----------
   Shown once, remembered, and reachable again from the picker. It is skippable
   because onboarding that blocks the product is a toll booth, not a guide. */
const GUIDE_KEY = 'wub.guide.seen';
const GUIDE_STEPS = 3;
let gStep = 0;
function paintGuide() {
  const card = $('.guide-card');
  card.dataset.gstep = gStep;
  $('#guideDots').innerHTML = Array.from({ length: GUIDE_STEPS },
    (_, i) => `<i class="${i === gStep ? 'on' : ''}"></i>`).join('');
  $('#guideGo').textContent = gStep === GUIDE_STEPS - 1 ? 'Start' : 'Next';
  $('#guideSkip').hidden = gStep === GUIDE_STEPS - 1;
}
function openGuide() {
  gStep = 0; paintGuide();
  $('#guide').hidden = false;
  document.body.style.overflow = 'hidden';
  const b = $('#guideGo'); if (b) b.focus();
}
function closeGuide() {
  $('#guide').hidden = true;
  document.body.style.overflow = '';
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch (e) {}
}
$('#guideGo').addEventListener('click', () => {
  if (gStep < GUIDE_STEPS - 1) { gStep++; paintGuide(); } else closeGuide();
});
$('#guideSkip').addEventListener('click', closeGuide);
$('#guide').addEventListener('click', (e) => { if (e.target.id === 'guide') closeGuide(); });
addEventListener('keydown', (e) => {
  if ($('#guide').hidden) return;
  if (e.key === 'Escape') closeGuide();
  if (e.key === 'ArrowRight' && gStep < GUIDE_STEPS - 1) { gStep++; paintGuide(); }
  if (e.key === 'ArrowLeft' && gStep > 0) { gStep--; paintGuide(); }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('#showguide')) openGuide();
});

/* ---------- screens ----------
   One thing at a time. Everything used to be on a single scroll: the picker, the
   answers, the verdict, a search box, a map, cards and a 27-column table. That is
   what made it unreadable. Now: pick, answer one question at a time, get a result,
   and the field guide waits behind one button for anyone who wants the numbers. */
const root = $('#sheetRoot');
let screen = 'pick';        // pick | ask | result | explore
let askIdx = 0;
let exView = 'list';        // list | map | table

/* The picks that have something to answer. In deep mode a topic's flag items
   (skiing, pro sports, the arts...) still count, but they get no screen of their
   own: five screens of "nothing to set here" read as broken. A topic that is all
   flags asks nothing and goes straight into the score. */
/* A screen is a list of question ids. Yes/no items in one topic share a single
   checklist screen; everything else gets its own. */
const isFlagQ = (id) => { const q = Q.find((x) => x.id === id); return DEEP && !!q && q.kind === 'flag'; };
const askList = () => {
  if (!DEEP) return picks.map((id) => [id]);
  const out = [];
  for (const t of pickedTopics()) {
    const ids = picks.filter((x) => topicOf(x) === t);
    ids.filter((x) => !isFlagQ(x)).forEach((x) => out.push([x]));
    const f = ids.filter(isFlagQ); if (f.length) out.push(f);
  }
  return out;
};
const stepOf = (id) => askList().findIndex((s) => s.includes(id));


/* the landing map: the country, every place it ranks as a dot, and a pin
   asking the question. Drawn from MAPGEO and DATA, nothing invented. */
function drawLanding() { paintMap($('#landmap'), null); }
function drawVmap() {
  const r = ranked.find((x) => !x.excluded);
  if (r && r.p.x != null) paintMap($('#vmap'), r.p);
}
function paintMap(c, place) {
  if (!c || !c.clientWidth) return;
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  // fit the outline's real extent: the Canada geometry runs above y=0 (the Arctic)
  if (!paintMap.bb) { const b = [1e9, 1e9, -1e9, -1e9];
    for (const rs of Object.values(MAPGEO.prov)) for (const g of rs) for (const [px, py] of g) {
      b[0] = Math.min(b[0], px); b[1] = Math.min(b[1], py); b[2] = Math.max(b[2], px); b[3] = Math.max(b[3], py); }
    paintMap.bb = b; }
  const [bx0, by0, bx1, by1] = paintMap.bb, pad = 6;
  const k = Math.min((W - pad * 2) / (bx1 - bx0), (H - pad * 2) / (by1 - by0));
  const ox = (W - (bx1 - bx0) * k) / 2 - bx0 * k, oy = (H - (by1 - by0) * k) / 2 - by0 * k;
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.translate(ox, oy);
  x.beginPath();
  for (const rings of Object.values(MAPGEO.prov)) for (const rg of rings) {
    rg.forEach(([px, py], i) => i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k));
    x.closePath(); }
  x.fillStyle = css('--stock-2'); x.fill();
  x.strokeStyle = css('--rule-2'); x.lineWidth = 0.8; x.stroke();
  x.fillStyle = css('--fit-1'); x.globalAlpha = 0.55;
  const pts = DATA.filter((p) => p.x != null && p.y != null);
  for (const p of pts) { x.beginPath(); x.arc(p.x * k, p.y * k, 1.3, 0, 6.284); x.fill(); }
  x.globalAlpha = 1;
  // the pin sits where people actually live: the median place
  const med = (a) => a.slice().sort((m, n) => m - n)[a.length >> 1];
  const px = (place ? place.x : med(pts.map((p) => p.x))) * k,
        py = (place ? place.y : med(pts.map((p) => p.y))) * k;
  const r = Math.max(13, Math.min(22, H * 0.1));
  x.beginPath(); x.moveTo(px, py);
  x.lineTo(px - r * 0.62, py - r * 1.25); x.lineTo(px + r * 0.62, py - r * 1.25); x.closePath();
  x.fillStyle = css('--signal'); x.fill();
  x.beginPath(); x.arc(px, py - r * 1.6, r, 0, 6.284); x.fill();
  x.fillStyle = '#FFFFFF';
  if (place) { x.beginPath(); x.arc(px, py - r * 1.6, r * 0.42, 0, 6.284); x.fill(); }
  else { x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${Math.round(r * 1.35)}px 'Radio Canada', sans-serif`;
    x.fillText('?', px, py - r * 1.55); }
  x.restore();
}

let whyOpen = false;   // "See why" stays open across re-renders once opened
document.addEventListener('toggle', (e) => { if (e.target.id === 'vwhy') whyOpen = e.target.open; }, true);
let reveal = true;   // the first look at a result counts the score up
function countUp() {
  const el = $('.v-num'); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const end = +el.textContent, t0 = performance.now(), dur = 900;
  const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    const n = $('.v-num'); if (!n) return;
    n.textContent = Math.round(end * e); if (k < 1) requestAnimationFrame(tick); };
  el.textContent = '0'; requestAnimationFrame(tick);
}
function goTo(s) {
  if (s === 'result' && screen !== 'result') reveal = true;
  screen = s;
  root.dataset.screen = s;
  if (s === 'ask') {
    if (!picks.length) { screen = 'pick'; root.dataset.screen = 'pick'; }
    else if (!askList().length) { screen = 'result'; root.dataset.screen = 'result'; }
    else askIdx = clamp(askIdx, 0, askList().length - 1);
  }
  if (screen === 'pick') { buildPicker(); requestAnimationFrame(drawLanding); }
  if (screen === 'ask') buildAsk();
  actionbar();
  render();
  scrollTo(0, 0);
}

const startLabel = (n) => !picks.length ? 'Pick a topic to start'
  : n ? `Start: ${n} question${n > 1 ? 's' : ''}, about ${n > 12 ? 2 : 1} minute${n > 12 ? 's' : ''}`
  : 'Where do I belong?';
function actionbar() {
  const bar = $('#actionbar'), n = askList().length;
  const pkGo = $('#pkGo'), askNav = $('#askNav');
  // no greyed-out Start before a topic is picked: the 1-2-3 line already says what to do
  if (pkGo) pkGo.innerHTML = screen === 'pick' && picks.length
    ? `<button class="ab-main" data-a="abGo">${startLabel(n)}</button>` : '';
  if (askNav) askNav.innerHTML = screen === 'ask'
    ? `<button class="ab-back" data-a="abBack">\u2190 Back</button>
       <button class="ab-main" data-a="abGo">${askIdx >= n - 1 ? 'Show my town' : 'Next'}</button>` : '';
  if (screen === 'pick') {
    bar.innerHTML = picks.length ? `<button class="ab-main" id="abGo">${startLabel(n)}</button>` : '';
  } else if (screen === 'ask') {
    bar.innerHTML = `<button class="ab-back" id="abBack">\u2190 Back</button>
      <button class="ab-main" id="abGo">${
        askIdx >= n - 1 ? 'Show my town' : 'Next'}</button>`;
  } else if (screen === 'result') {
    // Doug: guessing where a friend belongs is what spreads it, so sending the
    // link takes the thumb slot. The picture button sits on the result itself.
    bar.innerHTML = `<button class="ab-back" id="abExplore">See all ${DATA.length}</button>
      <button class="ab-main js-share">Send to a friend</button>`;
  } else {
    // on the field guide the way back to your answer is the primary move, not editing
    bar.innerHTML = `<button class="ab-back" id="abEdit">Change answers</button>
      <button class="ab-main" id="abResult">Back to my result</button>`;
  }
}

function nextQ() {
  if (askIdx >= askList().length - 1) goTo('result');
  else { askIdx++; buildAsk(); actionbar(); scrollTo(0, 0); }
}
function onAct(e) {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const id = b.dataset.a || b.id;
  if (id === 'abGo' && screen === 'pick') { askIdx = 0; goTo('ask'); return; }
  if (id === 'abGo' && screen === 'ask') { nextQ(); return; }
  if (id === 'abBack') {
    if (askIdx > 0) { askIdx--; buildAsk(); actionbar(); scrollTo(0, 0); }
    else goTo('pick');
    return;
  }
  if (id === 'abEdit') goTo('pick');
  if (id === 'abExplore') goTo('explore');
  if (id === 'abResult') goTo('result');
}
$('#actionbar').addEventListener('click', onAct);
$('#pkGo').addEventListener('click', onAct);
$('#askNav').addEventListener('click', onAct);
document.addEventListener('click', (e) => { if (e.target.closest('.v-all')) goTo('explore'); });
// Enter moves on, the way every form does. Arrow keys already drive the focused slider.
document.addEventListener('keydown', (e) => {
  if (screen !== 'ask' || e.key !== 'Enter' || e.isComposing) return;
  if (e.target.closest && e.target.closest('button, a, textarea, input[type="text"], input[type="search"]')) return;
  e.preventDefault(); nextQ();
});

// the three ways to read the same ranking
$('#vswitch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]'); if (!b) return;
  exView = b.dataset.view;
  $('#vswitch').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  render();
});

// re-render when crossing the desktop/mobile boundary so the right structure builds
MOBILE.addEventListener('change', () => { selected = null; render(); });

/* deep mode: say which topic this question belongs to and how far through it you are */
function deepLine(q, who) {
  const ts = pickedTopics(), t = topicOf(q.id), ti = ts.indexOf(t);
  const inT = askList().filter((s) => topicOf(s[0]) === t), k = inT.findIndex((s) => s.includes(q.id));
  const rank = ['top', 'second', 'third', 'fourth', 'fifth'][ti] || 'a';
  return `<span class="q-rank">${ti + 1}</span>${t.label}, ${who} ${rank} priority`;
}

/* ---------- survey ----------
   Two parts. The picker is every dimension as a tile; tapping one adds it to
   your ranking and stamps it with its number. Below it, only the things you
   picked ask you anything. Pick nothing and you are asked nothing. */
const PICKABLE = Q.filter((q) => !q.noPick);
function buildPicker() {
  let lastG = null;
  const host = $('#picker');
  if (DEEP) {
    const ts = pickedTopics();
    host.innerHTML = TOPICS.map((t) => {
      const i = ts.indexOf(t), full = ts.length >= MAX_PICKS && i < 0;
      return `<button class="pk${i >= 0 ? ' on' : ''}" type="button" data-topic="${t.id}"
        aria-pressed="${i >= 0}"${full ? ' disabled aria-disabled="true"' : ''}
        aria-label="${t.label}${i >= 0 ? `, ranked ${i+1}` : ''}"
        >${i >= 0 ? `<span class="pk-n">${i + 1}</span>` : ''}<span class="pk-e">${TEMO[t.id] || ''}</span><span class="pk-t">${t.label}</span></button>`;
    }).join('');
    host.classList.add('tiles');
    host.classList.toggle('full', ts.length >= MAX_PICKS);
  } else
  host.innerHTML = PICKABLE.map((q) => {
    const head = q.g !== lastG ? `<p class="pk-g">${q.g}</p>` : '';
    lastG = q.g;
    const i = picks.indexOf(q.id);
    const full = picks.length >= MAX_PICKS && i < 0;
    return head + `<button class="pk${i >= 0 ? ' on' : ''}" type="button" data-pick="${q.id}"
      aria-pressed="${i >= 0}"${full ? ' disabled aria-disabled="true"' : ''}
      aria-label="${PICKLABEL[q.id] || q.label}${i >= 0 ? `, ranked ${i+1}` : ''}"
      >${i >= 0 ? `<span class="pk-n">${i + 1}</span>` : ''}${PICKLABEL[q.id] || q.label}</button>`;
  }).join('');
  if (!DEEP) host.classList.toggle('full', picks.length >= MAX_PICKS);
  const tt = $('#pkTitle');
  if (tt) tt.textContent = guessFor ? `What matters to ${guessFor}?` : 'What matters to you?';
  const fw = $('#forwho');
  if (fw) fw.innerHTML = guessFor
    ? `<p class="fw-on">Answering as <b>${esc(guessFor)}</b>.
        <button class="fw-link" id="fwStop" type="button">Do it for me instead</button></p>`
    : fwOpen
    ? `<form class="fw-form" id="fwForm"><input class="fw-in" id="fwName" maxlength="24"
        autocomplete="off" placeholder="Their first name" aria-label="Their first name">
        <input class="fw-in fw-ini" id="fwIni" maxlength="3" autocomplete="off"
        placeholder="Your initials" aria-label="Your initials, shown instead of your name">
        <input class="fw-in fw-town" id="fwTown" list="townList" autocomplete="off"
        placeholder="Town you want them in (optional)" aria-label="Town you want them to land in, optional">
        <datalist id="townList">${townOptions()}</datalist>
        <button class="fw-go" type="submit">Start</button></form>
        <p class="fw-note">Pick a town and we fill in answers that land them there.</p>`
    : `<button class="fw-start" id="fwStart" type="button">Or guess where a friend belongs \u2192</button>`;
  const n = DEEP ? pickedTopics().length : picks.length;
  // one plain instruction at a time: what to tap, then what to press
  $('#pkcount').innerHTML = n === 0
    ? `Pick up to ${MAX_PICKS}. <b>Tap the one that matters most first.</b>`
    : n >= MAX_PICKS
      ? `That\u2019s ${MAX_PICKS}. Tap one again to take it off.`
      : `<b>${n} picked.</b> Add more, or press Start.`;
}

/* the control for one question. Shared by the solo ask screen. */
function controlHTML(q) {
  if (q.kind === 'range' && PRESETS[q.id]) {
    const ps = PRESETS[q.id], cur = state[q.id];
    return `<div class="opts opts-big opts-grid">${ps.map(([v, e, l]) =>
      `<button class="opt preset" type="button" data-pq="${q.id}" data-pv="${v}" aria-pressed="${cur === v}">
        <span class="oe">${e}</span><span>${l}<small>${PRESETS[q.id].find((p) => p[0] === v)[3] || q.fmt(v)}</small></span></button>`).join('')}</div>
      <button class="exact" type="button" data-exact="${q.id}">${exactOpen[q.id] ? 'Hide the exact number' : 'Set an exact number'}</button>
      ${exactOpen[q.id] ? rangeHTML(q) : ''}`;
  }
  if (q.kind === 'range') return rangeHTML(q);
  return controlRest(q);
}
function rangeHTML(q) {
  return `<div class="slider-row">
      <button class="step" type="button" data-step="${q.id}" data-dir="-1" aria-label="Lower ${q.label}">&minus;</button>
      <input type="range" id="r-${q.id}" min="${q.min}" max="${q.max}"
        step="${q.step}" value="${state[q.id]}" aria-label="${q.label}">
      <button class="step" type="button" data-step="${q.id}" data-dir="1" aria-label="Raise ${q.label}">+</button>
      <span class="readout" id="o-${q.id}">${q.fmt(state[q.id])}</span></div>
    <div class="scale-ends"><span>${q.ends[0]}</span><span>${q.ends[1]}</span></div>`;
}
function controlRest(q) {
  if (q.kind === 'flag' && DEEP) return `<p class="q-ask">${q.want}. How much does it matter?</p>
    <div class="opts opts-big">${IMP.map(([v,l]) => `<button class="opt" data-q="${q.id}" data-v="${v}"
      aria-pressed="${state[q.id]===v}">${l}</button>`).join('')}</div>`;
  if (q.kind === 'flag') return `<p class="q-flag">${q.want}.</p>
    <p class="q-flagnote">Nothing to set here. You picked it, so it counts.</p>`;
  const em = OEMO[q.id] || {};
  return `<div class="opts opts-big${q.opts.length > 5 ? ' opts-grid' : ''}">${q.opts.map(([v,l]) => `<button class="opt" data-q="${q.id}" data-v="${v}"
      aria-pressed="${state[q.id]===v}">${em[v] ? `<span class="oe">${em[v]}</span>` : ''}<span>${l}</span></button>`).join('')}</div>`;
}

const CK_TAG = { nice: 'Want it', must: 'A must', skip: '' };
function checklistHTML(ids) {
  return `<p class="q-do">Pick any that apply. Tap Must for a dealbreaker.</p>
    <div class="chk">${ids.map((x) => { const qq = Q.find((y) => y.id === x), st = state[x] || 'skip';
      return `<div class="ck" data-ck="${x}" data-st="${st}">
        <span class="oe">${QEMO[x] || ''}</span><span class="ck-l">${qq.want || qq.label}</span>
        <span class="ck-b"><button type="button" class="ckb" data-v="nice" aria-pressed="${st === 'nice'}">Want</button><button
          type="button" class="ckb" data-v="must" aria-pressed="${st === 'must'}">Must</button></span></div>`; }).join('')}</div>`;
}

/* one question, filling the screen, in rank order. */
function buildAsk() {
  const stp = askList()[askIdx]; if (!stp) return;
  const id = stp[0], q = Q.find((x) => x.id === id);
  const who = guessFor ? `${esc(guessFor)}\u2019s` : 'your';
  const nth = [`${who} top priority`, `${who} second priority`, `${who} third priority`,
               `${who} fourth priority`, `${who} fifth priority`][askIdx] || 'a priority';
  { const n = askList().length;
    $('#askProg').innerHTML = `<span class="pbar"><i style="width:${Math.round((askIdx + 1) / n * 100)}%"></i></span><span class="pnum">${askIdx + 1} of ${n}</span>`; }
  $('#askTitle').textContent = isFlagQ(id) ? 'Which of these do you want?' : askText(q);
  $('#askCap').textContent = DEEP ? topicOf(id).label : q.label;
  // a picked topic with nothing to answer (all flags) never gets a screen, so the
  // first screen says where it went instead of skipping a number silently
  const free = DEEP && askIdx === 0
    ? pickedTopics().filter((t) => !askList().some((s) => topicOf(s[0]) === t)) : [];
  $('#qs').innerHTML = `<div class="q q-solo">
      ${free.length ? `<p class="q-hint">${listify(free.map((t) => t.label))} ${free.length > 1
        ? 'need no answers. They count' : 'needs no answers. It counts'} just for being picked.</p>` : ''}
      <p class="q-rankline">${DEEP ? deepLine(q, who) : `<span class="q-rank">${askIdx + 1}</span>This is ${nth}`}</p>
      ${isFlagQ(id) ? checklistHTML(stp) : `
      ${q.kind === 'opts' || PRESETS[q.id] ? '<p class="q-do">Tap one</p>' : ''}
      ${controlHTML(q)}`}
    </div>`;
  $('#askdots').innerHTML = askList().map((_, i) =>
    `<span class="dot${i === askIdx ? ' on' : i < askIdx ? ' done' : ''}"></span>`).join('');
  if (!MOBILE.matches) { const rg = $('#qs input[type="range"]'); if (rg) rg.focus({ preventScroll: true }); }
}

$('#picker').addEventListener('click', (e) => {
  const b = e.target.closest('.pk'); if (!b) return;
  if (DEEP) {
    const t = TOPICS.find((x) => x.id === b.dataset.topic); if (!t) return;
    if (pickedTopics().includes(t)) picks = picks.filter((x) => topicOf(x) !== t);
    else if (pickedTopics().length >= MAX_PICKS) return;
    else picks.push(...t.qs);
    ownIt(); buildPicker(); actionbar(); render(); return;
  }
  const id = b.dataset.pick, i = picks.indexOf(id);
  if (i >= 0) picks.splice(i, 1);                       // tap again to drop, the rest renumber
  else if (picks.length >= MAX_PICKS) return;           // full: the tiles are visibly dimmed
  else picks.push(id);
  ownIt(); buildPicker(); actionbar(); render();
});
$('#qs').addEventListener('input', (e) => {
  if (e.target.type !== 'range') return;
  const id = e.target.id.slice(2), q = Q.find((x) => x.id === id);
  state[id] = +e.target.value; $('#o-'+id).textContent = q.fmt(+e.target.value);
  document.querySelectorAll(`.preset[data-pq="${id}"]`).forEach((b) =>
    b.setAttribute('aria-pressed', +b.dataset.pv === state[id]));
  ownIt(); render();
});
$('#qs').addEventListener('click', (e) => {
  // the +/- steppers: sliders were drag-only, which a touch user (or anyone on a
  // phone) could not operate. these let you tap to set the value.
  const st = e.target.closest('.step');
  if (st) {
    const id = st.dataset.step, q = Q.find((x) => x.id === id);
    state[id] = clamp(state[id] + (+st.dataset.dir) * (q.nudge || q.step), q.min, q.max);
    ownIt();
    const inp = $('#r-' + id), out = $('#o-' + id);
    if (inp) inp.value = state[id];
    if (out) out.textContent = q.fmt(state[id]);
    render();
    return;
  }
  const ck = e.target.closest('.ck');
  if (ck) {
    // a button sets Want or Must (tap it again to clear); tapping the row toggles Want
    const id = ck.dataset.ck, cur = state[id] || 'skip', b = e.target.closest('.ckb');
    const nx = b ? (cur === b.dataset.v ? 'skip' : b.dataset.v) : (cur === 'skip' ? 'nice' : 'skip');
    state[id] = nx; ownIt();
    ck.dataset.st = nx;
    ck.querySelectorAll('.ckb').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === nx));
    render(); return;
  }
  const ex = e.target.closest('.exact');
  if (ex) { exactOpen[ex.dataset.exact] = !exactOpen[ex.dataset.exact]; buildAsk(); return; }
  const pr = e.target.closest('.preset');
  if (pr) {
    const id = pr.dataset.pq; state[id] = +pr.dataset.pv; ownIt();
    pr.closest('.opts').querySelectorAll('.opt').forEach((b) => b.setAttribute('aria-pressed', b === pr));
    const inp = $('#r-' + id), out = $('#o-' + id);
    if (inp) inp.value = state[id];
    if (out) out.textContent = Q.find((x) => x.id === id).fmt(state[id]);
    render();
    if (screen === 'ask') { const at = askIdx;
      setTimeout(() => { if (screen === 'ask' && askIdx === at) nextQ(); }, 260); }
    return;
  }
  const o = e.target.closest('.opt');
  if (o) {
    ownIt();
    state[o.dataset.q] = o.dataset.v;
    o.closest('.opts').querySelectorAll('.opt').forEach((b) => b.setAttribute('aria-pressed', b === o));
    render();
    if (screen === 'ask') { const at = askIdx;
      setTimeout(() => { if (screen === 'ask' && askIdx === at) nextQ(); }, 260); }
  }
});
let fwOpen = false;
document.addEventListener('click', (e) => {
  if (e.target.closest('#fwStart')) {
    fwOpen = true; buildPicker(); root.classList.add('fw-open'); const f = $('#fwForm'); if (f) f.scrollIntoView({ block: 'center' }); const i = $('#fwName'); if (i) i.focus({ preventScroll: true }); return; }
  if (e.target.closest('#fwStop')) {
    guessFor = ''; guessBy = ''; fwOpen = false; buildPicker(); render(); return; }
  if (e.target.closest('#answerSelf')) {
    // Start clean: the point is to see how well they read you, so your five
    // picks have to be yours, not theirs pre-filled.
    ownIt(); picks = []; Q.forEach((q) => { state[q.id] = q.def; });
    goTo('pick'); return; }
});
document.addEventListener('submit', (e) => {
  if (!e.target.closest('#fwForm')) return;
  e.preventDefault();
  const v = ($('#fwName').value || '').trim().slice(0, 24);
  if (!v) return;
  guessFor = v; guessBy = cleanIni(($('#fwIni') || {}).value); fwOpen = false; root.classList.remove('fw-open');
  const town = findTown(($('#fwTown') || {}).value);
  if (town >= 0) {   // the search takes about a second on the US list: say so, then run it
    const go = $('#fwForm .fw-go'); if (go) { go.textContent = 'Finding answers\u2026'; go.disabled = true; }
    setTimeout(() => { steerRank = forceTo(town); steerTo = town; askIdx = 0; goTo('result'); }, 30);
    return; }
  buildPicker(); render();
});
document.addEventListener('click', (e) => {
  const ch = e.target.closest('.ca-ch');
  if (ch) { askIdx = +ch.dataset.goq; goTo('ask'); return; }
  if (e.target.closest('#sharecard')) { shareCard(); return; }
  if (e.target.closest('#vagain')) { startOver(); return; }
  if (e.target.closest('#showall')) { showAll = !showAll; render(); return; }
  if (e.target.closest('#clearsearch')) { query = ''; const s = $('#search'); if (s) s.value = ''; render(); }
});

// "find a place" search. On a phone, jump to the List so results are visible.
$('#search').addEventListener('input', (e) => {
  query = e.target.value.trim();
  if (query && exView !== 'list') {   // a search you cannot see the results of is a dead end
    exView = 'list';
    $('#vswitch').querySelectorAll('button').forEach((x) =>
      x.setAttribute('aria-pressed', x.dataset.view === 'list'));
  }
  render();
});
$('#tbody').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-i]'); if (!b) return;
  const r = ranked[+b.dataset.i], key = r.p.name + r.p.prov;
  selected = selected === key ? null : key; render();
});
function startOver() {
  Q.forEach((q) => { state[q.id] = q.def; });
  picks = []; askIdx = 0; selected = null; query = '';
  history.replaceState(null, '', location.pathname + location.search);
  goTo('pick');
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('#share, .js-share'); if (!b) return;
  const was = b.textContent;
  const top = ranked.find((r) => !r.excluded);
  const mine = picks.length
    ? ` I ranked ${DEEP ? listify(pickedTopics().slice(0, 3).map((t) => t.label.toLowerCase())) : listify(picks.slice(0, 3).map((id) => SHORT[id]).filter(Boolean))} and got ${Math.round(top.fit)} out of 100.`
    : '';
  const text = !top ? 'Where do you belong in Canada?'
    : guessFor ? `${guessFor}, ${guessBy ? `${guessBy} thinks U belong` : 'I think you belong'} in ${top.p.name}, ${top.p.prov}. Am I right?`
    : `Apparently I belong in ${top.p.name}, ${top.p.prov}.${mine} Where do you belong?`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Where U Belong', text, url: location.href }); return; }
    await navigator.clipboard.writeText(`${text} ${location.href}`);
    b.textContent = 'Copied, with your answers in it';
    setTimeout(() => { b.textContent = was; }, 2600);
  } catch (err) { b.textContent = location.href; }
});

const tip = $('#tip');
cvs.addEventListener('mousemove', (e) => {
  const b = cvs.getBoundingClientRect(), mx = e.clientX-b.left, my = e.clientY-b.top;
  let best = null, bd = 1e9;
  for (const q of pts) { const d = Math.hypot(q.x-mx, q.y-my); if (d < q.r+3 && d < bd) { bd = d; best = q; } }
  if (best) {
    const r = best.rec; hot = ranked.indexOf(r);
    tip.innerHTML = `<b>${r.p.name} ${r.p.prov}</b>${r.excluded ? 'ruled out on '+r.excluded
      : 'fit '+Math.round(r.fit)+', rank '+(hot+1)}`;
    tip.style.left = clamp(mx+12, 0, b.width-240)+'px'; tip.style.top = (my+12)+'px';
    tip.classList.add('on'); cvs.style.cursor = 'pointer';
  } else { hot = -1; tip.classList.remove('on'); cvs.style.cursor = 'default'; }
  drawMap();
});
cvs.addEventListener('mouseleave', () => { hot = -1; tip.classList.remove('on'); drawMap(); });

// touch: tap the nearest dot to a finger and open its record. The map was
// mouse-only, so a phone could not read or select a place.
function pickAt(clientX, clientY, slop) {
  const b = cvs.getBoundingClientRect(), mx = clientX - b.left, my = clientY - b.top;
  let best = null, bd = 1e9;
  for (const q of pts) { const d = Math.hypot(q.x - mx, q.y - my); if (d < q.r + slop && d < bd) { bd = d; best = q; } }
  return best;
}
cvs.addEventListener('touchend', (e) => {
  const t = e.changedTouches && e.changedTouches[0]; if (!t) return;
  const hit = pickAt(t.clientX, t.clientY, 14);   // fat-finger slop
  if (hit) { e.preventDefault(); openSheet(hit.rec); }
}, { passive: false });

cvs.addEventListener('click', () => {
  if (hot < 0) return;
  const r = ranked[hot];
  if (MOBILE.matches) { openSheet(r); return; }
  const key = r.p.name + r.p.prov;
  selected = selected === key ? null : key; render();
  const el = $(`button[data-i="${ranked.indexOf(r)}"]`);
  if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 120); });

const ORIG_LEDE = ($('#lede') || {}).innerHTML;   // captured before the shared override, restored on edit
if (shared) $('#lede').innerHTML = `Someone sent you their answers, so this is <b>their</b> result.
  Change anything and it becomes yours.`;

/* a shared link lands straight on the sender's result, which is the whole point
   of sharing one. Everyone else starts at the picker. */
buildPicker();
if (shared && picks.length) { screen = 'result'; root.dataset.screen = 'result'; }
else {
  let seen = false;
  try { seen = localStorage.getItem(GUIDE_KEY) === '1'; } catch (e) { seen = true; }
  void seen;
}
actionbar();
draw();          // first paint is synchronous: never depend on a frame that may not come
drawLanding();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(drawLanding);
MOBILE.addEventListener('change', drawLanding);
addEventListener('resize', () => { clearTimeout(drawLanding.t);
  drawLanding.t = setTimeout(() => { drawLanding(); if (screen === 'result') drawVmap(); }, 150); });
