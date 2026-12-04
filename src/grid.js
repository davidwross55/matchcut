import { img } from './tmdb.js';
import { projectsWith, closestCollaborators, sideRoles, projectCount, lifeSpan, visibleCast, popularityScores, studioCounts, rankedConnections } from './model.js';
import { studioGroup } from './studios.js';
import { RULES } from './config.js';

/* Faces and poster placeholders are gray by default. Set true for the tinted variant. */
const COLOR_FACES = false;
const TINTS = [
  'rgba(143,136,234,.30)',
  'rgba(53,184,143,.28)',
  'rgba(224,120,80,.28)',
  'rgba(80,150,230,.28)',
  'rgba(210,150,50,.30)',
];
/* Base unit: the label column, the portrait panel and every film column are 220px, so hero lines meet column lines. */
const COL_W = 220;
const LAB_W = 220;
const ORD = ['first', 'second', 'third', 'fourth'];
const SIDE_LABEL = { dir: 'Director', dp: 'Cinematographer', mu: 'Composer', ed: 'Editor' };

const hash = (s) => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};
const ini = (n) => {
  const p = n.split(/\s+/);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};
const ini3 = (t) =>
  t
    .split(/\s+/)
    .filter((w) => w.length > 2 || /\d/.test(w))
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};
const photoUrl = (p, size) => (!p ? null : p.startsWith('/') ? img(p, size) : p);
const tint = (name) => (COLOR_FACES ? TINTS[hash(name) % 5] : '');
const span = (a, b) => (a === b ? String(a) : a + '–' + b);

/* Round headshot; missing photos get initials on the gray face gradient. */
function avatar(name, photo, size) {
  const a = el('div', 'av');
  if (size) {
    a.style.width = size + 'px';
    a.style.height = size + 'px';
    a.style.fontSize = Math.round(size * 0.3) + 'px';
  }
  const fallback = () => {
    a.textContent = ini(name);
    if (COLOR_FACES) a.style.background = tint(name);
  };
  const url = photoUrl(photo, 'w185');
  if (url) {
    const i = document.createElement('img');
    i.src = url;
    i.alt = '';
    i.loading = 'lazy';
    i.onerror = () => {
      i.remove();
      fallback();
    };
    a.appendChild(i);
  } else fallback();
  return a;
}

/* Work types in the key: regular films, TV, and minor films (below the vote floor). */
export const typeOf = (w) => (w.kind === 'tv' ? 'tv' : w.minor ? 'minor' : 'film');
const TYPES = [
  ['film', 'Film'],
  ['tv', 'TV'],
  ['minor', 'Minor'],
];

/*
 * Profile hero band, a fixed 400px row on the 220px grid: portrait (220) | name + 2x2 stats (440) | strip (rest).
 * Facts count every loaded work, independent of the key. A fact with no data is not rendered; its cell stays empty
 * so the ruled 2x2 never collapses. The strip section is passed in and filled by draw().
 */
export function hero(profile, strip) {
  const h = el('section', 'band hero');
  h.setAttribute('aria-label', profile.name);
  const ph = el('div', 'hero-ph');
  const fallback = () => {
    ph.replaceChildren(el('span', 'hero-ini', ini(profile.name)));
    if (COLOR_FACES) ph.style.background = tint(profile.name);
  };
  const url = photoUrl(profile.photo, 'h632');
  if (url) {
    const i = document.createElement('img');
    i.src = url;
    i.alt = profile.name;
    i.onerror = () => {
      i.remove();
      fallback();
    };
    ph.appendChild(i);
  } else fallback();

  const facts = [];
  const fact = (label, value) => {
    if (value !== null && value !== undefined && value !== '') facts.push([label, String(value)]);
  };
  const life = lifeSpan(profile.birthday, profile.deathday);
  if (life) fact(life.label, life.value);
  fact('Projects', projectCount(profile.works) || null);
  const years = profile.works.map((w) => Math.floor(w.d)).filter(Number.isFinite);
  fact('Active since', years.length ? Math.min(...years) : null);
  fact('Primary role', profile.dept);
  const dl = el('dl', 'hero-stats');
  for (let k = 0; k < 4; k++) {
    const cell = el('div', 'hs');
    if (facts[k]) cell.append(el('dt', 'lab', facts[k][0]), el('dd', null, facts[k][1]));
    dl.append(cell);
  }

  const mid = el('div', 'hero-mid');
  const name = el('h1', 'hero-name', profile.name);
  mid.append(name, dl);
  h.append(ph, mid, strip);
  /* Long names step down from 72px until they fit the 244px name area. */
  requestAnimationFrame(() => {
    for (let fs = 72; fs > 36 && name.scrollHeight > name.clientHeight + 1; fs -= 6) name.style.fontSize = fs - 6 + 'px';
  });
  return h;
}

/* The fixed strip frame: header, then CREW (220px, 2 tiles) and CAST (2x2, filled column-first). */
export function stripFrame() {
  const s = el('section', 'cc');
  s.setAttribute('aria-labelledby', 'cc-h');
  const head = el('h2', 'cc-h lab', 'Closest collaborators');
  head.id = 'cc-h';
  const body = el('div', 'cc-body');
  const crew = el('div', 'cc-col cc-crew');
  crew.append(el('h3', 'cc-sub lab', 'Crew'), el('div', 'cc-tiles'));
  const cast = el('div', 'cc-col cc-cast');
  cast.append(el('h3', 'cc-sub lab', 'Cast'), el('div', 'cc-tiles'));
  body.append(crew, cast);
  s.append(head, body);
  return s;
}

/* Repeat collaborators (2+ projects together) get the purple ring and a count badge, wherever their face appears. */
function ring(a, n) {
  if (n >= 2) {
    a.classList.add('rep');
    a.appendChild(el('span', 'pip', String(n)));
  }
  return a;
}

/* Lane -> role label used when a grid face opens the drawer. */
const laneLabel = (lane, gender) =>
  ({ dir: 'Director', wri: 'Writer', dp: 'Cinematographer', mu: 'Composer' })[lane] || (gender === 1 ? 'Actress' : 'Actor');
/* Role label for a stepped-to connection: Actor/Actress if they acted in a shared work, else their crew job. */
const JOB_LABEL = { Director: 'Director', 'Director of Photography': 'Cinematographer', 'Original Music Composer': 'Composer', Music: 'Composer', Composer: 'Composer', Editor: 'Editor', Screenplay: 'Writer', Writer: 'Writer' };
function connectionLabel(profile, pid, vis) {
  const roles = (profile.byPerson.get(pid) || []).filter((a) => vis.has(a.wid)).flatMap((a) => a.roles || [a.role]);
  if (roles.some((r) => /^as /.test(r || '') || r === 'Actor')) return (profile.people.get(pid) || {}).gender === 1 ? 'Actress' : 'Actor';
  const job = roles.find((r) => JOB_LABEL[r]);
  return job ? JOB_LABEL[job] : roles[0] || '';
}
const firstName = (n) => String(n || '').split(/\s+/)[0];

export function draw(ui, profile, opts) {
  const { sc, ov, ovi, vp, st, strip, key, range, drawer } = ui;
  const { show, onToggle, castExpanded, onToggleCast, onOpen, onPin, onClose, pin, order, onOrder, scrollToPin, hint, href } = opts;

  /* ---- key: type filter chips with live counts, then the order toggle ---- */
  key.replaceChildren();
  const chips = el('div', 'kcs');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Show work types');
  TYPES.forEach(([t, label]) => {
    const n = profile.works.filter((w) => typeOf(w) === t).length;
    const b = el('button', 'kc lab ' + t);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(!!show[t]));
    b.append(el('i', 'ks'), label + ' ', el('span', 'kn', String(n)));
    b.onclick = () => onToggle(t);
    chips.append(b);
  });
  const ord = el('div', 'ord');
  ord.setAttribute('role', 'group');
  ord.setAttribute('aria-label', 'Order');
  ord.append(el('span', 'lab ord-l', 'Order'));
  const seg = el('div', 'seg');
  [
    ['chrono', 'Chronological'],
    ['pop', 'Popularity'],
  ].forEach(([m, label]) => {
    const b = el('button', 'lab', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(order === m));
    b.onclick = () => order !== m && onOrder(m);
    seg.append(b);
  });
  ord.append(seg);
  key.append(chips, ord);

  const works = profile.works.filter((w) => show[typeOf(w)]);
  const vis = new Set(works.map((w) => w.id));
  const isActor = profile.dept === 'Acting' || !profile.dept;
  const projCache = new Map();
  const projects = (pid) => {
    if (!projCache.has(pid)) projCache.set(pid, projectsWith(profile, pid, vis));
    return projCache.get(pid);
  };
  const count = (pid) => projects(pid).length;

  /* Columns: chronological (year on the first column of a year) or by popularity (rank and year on every column). */
  const cols = [];
  works.forEach((w) => {
    if (w.seasons) w.seasons.forEach((s, i) => cols.push({ w, d: s.d, sub: s.label, first: i === 0 }));
    else cols.push({ w, d: w.d, first: true });
  });
  if (order === 'pop') {
    const sc0 = popularityScores(profile.works);
    const S = (c) => sc0.get(c.w.id);
    cols.sort((a, b) => S(b).proj - S(a).proj || S(b).own - S(a).own || a.d - b.d);
  } else cols.sort((a, b) => a.d - b.d);
  cols.forEach((c, i) => (c.yearStart = i === 0 || Math.floor(cols[i - 1].d) !== Math.floor(c.d)));
  const yrs = cols.map((c) => Math.floor(c.d));
  range.textContent = cols.length ? span(Math.min(...yrs), Math.max(...yrs)).replace('–', ' – ') : '';
  /* Every column gets a label. Chronological: the year, muted on the first film of a year, dim on repeats. */
  const colLabel = (c, i) => (order === 'pop' ? '#' + (i + 1) + ' · ' + Math.floor(c.d) : String(Math.floor(c.d)));

  const grid = el('div', 'gr');
  grid.style.gridTemplateColumns = LAB_W + 'px repeat(' + cols.length + ', ' + COL_W + 'px)';
  let rows = 0;

  /* The whole person row (face, name, sub line) is one button. With RULES.minTogetherForDrawer+ projects together
     it opens/switches the drawer; otherwise it opens their profile. The root is never in a lane. */
  function person(p, wid, lane, sub) {
    const n = el('button', 'pp');
    n.type = 'button';
    n.dataset.pid = String(p.id);
    n.dataset.wid = wid;
    const a = avatar(p.name, p.photo);
    const c = count(p.id);
    const toDrawer = c >= RULES.minTogetherForDrawer;
    ring(a, c);
    if (pin && pin.pid === p.id) n.classList.add('pinned');
    if (toDrawer) {
      n.setAttribute('aria-pressed', String(!!pin && pin.pid === p.id));
      n.setAttribute('aria-label', p.name + ', ' + c + (c === 1 ? ' project' : ' projects') + ' together. Show shared projects');
    } else n.setAttribute('aria-label', p.name + '. Open their profile');
    const t = el('span', 'pt');
    t.append(el('span', 'nmx', p.name));
    if (sub) t.append(el('span', 'psub', sub));
    n.append(a, t);
    n.onclick = () => {
      if (toDrawer) onPin({ pid: p.id, label: laneLabel(lane, (profile.people.get(p.id) || {}).gender), origin: 'grid', wid });
      else onOpen(p.id);
    };
    return n;
  }

  function row(label, fn, opt = {}) {
    rows += 1;
    const l = el('div', 'lb lab' + (opt.cls ? ' ' + opt.cls : ''));
    if (opt.labelNode) l.appendChild(opt.labelNode);
    else l.textContent = label;
    grid.appendChild(l);
    cols.forEach((c, i) => {
      const cell = el('div', 'c' + (opt.cls ? ' ' + opt.cls : ''));
      fn(cell, c, i);
      grid.appendChild(cell);
    });
  }

  row('', (cell, c, i) => cell.appendChild(el('div', 'yr' + (order !== 'pop' && !c.yearStart ? ' rep' : ''), colLabel(c, i))), { cls: 'yrow' });

  row(
    'Project',
    (cell, c) => {
      cell.classList.add('hd', typeOf(c.w) + 'c');
      const box = el('div', 'hdb');
      box.append(poster(c.w, 116, 174), el('div', 'tt', c.w.title));
      if (c.sub) box.append(el('div', 'rl', c.sub));
      if (c.w.role && c.first) box.append(el('div', 'rl', c.w.role));
      cell.appendChild(box);
    },
    { cls: 'rule' }
  );

  const lanes = [
    ['cast', isActor ? 'Co-stars' : 'Starring'],
    ['dir', 'Directed by'],
    ['wri', 'Written by'],
    ['dp', 'Cinematography'],
    ['mu', 'Music by'],
  ];
  lanes.forEach(([lane, label]) => {
    if (!cols.some((c) => c.first && c.w.lanes[lane].length)) return;
    let labelNode = null;
    if (lane === 'cast' && cols.some((c) => c.first && c.w.lanes.cast.length > RULES.castCollapsed)) {
      labelNode = el('div', 'lbw');
      const more = el('button', 'more', castExpanded ? 'Show fewer' : 'Show more');
      more.type = 'button';
      more.setAttribute('aria-expanded', String(!!castExpanded));
      more.onclick = onToggleCast;
      labelNode.append(el('div', null, label), more);
    }
    row(
      label,
      (cell, c) => {
        if (!c.first) return;
        const list = lane === 'cast' ? visibleCast(c.w.lanes.cast, castExpanded) : c.w.lanes[lane];
        /* Character names only for cast, and only real ones ("as …"), in mono. */
        list.forEach((p) => cell.appendChild(person(p, c.w.id, lane, lane === 'cast' && /^as /.test(p.role || '') ? p.role : null)));
      },
      { labelNode, cls: 'rule lane ppl' }
    );
  });

  if (cols.some((c) => c.first && c.w.studio)) {
    const counts = studioCounts(profile.works);
    row(
      'Produced by',
      (cell, c) => {
        if (!c.first || !c.w.studio) return;
        const co = el('div', 'co', c.w.studio.name);
        const n = counts.get(studioGroup(c.w.studio.id)) || 1;
        co.append(el('span', 'con', String(n)));
        co.title = n + (n === 1 ? ' project' : ' projects') + ' with ' + profile.name;
        cell.appendChild(co);
      },
      { cls: 'rule lane' }
    );
  }
  grid.style.gridTemplateRows = 'repeat(' + rows + ', auto)';

  /* ---- pin: shared projects for the drawer and marks on the overview. Only people are highlighted in the grid. ---- */
  const groups = pin ? projects(pin.pid) : [];
  const shared = new Set(groups.flatMap((g) => g.apps.map((x) => x.wid)));

  const left = sc.scrollLeft;
  sc.replaceChildren(grid);
  sc.scrollLeft = left;
  if (pin && scrollToPin) {
    const first = cols.findIndex((c) => shared.has(c.w.id));
    if (first >= 0) sc.scrollLeft = first * COL_W; // snapped: the column starts right after the label column
  }

  /* ---- closest collaborators: CREW = slots 0-1, CAST = slots 2-5 column-first. Click pins the drawer. ---- */
  const slots = closestCollaborators(profile, vis);
  const [crewTiles, castTiles] = strip.querySelectorAll('.cc-tiles');
  const missing = sideRoles(profile.dept).filter((r) => !slots.slice(0, 2).some((p) => p && p.role === r));
  const tile = (p, i, group) => {
    if (!p) {
      const e = el('div', 'cct empty');
      const ring = el('div', 'av ghost', '–');
      ring.setAttribute('aria-hidden', 'true');
      const t = el('div', 'cct-t');
      const role = group === 'crew' ? SIDE_LABEL[missing.shift()] || 'Crew' : 'Cast';
      t.append(el('div', 'cct-role lab', role), el('div', 'cct-name', 'No ' + ORD[i] + ' match'), el('div', 'cct-sub', 'Needs 2+ projects together'));
      e.append(ring, t);
      return e;
    }
    const b = el('button', 'cct');
    b.type = 'button';
    b.dataset.pid = String(p.id);
    b.setAttribute('aria-pressed', String(!!pin && pin.pid === p.id));
    const years = span(p.first, p.last);
    b.setAttribute('aria-label', p.label + ' ' + p.name + ', ' + p.projects + ' projects together, ' + years + '. Show shared projects');
    const t = el('span', 'cct-t');
    t.append(el('span', 'cct-role lab', p.label), el('span', 'cct-name', p.name), el('span', 'cct-sub', p.projects + ' · ' + years));
    b.append(ring(avatar(p.name, p.photo, 44), count(p.id)), t);
    b.onclick = () => onPin({ pid: p.id, label: p.label, origin: 'strip' });
    return b;
  };
  crewTiles.replaceChildren(...slots.slice(0, 2).map((p, i) => tile(p, i, 'crew')));
  castTiles.replaceChildren(...slots.slice(2).map((p, i) => tile(p, i, 'cast')));

  /* ---- drawer ---- */
  drawer.hidden = !pin;
  /* Connections: every ringed collaborator, ranked by projects together. The stepper walks this list and wraps. */
  const ranked = pin ? rankedConnections(profile, vis) : [];
  const at = pin ? ranked.findIndex((p) => p.id === pin.pid) : -1;
  const step =
    ranked.length > 1 || (ranked.length === 1 && at < 0)
      ? (d) => {
          const j = at < 0 ? (d > 0 ? 0 : ranked.length - 1) : (at + d + ranked.length) % ranked.length;
          const p = ranked[j];
          onPin({ pid: p.id, label: connectionLabel(profile, p.id, vis), origin: 'step' }, d > 0 ? '.dr-next' : '.dr-prev');
        }
      : null;
  if (pin) renderDrawer(drawer, profile, pin, groups, { onClose, href, step, rank: at + 1, total: ranked.length });

  /* ---- overview: a CSS grid of N equal tracks (repeat(N, minmax(0, 1fr)), 2px gaps), so squares are equidistant by
     construction and nothing has a fixed width. Row 1 squares, row 2 shared-film ticks, row 3 labels (a label spans k
     tracks so it has room; labels are thinned so they never collide). The viewport box is an overlay in track units. ---- */
  const N = cols.length;
  const GAP = 2;
  ovi.replaceChildren();
  ovi.style.gridTemplateColumns = N ? 'repeat(' + N + ', minmax(0, 1fr))' : 'none';
  const ovW = ov.clientWidth || 600;
  const cellW = N ? (ovW - GAP * (N - 1)) / N : 0;
  const labelSpan = (text) => Math.max(1, Math.ceil((text.length * 6.2 + 10) / (cellW + GAP))); // mono 10px ≈ 6.2px/char
  const at2 = (node, col, row, n = 1) => {
    node.style.gridColumn = col + 1 + ' / span ' + n;
    node.style.gridRow = String(row);
    ovi.appendChild(node);
  };
  cols.forEach((c, i) => {
    const r = el('div', 'ob ' + typeOf(c.w));
    r.title = (order === 'pop' ? '#' + (i + 1) + ' · ' : '') + c.w.title + ' (' + Math.floor(c.d) + ')';
    at2(r, i, 1);
    if (shared.has(c.w.id)) at2(el('div', 'osh'), i, 2);
  });
  /* Chronological: years at the first column of each year. Popularity: rank landmarks #1, #10, #20, … */
  const wanted = cols
    .map((c, i) => (order === 'pop' ? (i === 0 || (i + 1) % 10 === 0 ? '#' + (i + 1) : '') : c.yearStart ? String(Math.floor(c.d)) : ''))
    .map((label, i) => [i, label])
    .filter(([, label]) => label);
  let free = 0;
  wanted.forEach(([i, label]) => {
    const k = labelSpan(label);
    if (i < free || i + k > N) return;
    at2(el('div', 'oy', label), i, 3, k);
    free = i + k;
  });

  function updVp() {
    if (!N) {
      vp.style.width = '0';
      return;
    }
    let visW = sc.clientWidth - LAB_W;
    if (!drawer.hidden) visW -= Math.max(0, sc.getBoundingClientRect().right - drawer.getBoundingClientRect().left);
    const v = Math.min(N, Math.max(0.5, visW / COL_W));
    const x = Math.min(sc.scrollLeft / COL_W, N - v);
    const pitch = '(100% + ' + GAP + 'px) / ' + N;
    vp.style.left = 'calc(' + pitch + ' * ' + x.toFixed(4) + ')';
    vp.style.width = 'calc(' + pitch + ' * ' + v.toFixed(4) + ' - ' + GAP + 'px)';
  }
  sc.onscroll = updVp;
  updVp();

  let dragOff = null;
  const colAt = (e) => ((e.clientX - ov.getBoundingClientRect().left) / ((ov.clientWidth || 1) + GAP)) * N;
  const apply = (x) => (sc.scrollLeft = (x - dragOff) * COL_W);
  ov.onpointerdown = (e) => {
    if (!N) return;
    ov.setPointerCapture(e.pointerId);
    const x = colAt(e);
    const vl = sc.scrollLeft / COL_W;
    const vw = Math.max(0.5, (sc.clientWidth - LAB_W) / COL_W);
    if (x >= vl && x <= vl + vw) dragOff = x - vl;
    else {
      dragOff = vw / 2;
      apply(x);
    }
    ov.classList.add('grabbing');
  };
  ov.onpointermove = (e) => {
    if (dragOff !== null) apply(colAt(e));
  };
  const end = () => {
    dragOff = null;
    ov.classList.remove('grabbing');
  };
  ov.onpointerup = end;
  ov.onpointercancel = end;

  st.textContent = works.length ? hint : 'Nothing to show. Turn on Film, TV or Minor above.';
  return { updVp };
}

function poster(w, wd, ht) {
  const url = w.poster ? img(w.poster, 'w185') : null;
  const po = el('div', 'po', url ? undefined : ini3(w.title));
  po.style.width = wd + 'px';
  po.style.height = ht + 'px';
  if (url) {
    const im = document.createElement('img');
    im.src = url;
    im.alt = '';
    im.loading = 'lazy';
    po.appendChild(im);
  } else if (COLOR_FACES) po.style.background = tint(w.title);
  return po;
}

/*
 * Shared projects drawer: header (41px, lines up with the PROJECT row line), person block, one row per shared
 * project (year ascending), and a footer link to the person's profile. All data comes from the loaded profile.
 */
function renderDrawer(dr, profile, pin, groups, { onClose, href, step, rank, total }) {
  const info = profile.people.get(pin.pid) || {};
  const name = info.name || '';
  dr.replaceChildren();
  const head = el('div', 'dr-head');
  const x = el('button', 'dr-x', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close shared projects');
  x.onclick = onClose;
  /* ‹ rank / total › : steps through the ranked connections. Arrow keys step while focus is in the drawer. */
  const tools = el('div', 'dr-tools');
  const stepBtn = (cls, txt, label, d) => {
    const b = el('button', 'dr-cell ' + cls, txt);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    if (step) b.onclick = () => step(d);
    else b.disabled = true;
    return b;
  };
  const counter = el('div', 'dr-count', (rank ? rank : '–') + ' / ' + total);
  counter.setAttribute('aria-label', rank ? 'Connection ' + rank + ' of ' + total : total + ' connections');
  tools.append(stepBtn('dr-prev', '‹', 'Previous connection', -1), counter, stepBtn('dr-next', '›', 'Next connection', 1));
  dr.onkeydown = (e) => {
    if (!step || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  };
  x.classList.add('dr-cell');
  tools.append(x);
  head.append(el('h2', 'lab', 'Shared projects'), tools);

  const body = el('div', 'dr-body');
  const who = el('div', 'dr-who');
  const av = ring(avatar(name, info.photo, 64), groups.length);
  const t = el('div', 'dr-wt');
  const nm = el('h3', 'dr-name', name);
  nm.id = 'dr-name';
  const yrs = groups.length ? span(Math.min(...groups.map((g) => g.first)), Math.max(...groups.map((g) => g.last))) : '';
  t.append(
    el('div', 'lab dr-role', pin.label || ''),
    nm,
    el('div', 'dr-sum', groups.length ? 'Together in ' + groups.length + (groups.length === 1 ? ' project' : ' projects') + ' · ' + yrs : 'No shared projects in this view')
  );
  if (rank) t.append(el('div', 'dr-rank', 'Connection ' + rank + ' of ' + total + ' · ranked by projects together'));
  who.append(av, t);
  body.append(who);

  const rootFirst = firstName(profile.name);
  const theirFirst = firstName(name);
  groups.forEach((g) => {
    const a0 = g.apps[0];
    const w = a0.work;
    const r = el('div', 'dr-row ' + typeOf(w));
    const tx = el('div', 'dr-rt');
    const kind = w.kind === 'tv' ? 'TV' : 'Film';
    const many = g.isCollection && g.apps.length > 1 ? ' · ' + g.apps.length + ' films' : '';
    tx.append(el('div', 'dr-cap', kind + ' · ' + span(g.first, g.last) + many), el('div', 'dr-title', g.name));
    if (w.role) tx.append(el('div', 'dr-line', rootFirst + ': ' + w.role));
    const theirs = (a0.roles && a0.roles.length ? a0.roles : [a0.role]).filter(Boolean).join(' · ');
    if (theirs) tx.append(el('div', 'dr-line', theirFirst + ': ' + theirs));
    r.append(poster(w, 64, 96), tx);
    body.append(r);
  });

  const foot = el('a', 'dr-foot');
  foot.href = href(pin.pid);
  foot.append(el('span', null, 'View ' + name + '’s profile'), el('span', 'dr-arr', '→'));
  dr.setAttribute('aria-labelledby', 'dr-name');
  dr.append(head, body, foot);
}
