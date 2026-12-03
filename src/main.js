import './styles.css';
import { APP_NAME, DEMO } from './config.js';
import { search, getProfile, cachedProfile } from './data.js';
import { img } from './tmdb.js';
import { draw } from './grid.js';

const app = document.getElementById('app');
const HINT = 'Hover a face to see their other films with ' + 'this person · click to open their page';
const state = { trail: [], tv: false, crew: false, token: 0 };

const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
const go = (id) => {
  location.hash = '#/p/' + encodeURIComponent(id);
};

/* ---------- search box (shared by landing + header) ---------- */
function searchBox(compact) {
  const box = el('div', 'sb' + (compact ? ' compact' : ''));
  const input = el('input');
  input.type = 'search';
  input.placeholder = 'Search an actor, director, writer…';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Search people');
  const list = el('div', 'sl');
  list.hidden = true;
  box.append(input, list);

  const run = debounce(async () => {
    const q = input.value.trim();
    if (q.length < 2) {
      list.hidden = true;
      return;
    }
    let res = [];
    try {
      res = await search(q);
    } catch (e) {
      list.replaceChildren(el('div', 'sn', 'Search failed: ' + e.message));
      list.hidden = false;
      return;
    }
    if (input.value.trim() !== q) return;
    list.replaceChildren();
    if (!res.length) list.append(el('div', 'sn', 'No one found for “' + q + '”'));
    res.forEach((r) => {
      const b = el('button', 'si');
      b.type = 'button';
      const a = el('span', 'sa');
      if (r.photo) {
        const i = document.createElement('img');
        i.src = r.photo.startsWith('/') ? img(r.photo, 'w92') : r.photo;
        i.alt = '';
        a.appendChild(i);
      } else a.textContent = (r.name || '?')[0];
      const t = el('span', 'st2');
      t.append(el('span', 'sname', r.name), el('span', 'smeta', [r.dept, (r.known || []).join(', ')].filter(Boolean).join(' · ')));
      b.append(a, t);
      b.onclick = () => {
        state.trail = [];
        list.hidden = true;
        input.value = '';
        go(r.id);
      };
      list.append(b);
    });
    list.hidden = false;
  }, 250);
  input.oninput = run;
  input.onkeydown = (e) => {
    if (e.key === 'Escape') list.hidden = true;
    if (e.key === 'Enter') {
      const f = list.querySelector('.si');
      if (f) f.click();
    }
  };
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target)) list.hidden = true;
  });
  return { box, input };
}

function footer() {
  const f = el('footer', 'ft');
  f.append(
    el('span', null, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'),
    el('span', null, 'Film and TV data © TMDB')
  );
  return f;
}
function demoBanner() {
  if (!DEMO) return null;
  return el('div', 'demo', 'Demo mode — showing sample data for two people. Add VITE_TMDB_TOKEN to .env to search everyone.');
}

/* ---------- landing ---------- */
function landing() {
  state.token++;
  app.replaceChildren();
  const w = el('main', 'land');
  const b = demoBanner();
  if (b) app.append(b);
  w.append(el('h1', 'brand', APP_NAME), el('p', 'tag', 'Follow a career, film by film. See who they worked with, and who connects one person to another.'));
  const { box, input } = searchBox(false);
  w.append(box);
  const q = el('div', 'quick');
  q.append(el('span', 'ql', 'Try'));
  ['Robert Pattinson', 'Elizabeth Debicki', 'Greta Gerwig', 'Roger Deakins'].forEach((n) => {
    const bt = el('button', 'qb', n);
    bt.type = 'button';
    bt.onclick = () => {
      input.value = n;
      input.dispatchEvent(new Event('input'));
      input.focus();
    };
    q.append(bt);
  });
  w.append(q);
  app.append(w, footer());
  input.focus();
}

/* ---------- profile ---------- */
async function profilePage(id) {
  const my = ++state.token;
  app.replaceChildren();
  const b = demoBanner();
  if (b) app.append(b);

  const head = el('header', 'hd2');
  const home = el('a', 'logo', APP_NAME);
  home.href = '#/';
  home.onclick = () => (state.trail = []);
  const { box } = searchBox(true);
  const tglWrap = el('div', 'tg');
  const mk = (label, key) => {
    const l = el('label', 'sw');
    const i = el('input');
    i.type = 'checkbox';
    i.checked = state[key];
    i.onchange = () => {
      state[key] = i.checked;
      render();
    };
    l.append(i, el('span', null, label));
    return l;
  };
  tglWrap.append(mk('TV', 'tv'), mk('Crew', 'crew'));
  head.append(home, box, tglWrap);
  app.append(head);

  const crumbs = el('nav', 'crumbs');
  const chip = el('div', 'chip');
  chip.hidden = true;
  const main = el('main', 'main');
  app.append(crumbs, chip, main, footer());

  const load = el('div', 'load');
  const lt = el('div', 'lt', 'Loading…');
  const bar = el('div', 'lbar');
  const fill = el('div', 'lfill');
  bar.append(fill);
  load.append(lt, bar);
  main.append(load);

  let profile;
  try {
    profile = await getProfile(id, (done, total, label) => {
      if (my !== state.token) return;
      lt.textContent = label || 'Loading credits…';
      if (total) fill.style.width = Math.round((done / total) * 100) + '%';
    });
  } catch (e) {
    if (my !== state.token) return;
    main.replaceChildren();
    const err = el('div', 'err');
    err.append(el('div', 'et', 'Couldn’t load this person'), el('div', 'em', String(e.message || e)));
    const r = el('button', 'qb', 'Try again');
    r.onclick = () => profilePage(id);
    err.append(r);
    main.append(err);
    return;
  }
  if (my !== state.token) return;

  // trail handling
  const at = state.trail.findIndex((t) => String(t.id) === String(profile.id));
  if (at >= 0) state.trail = state.trail.slice(0, at + 1);
  else state.trail.push({ id: profile.id, name: profile.name });

  crumbs.replaceChildren();
  state.trail.forEach((t, i) => {
    if (i) crumbs.append(el('span', 'cs', '›'));
    if (i === state.trail.length - 1) crumbs.append(el('span', 'cur', t.name));
    else {
      const a = el('a', null, t.name);
      a.href = '#/p/' + encodeURIComponent(t.id);
      crumbs.append(a);
    }
  });

  main.replaceChildren();
  const bar2 = el('div', 'bar2');
  const note = el('span', 'note');
  const legend = el('span', 'legend');
  legend.innerHTML = '<i class="k film"></i>Film<i class="k tv"></i>TV';
  bar2.append(legend, note);

  const wr = el('div', 'wr');
  const sc = el('div', 'sc');
  const card = el('div', 'card');
  wr.append(sc, card);

  const ov = el('div', 'ov');
  const ovi = el('div', 'ovi');
  const vp = el('div', 'vp');
  ov.append(ovi, vp);
  const st = el('div', 'status', HINT);
  const strip = el('section', 'cc-wrap');
  strip.hidden = true;
  strip.setAttribute('aria-label', 'Closest collaborators');
  main.append(strip, bar2, ov, wr, st);

  const prevEntry = state.trail[state.trail.length - 2];
  const prev = prevEntry ? cachedProfile(prevEntry.id) : null;

  function render() {
    const r = draw({ sc, wr, ov, ovi, vp, card, st, chip, strip }, profile, {
      tv: state.tv,
      crew: state.crew,
      prev,
      hint: HINT,
      onOpen: (pid) => go(pid),
    });
    note.textContent =
      !state.tv && r.hidden ? r.hidden + ' TV credit' + (r.hidden > 1 ? 's' : '') + ' hidden — turn on TV' : '';
  }
  render();
  window.onresize = () => render();
}

/* ---------- router ---------- */
function route() {
  const m = location.hash.match(/^#\/p\/(.+)$/);
  if (m) profilePage(decodeURIComponent(m[1]));
  else {
    state.trail = [];
    landing();
  }
}
window.addEventListener('hashchange', route);
route();
