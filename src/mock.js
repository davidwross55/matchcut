import { indexProfile } from './model.js';

const slug = (n) => ({ 'Robert Pattinson': 'pattinson', 'Elizabeth Debicki': 'debicki' }[n] || n.toLowerCase().replace(/[^a-z0-9]+/g, '-'));

function W(id, title, d, dir, wri, cast, dp, mu, ch) {
  return { id, kind: 'film', title, d, dir, wri, cast, dp, mu, ch };
}
function TV(id, title, seasons, dir, wri, cast, ch) {
  return { id, kind: 'tv', title, d: seasons[0][0], seasons, dir, wri, cast, dp: null, mu: null, ch };
}

const RAW = {
  pattinson: {
    name: 'Robert Pattinson',
    works: [
      W('gof', 'Goblet of Fire', 2005.88, ['Mike Newell'], ['Steve Kloves'], ['Daniel Radcliffe', 'Ralph Fiennes', 'Emma Watson'], 'Roger Pratt', 'Patrick Doyle', 'Cedric Diggory'),
      W('tw', 'Twilight', 2008.89, ['Catherine Hardwicke'], ['Melissa Rosenberg'], ['Kristen Stewart', 'Taylor Lautner', 'Peter Facinelli'], 'Elliot Davis', 'Carter Burwell', 'Edward Cullen'),
      W('newmoon', 'New Moon', 2009.89, ['Chris Weitz'], ['Melissa Rosenberg'], ['Kristen Stewart', 'Taylor Lautner', 'Peter Facinelli'], null, null, 'Edward Cullen'),
      W('rem', 'Remember Me', 2010.2, ['Allen Coulter'], ['Will Fetters'], ['Pierce Brosnan', 'Emilie de Ravin', 'Chris Cooper'], null, null, 'Tyler Hawkins'),
      W('ecl', 'Eclipse', 2010.5, ['David Slade'], ['Melissa Rosenberg'], ['Kristen Stewart', 'Taylor Lautner', 'Peter Facinelli'], null, null, 'Edward Cullen'),
      W('wfe', 'Water for Elephants', 2011.35, ['Francis Lawrence'], ['Richard LaGravenese'], ['Reese Witherspoon', 'Christoph Waltz', 'Hal Holbrook'], null, null, 'Jacob Jankowski'),
      W('bd1', 'Breaking Dawn 1', 2011.9, ['Bill Condon'], ['Melissa Rosenberg'], ['Kristen Stewart', 'Taylor Lautner', 'Peter Facinelli'], null, null, 'Edward Cullen'),
      W('cos', 'Cosmopolis', 2012.65, ['David Cronenberg'], ['David Cronenberg'], ['Juliette Binoche', 'Paul Giamatti', 'Sarah Gadon'], 'Peter Suschitzky', 'Howard Shore', 'Eric Packer'),
      W('bd2', 'Breaking Dawn 2', 2012.9, ['Bill Condon'], ['Melissa Rosenberg'], ['Kristen Stewart', 'Taylor Lautner', 'Peter Facinelli'], null, null, 'Edward Cullen'),
      W('maps', 'Maps to the Stars', 2014.38, ['David Cronenberg'], ['Bruce Wagner'], ['Julianne Moore', 'Mia Wasikowska', 'John Cusack'], 'Peter Suschitzky', 'Howard Shore', 'Jerome Fontana'),
      W('rover', 'The Rover', 2014.45, ['David Michôd'], ['David Michôd'], ['Guy Pearce', 'Scoot McNairy'], 'Natasha Braier', 'Antony Partos', 'Rey'),
      W('life', 'Life', 2015.7, ['Anton Corbijn'], ['Luke Davies'], ['Dane DeHaan', 'Joel Edgerton'], null, null, 'Dennis Stock'),
      W('lcz', 'The Lost City of Z', 2017.3, ['James Gray'], ['James Gray'], ['Charlie Hunnam', 'Sienna Miller', 'Tom Holland'], null, null, 'Henry Costin'),
      W('gt', 'Good Time', 2017.62, ['Safdie brothers'], ['Ronald Bronstein', 'Safdie brothers'], ['Jennifer Jason Leigh', 'Benny Safdie'], 'Sean Price Williams', 'Daniel Lopatin', 'Connie Nikas'),
      W('dam', 'Damsel', 2018.4, ['Zellner brothers'], ['Zellner brothers'], ['Mia Wasikowska'], null, null, 'Samuel Alabaster'),
      W('hl', 'High Life', 2018.69, ['Claire Denis'], ['Claire Denis'], ['Juliette Binoche', 'Mia Goth', 'André Benjamin'], 'Yorick Le Saux', 'Stuart A. Staples', 'Monte'),
      W('lh', 'The Lighthouse', 2019.8, ['Robert Eggers'], ['Robert Eggers', 'Max Eggers'], ['Willem Dafoe'], 'Jarin Blaschke', 'Mark Korven', 'Ephraim Winslow'),
      W('king', 'The King', 2019.83, ['David Michôd'], ['David Michôd', 'Joel Edgerton'], ['Timothée Chalamet', 'Joel Edgerton', 'Ben Mendelsohn'], 'Adam Arkapaw', 'Nicholas Britell', 'The Dauphin'),
      W('tenet', 'Tenet', 2020.67, ['Christopher Nolan'], ['Christopher Nolan'], ['John David Washington', 'Elizabeth Debicki', 'Kenneth Branagh'], 'Hoyte van Hoytema', 'Ludwig Göransson', 'Neil'),
      W('devil', 'The Devil All the Time', 2020.7, ['Antonio Campos'], ['Antonio Campos'], ['Tom Holland', 'Bill Skarsgård', 'Jason Clarke'], null, null, 'Preston Teagardin'),
      W('bat', 'The Batman', 2022.18, ['Matt Reeves'], ['Matt Reeves', 'Peter Craig'], ['Zoë Kravitz', 'Colin Farrell', 'Paul Dano'], 'Greig Fraser', 'Michael Giacchino', 'Bruce Wayne'),
      W('m17', 'Mickey 17', 2025.17, ['Bong Joon Ho'], ['Bong Joon Ho'], ['Mark Ruffalo', 'Naomi Ackie', 'Steven Yeun'], 'Darius Khondji', 'Jung Jae-il', 'Mickey Barnes'),
    ],
  },
  debicki: {
    name: 'Elizabeth Debicki',
    works: [
      W('gatsby', 'The Great Gatsby', 2013.37, ['Baz Luhrmann'], ['Baz Luhrmann', 'Craig Pearce'], ['Leonardo DiCaprio', 'Carey Mulligan', 'Tobey Maguire'], 'Simon Duggan', 'Craig Armstrong', 'Jordan Baker'),
      W('uncle', 'The Man from U.N.C.L.E.', 2015.62, ['Guy Ritchie'], ['Guy Ritchie', 'Lionel Wigram'], ['Henry Cavill', 'Armie Hammer', 'Alicia Vikander'], 'John Mathieson', 'Daniel Pemberton', 'Victoria Vinciguerra'),
      W('mac', 'Macbeth', 2015.78, ['Justin Kurzel'], ['Todd Louiso', 'Jacob Koskoff', 'Michael Lesslie'], ['Michael Fassbender', 'Marion Cotillard'], 'Adam Arkapaw', 'Jed Kurzel', 'Lady Macduff'),
      TV('nightmgr', 'The Night Manager', [[2016.13, 'Limited series']], ['Susanne Bier'], ['David Farr'], ['Tom Hiddleston', 'Olivia Colman', 'Hugh Laurie'], 'as Jed Marshall'),
      W('gotg2', 'Guardians of the Galaxy Vol. 2', 2017.33, ['James Gunn'], ['James Gunn'], ['Chris Pratt', 'Zoe Saldaña', 'Dave Bautista'], 'Henry Braham', 'Tyler Bates', 'Ayesha'),
      W('wid', 'Widows', 2018.88, ['Steve McQueen'], ['Steve McQueen', 'Gillian Flynn'], ['Viola Davis', 'Colin Farrell', 'Michelle Rodriguez'], 'Sean Bobbitt', 'Hans Zimmer', 'Alice Gunner'),
      W('tenet', 'Tenet', 2020.67, ['Christopher Nolan'], ['Christopher Nolan'], ['Robert Pattinson', 'John David Washington', 'Kenneth Branagh'], 'Hoyte van Hoytema', 'Ludwig Göransson', 'Kat'),
      W('elvis', 'Elvis', 2022.45, ['Baz Luhrmann'], ['Baz Luhrmann', 'Craig Pearce', 'Sam Bromell'], ['Austin Butler', 'Tom Hanks', 'Olivia DeJonge'], 'Mandy Walker', 'Elliott Wheeler', 'Priscilla Presley'),
      TV('crown', 'The Crown', [[2022.85, 'Season 5'], [2023.87, 'Season 6']], [], ['Peter Morgan'], ['Imelda Staunton', 'Dominic West', 'Jonathan Pryce'], 'as Princess Diana'),
      W('baby', 'Babygirl', 2024.95, ['Halina Reijn'], ['Halina Reijn', 'Craig Pearce'].slice(0, 1), ['Nicole Kidman', 'Harris Dickinson', 'Antonio Banderas'], 'Jasper Wolf', 'Cristobal Tapia de Veer', 'Isabel'),
    ],
  },
};

/* TMDB collection ids (looked up via the API) for the demo films that belong to one. */
const COLL = {
  gof: [1241, 'Harry Potter Collection'],
  tw: [33514, 'Twilight Collection'],
  newmoon: [33514, 'Twilight Collection'],
  ecl: [33514, 'Twilight Collection'],
  bd1: [33514, 'Twilight Collection'],
  bd2: [33514, 'Twilight Collection'],
  bat: [948485, 'The Batman Collection'],
  gotg2: [284433, 'Guardians of the Galaxy Collection'],
};

function build(id) {
  const raw = RAW[id];
  const P = (name, role) => ({ id: slug(name), name, photo: null, role });
  const works = raw.works.map((w) => {
    const lanes = {
      cast: w.cast.map((n) => P(n, 'Co-star')),
      dir: (w.dir || []).map((n) => P(n, 'Director')),
      wri: (w.wri || []).map((n) => P(n, 'Writer')),
      dp: w.dp ? [P(w.dp, 'Director of Photography')] : [],
      mu: w.mu ? [P(w.mu, 'Composer')] : [],
    };
    const ppl = Object.values(lanes)
      .flat()
      .map((p) => [p.id, p.name, null, p.role]);
    return {
      id: w.id,
      kind: w.kind,
      title: w.title,
      d: w.d,
      poster: null,
      collection: COLL[w.id] ? { id: COLL[w.id][0], name: COLL[w.id][1] } : null,
      companies: [],
      role: w.ch ? (w.ch.startsWith('as ') ? w.ch : 'as ' + w.ch) : '',
      seasons: w.seasons ? w.seasons.map(([d, label]) => ({ d, label })) : null,
      lanes,
      ppl,
    };
  });
  return indexProfile({ id, name: raw.name, dept: 'Acting', photo: null, works });
}

export function search(q) {
  const s = q.toLowerCase();
  return Object.keys(RAW)
    .filter((k) => RAW[k].name.toLowerCase().includes(s))
    .map((k) => ({ id: k, name: RAW[k].name, dept: 'Acting', photo: null, known: [] }));
}

export function profile(id) {
  if (!RAW[id]) throw new Error('Demo mode only has Robert Pattinson and Elizabeth Debicki.');
  return build(id);
}
