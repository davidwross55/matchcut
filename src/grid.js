import { img } from './tmdb.js';
import { projectsWith, closestCollaborators, sideRoles, projectCount, lifeSpan, visibleCast } from './model.js';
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

export function draw(ui, profile, opts) {
  const { sc, wr, ov, ovi, vp, card, st, strip, key, range } = ui;
  const { show, onToggle, castExpanded, onToggleCast, onOpen, hint } = opts;

  /* ---- key: type filter chips with live counts, then the ring legend ---- */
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
  const rings = el('div', 'rk lab');
  rings.append(el('span', null, 'Together in'));
  [
    [2, '2'],
    [3, '3'],
    [4, '4+'],
  ].forEach(([n, label]) => {
    const r = el('span', 'rki');
    r.append(el('i', 'rs r' + n), label);
    rings.append(r);
  });
  key.append(chips, rings);

  const works = profile.works.filter((w) => show[typeOf(w)]);
  const vis = new Set(works.map((w) => w.id));
  const titleOf = new Map(profile.works.map((w) => [w.id, w.title]));
  const yearOf = new Map(profile.works.map((w) => [w.id, Math.floor(w.d)]));
  const keyOf = new Map();
  const isActor = profile.dept === 'Acting' || !profile.dept;

  const projCache = new Map();
  const projects = (pid) => {
    if (!projCache.has(pid)) projCache.set(pid, projectsWith(profile, pid, vis));
    return projCache.get(pid);
  };
  const count = (pid) => projects(pid).length;
  const appsOf = (pid) => (profile.byPerson.get(pid) || []).filter((x) => vis.has(x.wid));

  works.forEach((w) => {
    Object.values(w.lanes).forEach((list) => list.forEach((p) => keyOf.set(String(p.id), p.id)));
  });

  /* Uniform 220px columns, no spacers for empty years: the year shows on the first column of each year. */
  const cols = [];
  works.forEach((w) => {
    if (w.seasons) w.seasons.forEach((s, i) => cols.push({ w, d: s.d, sub: s.label, first: i === 0 }));
    else cols.push({ w, d: w.d, first: true });
  });
  cols.sort((a, b) => a.d - b.d);
  cols.forEach((c, i) => (c.yearStart = i === 0 || Math.floor(cols[i - 1].d) !== Math.floor(c.d)));
  const yrs = cols.map((c) => Math.floor(c.d));
  range.textContent = cols.length ? span(yrs[0], yrs[yrs.length - 1]).replace('–', ' – ') : '';

  const grid = el('div', 'gr');
  grid.style.gridTemplateColumns = LAB_W + 'px repeat(' + cols.length + ', ' + COL_W + 'px)';

  function person(p, wid, sub) {
    const n = el('div', 'pp');
    n.dataset.pid = String(p.id);
    n.dataset.wid = wid;
    const a = avatar(p.name, p.photo);
    const c = count(p.id);
    if (c >= 2) {
      a.classList.add('r' + Math.min(c, 4));
      a.appendChild(el('span', 'pip', String(c)));
    }
    const t = el('div', 'pt');
    t.append(el('div', 'nmx', p.name));
    if (sub) t.append(el('div', 'psub', sub));
    n.append(a, t);
    return n;
  }

  function row(label, fn, opt = {}) {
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

  row('', (cell, c) => cell.appendChild(el('div', 'yr', c.yearStart ? String(Math.floor(c.d)) : '')), { cls: 'yrow' });

  row(
    'Project',
    (cell, c) => {
      const id = c.w.id;
      cell.classList.add('hd', typeOf(c.w) + 'c');
      cell.dataset.wid = id;
      const box = el('div', 'hdb');
      let po;
      const url = c.w.poster ? img(c.w.poster, 'w185') : null;
      if (url) {
        po = el('div', 'po');
        const im = document.createElement('img');
        im.src = url;
        im.alt = '';
        im.loading = 'lazy';
        po.appendChild(im);
      } else {
        po = el('div', 'po', ini3(c.w.title));
        if (COLOR_FACES) po.style.background = tint(c.w.title);
      }
      box.append(po, el('div', 'tt', c.w.title));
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
        list.forEach((p) => cell.appendChild(person(p, c.w.id, lane === 'cast' && /^as /.test(p.role || '') ? p.role : null)));
      },
      { labelNode, cls: 'rule lane' }
    );
  });

  if (cols.some((c) => c.first && c.w.studio)) {
    row(
      'Produced by',
      (cell, c) => {
        if (!c.first || !c.w.studio) return;
        const co = el('div', 'co', c.w.studio.name);
        co.dataset.wid = c.w.id;
        cell.appendChild(co);
      },
      { cls: 'rule lane' }
    );
  }

  sc.replaceChildren(grid);
  card.style.display = 'none';

  /* ---- closest collaborators: CREW = slots 0-1 (role pair from sideRoles), CAST = slots 2-5 column-first.
     Empty slots keep their space. Hover rings the person's appearances and outlines their posters. ---- */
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
    const years = span(p.first, p.last);
    b.setAttribute('aria-label', p.label + ' ' + p.name + ', ' + p.projects + ' projects together, ' + years);
    const t = el('span', 'cct-t');
    t.append(el('span', 'cct-role lab', p.label), el('span', 'cct-name', p.name), el('span', 'cct-sub', p.projects + ' · ' + years));
    b.append(avatar(p.name, p.photo, 44), t);
    const on = () => {
      card.style.display = 'none';
      hiPerson(p.id, null);
      litPosters(p.id);
      st.textContent = p.name + ' · ' + p.projects + ' projects with ' + profile.name + ' · ' + years;
    };
    b.onmouseenter = on;
    b.onfocus = on;
    b.onmouseleave = clear;
    b.onblur = clear;
    b.onclick = () => onOpen(p.id, p.name);
    return b;
  };
  crewTiles.replaceChildren(...slots.slice(0, 2).map((p, i) => tile(p, i, 'crew')));
  castTiles.replaceChildren(...slots.slice(2).map((p, i) => tile(p, i, 'cast')));

  function clear() {
    sc.querySelectorAll('.dim,.ring,.lit').forEach((n) => n.classList.remove('dim', 'ring', 'lit'));
    card.style.display = 'none';
    st.textContent = works.length ? hint : EMPTY;
  }
  /* Person hover: white ring on the person's appearances in other works (hoverWid excluded). Nothing fades. */
  function hiPerson(pid, hoverWid) {
    const k = String(pid);
    sc.querySelectorAll('.pp').forEach((n) => n.classList.toggle('ring', n.dataset.pid === k && n.dataset.wid !== hoverWid));
  }
  /* Strip hover: outline the poster of every visible work the person is in. Needed because some strip
     roles (e.g. editors) have no grid lane to ring. Used for all strip tiles; no dimming. */
  function litPosters(pid) {
    const wids = new Set(appsOf(pid).map((x) => x.wid));
    sc.querySelectorAll('.hd').forEach((n) => {
      const po = n.querySelector('.po');
      if (po) po.classList.toggle('lit', wids.has(n.dataset.wid));
    });
  }
  /* Film hover (poster/title block) is the only hover that dims: every other column fades. */
  function hiFilm(wid) {
    sc.querySelectorAll('[data-wid]').forEach((n) => n.classList.toggle('dim', n.dataset.wid !== wid));
  }
  function showCard(node) {
    const pid = keyOf.get(node.dataset.pid);
    const wid = node.dataset.wid;
    const info = profile.people.get(pid) || { name: node.querySelector('.nmx').textContent, photo: null };
    const here = appsOf(pid).find((x) => x.wid === wid);
    const groups = projects(pid);
    const n = groups.length;
    const films = groups.reduce((s, g) => s + g.apps.length, 0);
    card.replaceChildren();
    const head = el('div', 'ch-head');
    const t = el('div');
    t.append(el('div', 'ch-name', info.name));
    if (here && here.role) t.append(el('div', 'ch-role', here.role));
    t.append(el('div', 'ch-film', titleOf.get(wid) + ' (' + yearOf.get(wid) + ')'));
    head.append(avatar(info.name, info.photo, 46), t);
    card.append(head);
    const sec = el('div', 'ch-sec');
    sec.append(el('div', 'ch-lab lab', n > 1 || films > 1 ? n + (n === 1 ? ' project' : ' projects') + ' together' : 'Only one film with ' + profile.name));
    if (n > 1 || films > 1) {
      groups.slice(0, 8).forEach((g) => {
        if (g.isCollection && g.apps.length > 1) sec.append(el('div', 'ch-line', g.name + ' · ' + g.apps.length + ' films'));
        else {
          const x = g.apps[0];
          sec.append(el('div', 'ch-line', titleOf.get(x.wid) + ' (' + yearOf.get(x.wid) + ')' + (x.role ? ' · ' + x.role : '')));
        }
      });
      if (n > 8) sec.append(el('div', 'ch-line mut', '+' + (n - 8) + ' more'));
    }
    card.append(sec, el('div', 'ch-hint', 'Click to open their page'));
    const r = wr.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    card.style.display = 'block';
    card.style.left = Math.max(0, Math.min(b.left - r.left + 20, r.width - 300)) + 'px';
    card.style.top = b.bottom - r.top + 8 + 'px';
    st.textContent = info.name + ' · ' + n + (n === 1 ? ' project' : ' projects') + ' with ' + profile.name;
  }

  let curPP = null;
  wr.onmouseover = (e) => {
    const pp = e.target.closest('.pp');
    const hd = e.target.closest('.hd');
    if (pp) {
      if (pp === curPP) return;
      curPP = pp;
      hiPerson(keyOf.get(pp.dataset.pid), pp.dataset.wid);
      showCard(pp);
    } else {
      curPP = null;
      clear();
      if (hd) {
        hiFilm(hd.dataset.wid);
        st.textContent = titleOf.get(hd.dataset.wid) + ' (' + yearOf.get(hd.dataset.wid) + ')';
      }
    }
  };
  wr.onmouseleave = () => {
    curPP = null;
    clear();
  };
  wr.onclick = (e) => {
    const pp = e.target.closest('.pp');
    if (pp) onOpen(keyOf.get(pp.dataset.pid), pp.querySelector('.nmx').textContent);
  };

  /* ---- overview: one block per column (each 1/N of the width, block = 208/220 of its slot), year ticks under
     the first column of each year, and a viewport box covering the visible fraction of the timeline. ---- */
  const tot = cols.length * COL_W;
  ovi.replaceChildren();
  const ovW = ov.clientWidth || 600;
  const scale = tot ? ovW / tot : 0;
  let lastX = -99;
  cols.forEach((c, i) => {
    const x = i * COL_W * scale;
    const r = el('div', 'ob ' + typeOf(c.w));
    r.style.left = x + 'px';
    r.style.width = Math.max(2, ((COL_W - 12) / COL_W) * COL_W * scale) + 'px';
    r.title = c.w.title + ' (' + Math.floor(c.d) + ')';
    ovi.appendChild(r);
    if (c.yearStart && x - lastX >= 40) {
      const t = el('div', 'oy', String(Math.floor(c.d)));
      t.style.left = x + 'px';
      ovi.appendChild(t);
      lastX = x;
    }
  });
  let vwidth = 0;
  function updVp() {
    vwidth = Math.min(Math.max(0, sc.clientWidth - LAB_W) * scale, ovW);
    vp.style.left = sc.scrollLeft * scale + 'px';
    vp.style.width = Math.max(8, vwidth) + 'px';
  }
  sc.onscroll = updVp;
  updVp();

  let dragOff = null;
  const xIn = (e) => e.clientX - ov.getBoundingClientRect().left;
  const apply = (x) => {
    if (scale) sc.scrollLeft = (x - dragOff) / scale;
  };
  ov.onpointerdown = (e) => {
    ov.setPointerCapture(e.pointerId);
    const x = xIn(e);
    const vl = sc.scrollLeft * scale;
    if (x >= vl && x <= vl + vwidth) dragOff = x - vl;
    else {
      dragOff = vwidth / 2;
      apply(x);
    }
    ov.classList.add('grabbing');
  };
  ov.onpointermove = (e) => {
    if (dragOff !== null) apply(xIn(e));
  };
  const end = () => {
    dragOff = null;
    ov.classList.remove('grabbing');
  };
  ov.onpointerup = end;
  ov.onpointercancel = end;

  st.textContent = works.length ? hint : EMPTY;
}

const EMPTY = 'Nothing to show. Turn on Film, TV or Minor above.';
