import './styles.css';
import { APP_NAME, DEMO } from './config.js';
import { search, getProfile } from './data.js';
import { img } from './tmdb.js';
import { draw, hero, stripFrame } from './grid.js';

const app = document.getElementById('app');
const HINT = 'Hover a face to see their other films with ' + 'this person · click to open their page';
/* show: which work types are visible (key chips). TV and Minor start off. Crew lanes are always on. */
const state = { trail: [], show: { film: true, tv: false, minor: false }, castExpanded: false, token: 0 };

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

const SVG = 'http://www.w3.org/2000/svg';
/* Magnifier icon, stroke only, decorative. */
function magnifier(size) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', size > 20 ? '1.6' : '2');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('mag');
  const c = document.createElementNS(SVG, 'circle');
  c.setAttribute('cx', '11');
  c.setAttribute('cy', '11');
  c.setAttribute('r', '7');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', 'M20 20l-4-4');
  s.append(c, p);
  return s;
}

/* ---------- search box: 'big' on the homepage, 'nav' in the profile nav band ---------- */
function searchBox(variant) {
  const box = el('div', 'sb sb-' + variant);
  const field = el('label', 'sf');
  const input = el('input');
  input.type = 'search';
  input.placeholder = 'Search a name';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Search people by name');
  field.append(input, magnifier(variant === 'big' ? 30 : 16));
  const list = el('div', 'sl');
  list.hidden = true;
  box.append(field, list);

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

/* TMDB attribution, required by their terms: the official logo plus the notice. */
function footer() {
  const f = el('footer', 'band ft');
  const a = el('a', 'ft-logo');
  a.href = 'https://www.themoviedb.org/';
  a.rel = 'noopener';
  a.target = '_blank';
  const logo = document.createElement('img');
  logo.src = '/tmdb-logo.svg';
  logo.alt = 'TMDB';
  logo.width = 92;
  logo.height = 12;
  a.append(logo);
  f.append(a, el('span', null, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'));
  return f;
}
function demoBanner() {
  if (!DEMO) return null;
  return el('div', 'band demo', 'Demo mode: sample data for two people. Add VITE_TMDB_TOKEN to .env to search everyone.');
}
/* Page shell: 48px outer padding, a 1px frame left and right, full-bleed bands inside. */
function shell() {
  const frame = el('div', 'frame');
  const page = el('div', 'page');
  page.append(frame);
  app.replaceChildren(page);
  const b = demoBanner();
  if (b) frame.append(b);
  return frame;
}

/* Sample editorial picks for the homepage. Ids were looked up with TMDB /search/person. */
const FEATURED = [
  { a: ['Robert Pattinson', 11288], b: ['Christopher Nolan', 525], note: 'Tenet · 2020' },
  { a: ['Jason Schwartzman', 17881], b: ['Wes Anderson', 5655], note: 'Since Rushmore · 1998' },
  { a: ['Martin Scorsese', 1032], b: ['Thelma Schoonmaker', 3661], note: 'Director and editor' },
];

/* ---------- landing ---------- */
function landing() {
  state.token++;
  const frame = shell();

  const nav = el('nav', 'band hnav');
  nav.setAttribute('aria-label', 'Site');
  const links = el('div', 'hnav-links');
  const sLink = el('a', 'on', 'Search');
  sLink.href = '#/';
  const fLink = el('a', null, 'Featured');
  fLink.href = '#/';
  links.append(sLink, fLink);
  nav.append(links, el('span', 'hnav-tag', 'Film credits, connected'));

  const main = el('main', 'band home');
  main.append(el('h1', 'home-title', APP_NAME));
  const row = el('div', 'home-row');

  const left = el('div', 'home-search');
  const { box, input } = searchBox('big');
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
  left.append(box, q);

  const feat = el('section', 'feat');
  feat.id = 'featured';
  feat.setAttribute('aria-labelledby', 'feat-h');
  const fh = el('h2', 'feat-h', 'Featured connections');
  fh.id = 'feat-h';
  feat.append(fh);
  const who = ([name, id]) => {
    const a = el('a', null, name);
    a.href = '#/p/' + id;
    return a;
  };
  FEATURED.forEach((p) => {
    const r = el('div', 'feat-row');
    const pair = el('div', 'feat-pair');
    pair.append(who(p.a), ' ', el('span', 'x', '×'), ' ', who(p.b));
    r.append(pair, el('div', 'feat-note', p.note));
    feat.append(r);
  });
  row.append(left, feat);
  main.append(row);

  sLink.onclick = (e) => {
    e.preventDefault();
    input.focus();
  };
  fLink.onclick = (e) => {
    e.preventDefault();
    feat.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  frame.append(nav, main, footer());
  input.focus();
}

/* ---------- profile ---------- */
async function profilePage(id) {
  const my = ++state.token;
  const frame = shell();

  const nav = el('header', 'band pnav');
  const home = el('a', 'logo', APP_NAME);
  home.href = '#/';
  home.onclick = () => (state.trail = []);
  const { box } = searchBox('nav');
  nav.append(home, box);

  const crumbs = el('nav', 'band crumbs');
  crumbs.setAttribute('aria-label', 'Trail');
  const main = el('main', 'pmain');
  frame.append(nav, crumbs, main, footer());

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

  const homeCrumb = el('a', null, 'Home');
  homeCrumb.href = '#/';
  homeCrumb.onclick = () => (state.trail = []);
  crumbs.replaceChildren(homeCrumb);
  state.trail.forEach((t, i) => {
    crumbs.append(el('span', 'cs', '/'));
    if (i === state.trail.length - 1) {
      const cur = el('span', 'cur', t.name);
      cur.setAttribute('aria-current', 'page');
      crumbs.append(cur);
    } else {
      const a = el('a', null, t.name);
      a.href = '#/p/' + encodeURIComponent(t.id);
      crumbs.append(a);
    }
  });

  main.replaceChildren();
  const strip = stripFrame();

  const tlHead = el('div', 'band tlh');
  const range = el('span', 'tlr');
  tlHead.append(el('h2', 'lab', 'Career timeline'), range);

  const key = el('div', 'band key');

  const ovBand = el('div', 'band ovb');
  const ovCell = el('div', 'ovc');
  const ov = el('div', 'ov');
  ov.setAttribute('aria-hidden', 'true');
  const ovi = el('div', 'ovi');
  const vp = el('div', 'vp');
  ov.append(ovi, vp);
  ovCell.append(ov);
  ovBand.append(el('div', 'ovl lab', 'Overview'), ovCell);

  const wr = el('div', 'band wr');
  const sc = el('div', 'sc');
  const card = el('div', 'card');
  wr.append(sc, card);
  const st = el('div', 'band status', HINT);
  st.setAttribute('aria-live', 'polite');

  main.append(hero(profile, strip), tlHead, key, ovBand, wr, st);

  function render() {
    draw({ sc, wr, ov, ovi, vp, card, st, strip, key, range }, profile, {
      show: state.show,
      castExpanded: state.castExpanded,
      onToggleCast: () => {
        state.castExpanded = !state.castExpanded;
        render();
      },
      hint: HINT,
      onToggle: (t) => {
        state.show[t] = !state.show[t];
        render();
      },
      onOpen: (pid) => go(pid),
    });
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
