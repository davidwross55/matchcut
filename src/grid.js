import { img } from './tmdb.js';
import { projectsWith, closestCollaborators } from './model.js';

const TINTS = [
  'rgba(143,136,234,.30)',
  'rgba(53,184,143,.28)',
  'rgba(224,120,80,.28)',
  'rgba(80,150,230,.28)',
  'rgba(210,150,50,.30)',
];
const COL_W = 176;
const GAP_W = 14;
const LAB_W = 96;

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

function avatar(name, photo, square, size) {
  const a = el('div', 'av' + (square ? ' sq' : ''));
  if (size) {
    a.style.width = size + 'px';
    a.style.height = size + 'px';
    a.style.fontSize = Math.round(size * 0.36) + 'px';
  }
  const fallback = () => {
    a.textContent = ini(name);
    a.style.background = TINTS[hash(name) % 5];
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

export function draw(ui, profile, opts) {
  const { sc, wr, ov, ovi, vp, card, st, chip, strip } = ui;
  const { tv, crew, prev, onOpen, hint } = opts;

  const works = profile.works.filter((w) => tv || w.kind !== 'tv');
  const vis = new Set(works.map((w) => w.id));
  const titleOf = new Map(profile.works.map((w) => [w.id, w.title]));
  const yearOf = new Map(profile.works.map((w) => [w.id, Math.floor(w.d)]));
  const keyOf = new Map();
  const laneOf = new Map();
  const isActor = profile.dept === 'Acting' || !profile.dept;

  const projCache = new Map();
  const projects = (pid) => {
    if (!projCache.has(pid)) projCache.set(pid, projectsWith(profile, pid, vis));
    return projCache.get(pid);
  };
  const count = (pid) => projects(pid).length;
  const appsOf = (pid) => (profile.byPerson.get(pid) || []).filter((x) => vis.has(x.wid));

  works.forEach((w) => {
    Object.entries(w.lanes).forEach(([lane, list]) => {
      list.forEach((p) => {
        keyOf.set(String(p.id), p.id);
        const s = laneOf.get(p.id) || new Set();
        s.add(lane);
        laneOf.set(p.id, s);
      });
    });
  });

  const bridge = new Map();
  const shared = new Set();
  const sharedTitles = [];
  if (prev) {
    const prevTitles = new Map(prev.works.map((w) => [w.id, w.title]));
    profile.works.forEach((w) => {
      if (prevTitles.has(w.id)) {
        shared.add(w.id);
        sharedTitles.push(w.title);
      }
    });
    const seen = new Set();
    works.forEach((w) =>
      Object.values(w.lanes)
        .flat()
        .forEach((p) => {
          if (seen.has(p.id) || String(p.id) === String(prev.id) || String(p.id) === String(profile.id)) return;
          seen.add(p.id);
          const pa = prev.byPerson.get(p.id);
          const pb = profile.byPerson.get(p.id);
          if (!pa || !pb) return;
          const common = pb.some((x) => shared.has(x.wid) && pa.some((y) => y.wid === x.wid));
          if (common) return;
          bridge.set(p.id, {
            name: p.name,
            curT: [...new Set(pb.map((x) => titleOf.get(x.wid)))],
            prevT: [...new Set(pa.map((x) => prevTitles.get(x.wid)))],
          });
        })
    );
  }

  chip.replaceChildren();
  if (prev) {
    chip.hidden = false;
    chip.append('Shared with ' + prev.name + ': ' + (sharedTitles.join(', ') || 'none'));
    const list = [...bridge.entries()]
      .sort((a, b) => b[1].curT.length + b[1].prevT.length - (a[1].curT.length + a[1].prevT.length))
      .slice(0, 8);
    if (list.length) {
      chip.append('  ·  Other bridges: ');
      list.forEach(([pid, b], i) => {
        const s = el('span', 'bl');
        const lanes = laneOf.get(pid);
        const crewOnly = lanes && [...lanes].every((l) => l === 'dp' || l === 'mu');
        s.textContent = b.name + ' (' + b.curT.slice(0, 2).join(', ') + ' · ' + b.prevT.slice(0, 2).join(', ') + ')' + (crewOnly && !crew ? ' [turn on Crew]' : '');
        s.onmouseenter = () => hiPerson(pid, null);
        s.onmouseleave = clear;
        chip.append(s);
        if (i < list.length - 1) chip.append(', ');
      });
    }
  } else chip.hidden = true;

  const items = [];
  works.forEach((w) => {
    if (w.seasons) w.seasons.forEach((s, i) => items.push({ w, d: s.d, sub: s.label, first: i === 0 }));
    else items.push({ w, d: w.d, first: true });
  });
  items.sort((a, b) => a.d - b.d);
  const cols = [];
  let py = null;
  items.forEach((it) => {
    const y = Math.floor(it.d);
    if (py !== null) for (let g = 0; g < Math.min(y - py - 1, 8); g++) cols.push({ gap: true });
    it.yearStart = py !== y;
    cols.push(it);
    py = y;
  });
  const widths = cols.map((c) => (c.gap ? GAP_W : COL_W));

  const grid = el('div', 'gr');
  grid.style.gridTemplateColumns = LAB_W + 'px ' + widths.map((w) => w + 'px').join(' ');

  function person(p, wid, square) {
    const n = el('div', 'pp' + (bridge.has(p.id) ? ' bg' : ''));
    n.dataset.pid = String(p.id);
    n.dataset.wid = wid;
    const a = avatar(p.name, p.photo, square);
    const c = count(p.id);
    if (c >= 2) {
      a.classList.add('r' + Math.min(c, 4));
      a.appendChild(el('span', 'pip', String(c)));
    }
    n.append(a, el('div', 'nmx', p.name));
    return n;
  }

  function row(label, fn, labelNode, rule) {
    const l = el('div', 'lb');
    if (labelNode) l.appendChild(labelNode);
    else l.textContent = label;
    if (rule) l.classList.add('rule');
    grid.appendChild(l);
    cols.forEach((c, i) => {
      const cell = el('div', 'c');
      if (rule) cell.classList.add('rule');
      if (c.gap) cell.classList.add('gapc');
      else fn(cell, c, i);
      grid.appendChild(cell);
    });
  }

  row('', (cell, c, i) => {
    cell.appendChild(el('div', 'yr', c.yearStart ? String(Math.floor(c.d)) : ''));
    const nx = cols[i + 1];
    const cont = nx && !nx.gap && !nx.yearStart;
    const bar = el('div', 'ybar');
    bar.style.marginLeft = c.yearStart ? '0' : '-8px';
    bar.style.marginRight = cont ? '-6px' : '6px';
    cell.appendChild(bar);
  });

  const rootNode = el('div', 'rootn');
  rootNode.append(avatar(profile.name, profile.photo, false, 44), el('div', 'rootname', profile.name));
  row(
    '',
    (cell, c) => {
      const id = c.w.id;
      cell.classList.add('hd', c.w.kind === 'tv' ? 'tvc' : 'filmc');
      cell.dataset.wid = id;
      let po;
      const url = c.w.poster ? img(c.w.poster, 'w154') : null;
      if (url) {
        po = el('div', 'po');
        const im = document.createElement('img');
        im.src = url;
        im.alt = '';
        im.loading = 'lazy';
        po.appendChild(im);
      } else {
        po = el('div', 'po', ini3(c.w.title));
        po.style.background = TINTS[hash(c.w.title) % 5];
      }
      if (shared.has(id)) po.classList.add('shared');
      cell.appendChild(po);
      cell.appendChild(el('div', 'tt', c.w.title));
      if (c.sub) cell.appendChild(el('div', 'rl', c.sub));
      if (c.w.role && c.first) cell.appendChild(el('div', 'rl', c.w.role));
    },
    rootNode
  );

  const lanes = [
    ['cast', isActor ? 'Co-starring' : 'Starring', false],
    ['dir', 'Directed by', false],
    ['wri', 'Written by', false],
  ];
  if (crew) lanes.push(['dp', 'Camera', true], ['mu', 'Music by', true]);
  lanes.forEach(([key, label, square]) => {
    if (!cols.some((c) => !c.gap && c.first && c.w.lanes[key].length)) return;
    row(
      label,
      (cell, c) => {
        if (!c.first) return;
        c.w.lanes[key].forEach((p) => cell.appendChild(person(p, c.w.id, square)));
      },
      null,
      true
    );
  });

  if (cols.some((c) => !c.gap && c.first && c.w.studio)) {
    row(
      'Produced by',
      (cell, c) => {
        if (c.first && c.w.studio) cell.appendChild(el('div', 'co', c.w.studio.name));
      },
      null,
      true
    );
  }

  sc.replaceChildren(grid);
  card.style.display = 'none';

  /* ---- closest collaborators strip: 3x2 grid, column 1 = director over cinematographer, columns 2-3 = four co-stars.
     Slots fill column by column; an empty slot keeps its space. Hover rings the person's appearances in the grid. ---- */
  strip.replaceChildren();
  const ccRows = closestCollaborators(profile, vis);
  strip.hidden = !ccRows.some((r) => r.people.length);
  if (!strip.hidden) {
    const body = el('div', 'cc-grid');
    ccRows.forEach((r) => {
      for (let i = 0; i < r.n; i++) {
        const p = r.people[i];
        if (!p) {
          body.append(el('div', 'cc-empty'));
          continue;
        }
        const b = el('button', 'cc');
        b.type = 'button';
        const years = p.first === p.last ? String(p.first) : p.first + '–' + p.last;
        const t = el('span', 'cc-t');
        t.append(el('span', 'cc-name', p.name), el('span', 'cc-meta', r.label + ' · ' + p.projects + ' projects · ' + years));
        b.append(avatar(p.name, p.photo, false), t);
        const on = () => {
          card.style.display = 'none';
          hiPerson(p.id, null, false);
          st.textContent = p.name + ' · ' + p.projects + ' projects with ' + profile.name + ' · ' + years;
        };
        b.onmouseenter = on;
        b.onfocus = on;
        b.onmouseleave = clear;
        b.onblur = clear;
        b.onclick = () => onOpen(p.id, p.name);
        body.append(b);
      }
    });
    strip.append(el('div', 'cc-title', 'Closest collaborators'), body);
  }

  function clear() {
    sc.querySelectorAll('.dim,.ring').forEach((n) => n.classList.remove('dim', 'ring'));
    card.style.display = 'none';
    st.textContent = hint;
  }
  function hiPerson(pid, hoverWid, dim = true) {
    const key = String(pid);
    const wids = new Set(appsOf(pid).map((a) => a.wid));
    sc.querySelectorAll('.pp').forEach((n) => {
      const same = n.dataset.pid === key;
      n.classList.toggle('dim', dim && !same);
      n.classList.toggle('ring', same && n.dataset.wid !== hoverWid);
    });
    sc.querySelectorAll('.hd').forEach((n) => n.classList.toggle('dim', dim && !wids.has(n.dataset.wid)));
  }
  function hiFilm(wid) {
    sc.querySelectorAll('.pp').forEach((n) => n.classList.toggle('dim', n.dataset.wid !== wid));
    sc.querySelectorAll('.hd').forEach((n) => n.classList.toggle('dim', n.dataset.wid !== wid));
  }
  function showCard(node) {
    const pid = keyOf.get(node.dataset.pid);
    const wid = node.dataset.wid;
    const info = profile.people.get(pid) || { name: node.querySelector('.nmx').textContent, photo: null };
    const here = appsOf(pid).find((a) => a.wid === wid);
    const groups = projects(pid);
    const n = groups.length;
    const films = groups.reduce((s, g) => s + g.apps.length, 0);
    card.replaceChildren();
    const head = el('div', 'ch-head');
    const t = el('div');
    t.append(el('div', 'ch-name', info.name));
    if (here && here.role) t.append(el('div', 'ch-role', here.role));
    t.append(el('div', 'ch-film', titleOf.get(wid) + ' (' + yearOf.get(wid) + ')'));
    head.append(avatar(info.name, info.photo, false, 46), t);
    card.append(head);
    const sec = el('div', 'ch-sec');
    sec.append(el('div', 'ch-lab', n > 1 || films > 1 ? n + (n === 1 ? ' project' : ' projects') + ' together' : 'Only one film with ' + profile.name));
    if (n > 1 || films > 1) {
      groups.slice(0, 8).forEach((g) => {
        if (g.isCollection && g.apps.length > 1) sec.append(el('div', 'ch-line', g.name + ' · ' + g.apps.length + ' films'));
        else {
          const a = g.apps[0];
          sec.append(el('div', 'ch-line', titleOf.get(a.wid) + ' (' + yearOf.get(a.wid) + ')' + (a.role ? ' · ' + a.role : '')));
        }
      });
      if (n > 8) sec.append(el('div', 'ch-line mut', '+' + (n - 8) + ' more'));
    }
    card.append(sec, el('div', 'ch-hint', 'Click to open their page'));
    const a = wr.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    card.style.display = 'block';
    card.style.left = Math.max(0, Math.min(b.left - a.left + 20, a.width - 290)) + 'px';
    card.style.top = b.bottom - a.top + 6 + 'px';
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

  const tot = widths.reduce((a, b) => a + b, 0);
  let scale = 1;
  let vwidth = 0;
  function updVp() {
    vwidth = Math.min((sc.clientWidth - LAB_W) * scale, ov.clientWidth);
    vp.style.left = sc.scrollLeft * scale + 'px';
    vp.style.width = Math.max(8, vwidth) + 'px';
  }
  ovi.replaceChildren();
  scale = (ov.clientWidth || 600) / tot;
  let off = 0;
  let lastX = -99;
  cols.forEach((c, i) => {
    const w = widths[i];
    if (!c.gap) {
      const r = el('div', 'ob ' + (c.w.kind === 'tv' ? 'tv' : 'film'));
      r.style.left = off * scale + 'px';
      r.style.width = Math.max(3, w * scale - 1.5) + 'px';
      r.title = c.w.title + ' (' + Math.floor(c.d) + ')';
      ovi.appendChild(r);
      const y = Math.floor(c.d);
      const x = off * scale;
      if (c.yearStart && (y % 5 === 0 || i === 0) && x - lastX > 36) {
        const t = el('div', 'oy', String(y));
        t.style.left = x + 'px';
        ovi.appendChild(t);
        lastX = x;
      }
    }
    off += w;
  });
  sc.onscroll = updVp;
  updVp();

  let dragOff = null;
  const xIn = (e) => e.clientX - ov.getBoundingClientRect().left;
  const apply = (x) => {
    sc.scrollLeft = (x - dragOff) / scale;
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

  st.textContent = hint;
  return { hidden: profile.works.filter((w) => w.kind === 'tv').length };
}
