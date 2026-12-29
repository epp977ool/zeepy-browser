// Zeepy Browser 1.0, by Zeepy
// Pure split-tree maths. No Electron in here, so it can be unit tested.
// leaf  = { tab: id }
// split = { dir: 'row' | 'col', kids: [node], sizes: [fractions that add up to 1] }
const GAP = 8;
const MIN = 140;

const leaf = (tab) => ({ tab });
const isLeaf = (n) => n.tab !== undefined;
const leaves = (n) => (isLeaf(n) ? [n.tab] : n.kids.flatMap(leaves));

function split(dir, kids, sizes) {
  return { dir, kids, sizes: sizes || kids.map(() => 1 / kids.length) };
}

// Merge a split nested in a split of the same direction, and unwrap single children.
function tidy(n) {
  if (isLeaf(n)) return n;
  const kids = [];
  const sizes = [];
  n.kids.forEach((k, i) => {
    k = tidy(k);
    if (!isLeaf(k) && k.dir === n.dir) {
      k.kids.forEach((g, j) => { kids.push(g); sizes.push(n.sizes[i] * k.sizes[j]); });
    } else { kids.push(k); sizes.push(n.sizes[i]); }
  });
  if (kids.length === 1) return kids[0];
  const sum = sizes.reduce((a, b) => a + b, 0);
  return { dir: n.dir, kids, sizes: sizes.map((s) => s / sum) };
}

function remove(n, tab) {
  if (isLeaf(n)) return n.tab === tab ? null : n;
  const kids = [];
  const sizes = [];
  n.kids.forEach((k, i) => {
    const r = remove(k, tab);
    if (r) { kids.push(r); sizes.push(n.sizes[i]); }
  });
  return kids.length ? tidy({ dir: n.dir, kids, sizes }) : null;
}

// Put `sub` next to the pane `target` (or next to the whole layout when target is null).
function insert(root, target, side, sub) {
  const dir = side === 'left' || side === 'right' ? 'row' : 'col';
  const first = side === 'left' || side === 'top';
  const wrap = (n) => split(dir, first ? [sub, n] : [n, sub]);
  const walk = (n) => {
    if (isLeaf(n)) return n.tab === target ? wrap(n) : n;
    return { dir: n.dir, kids: n.kids.map(walk), sizes: n.sizes };
  };
  return tidy(target == null ? wrap(root) : walk(root));
}

// Put `sub` in the middle of everything. Four squares become two columns with it between them,
// so no page is covered.
function insertCentre(root, sub) {
  if (isLeaf(root)) return tidy(split('row', [root, sub]));
  const grid = root.dir === 'col' && root.kids.length === 2 && root.kids.every((k) => !isLeaf(k) && k.dir === 'row' && k.kids.length === 2);
  const r = grid ? split('row', [0, 1].map((i) => split('col', root.kids.map((k) => k.kids[i]), [...root.sizes]))) : root;
  const n = r.kids.length;
  if (n % 2) {
    // Something is in the middle already: share its place.
    const m = (n - 1) / 2;
    return tidy({ dir: r.dir, sizes: r.sizes, kids: r.kids.map((k, i) => (i === m ? insertCentre(isLeaf(k) || k.dir !== r.dir ? k : k, sub, true) : k)).map((k, i) => (i === m && isLeaf(r.kids[m]) ? split(r.dir === 'row' ? 'col' : 'row', [r.kids[m], sub]) : k)) });
  }
  const share = 1 / (n + 1) + 0.03;
  const kids = [...r.kids]; const sizes = r.sizes.map((s) => s * (1 - share));
  kids.splice(n / 2, 0, sub); sizes.splice(n / 2, 0, share);
  return tidy({ dir: r.dir, kids, sizes });
}

function compute(root, rect) {
  const panes = [];
  const dividers = [];
  const walk = (n, r, path) => {
    if (isLeaf(n)) { panes.push({ tab: n.tab, ...r }); return; }
    const row = n.dir === 'row';
    const total = (row ? r.w : r.h) - GAP * (n.kids.length - 1);
    const end = row ? r.x + r.w : r.y + r.h;
    let pos = row ? r.x : r.y;
    n.kids.forEach((k, i) => {
      const last = i === n.kids.length - 1;
      const len = last ? end - pos : Math.round(total * n.sizes[i]);
      walk(k, row ? { x: pos, y: r.y, w: len, h: r.h } : { x: r.x, y: pos, w: r.w, h: len }, [...path, i]);
      pos += len;
      if (!last) {
        dividers.push({ path, index: i, dir: n.dir, pos,
          ...(row ? { x: pos, y: r.y, w: GAP, h: r.h } : { x: r.x, y: pos, w: r.w, h: GAP }) });
        pos += GAP;
      }
    });
  };
  walk(root, rect, []);
  return { panes, dividers };
}

// Dividers that sit on the same line and touch each other move together (2x2 grids).
function coupled(dividers, grabbed) {
  const set = [grabbed];
  const from = (d) => (d.dir === 'row' ? [d.y, d.y + d.h] : [d.x, d.x + d.w]);
  for (let i = 0; i < set.length; i++) {
    const [a0, a1] = from(set[i]);
    for (const d of dividers) {
      if (set.includes(d) || d.dir !== grabbed.dir || Math.abs(d.pos - grabbed.pos) > 3) continue;
      const [b0, b1] = from(d);
      if (b0 <= a1 + GAP && b1 >= a0 - GAP) set.push(d);
    }
  }
  return set.map(({ path, index }) => ({ path, index }));
}

const at = (root, path) => path.reduce((n, i) => n && n.kids && n.kids[i], root);

function rectAt(root, rect, path) {
  let n = root;
  let r = { ...rect };
  for (const step of path) {
    const row = n.dir === 'row';
    const total = (row ? r.w : r.h) - GAP * (n.kids.length - 1);
    let pos = row ? r.x : r.y;
    for (let i = 0; i < step; i++) pos += Math.round(total * n.sizes[i]) + GAP;
    const end = row ? r.x + r.w : r.y + r.h;
    const len = step === n.kids.length - 1 ? end - pos : Math.round(total * n.sizes[step]);
    r = row ? { x: pos, y: r.y, w: len, h: r.h } : { x: r.x, y: pos, w: r.w, h: len };
    n = n.kids[step];
  }
  return r;
}

// Move one divider so its leading edge sits at pixel `px`.
function moveDivider(root, rect, path, index, px) {
  const n = at(root, path);
  if (!n || !n.kids || index >= n.kids.length - 1) return;
  const r = rectAt(root, rect, path);
  const row = n.dir === 'row';
  const total = (row ? r.w : r.h) - GAP * (n.kids.length - 1);
  if (total <= 0) return;
  let start = row ? r.x : r.y;
  for (let i = 0; i < index; i++) start += Math.round(total * n.sizes[i]) + GAP;
  const pair = (n.sizes[index] + n.sizes[index + 1]) * total;
  const min = Math.min(MIN, pair / 2);
  const len = Math.max(min, Math.min(pair - min, px - start));
  n.sizes[index] = len / total;
  n.sizes[index + 1] = (pair - len) / total;
}

function equalise(root, path) {
  const n = at(root, path);
  if (n && n.kids) n.sizes = n.kids.map(() => 1 / n.kids.length);
}

const PRESETS = {
  half: { slots: 2, make: (t) => split('row', t.map(leaf)) },
  focusLeft: { slots: 3, make: ([a, b, c]) => split('row', [leaf(a), split('col', [leaf(b), leaf(c)])]) },
  wide: { slots: 2, make: (t) => split('row', t.map(leaf), [0.7, 0.3]) },
  focusRight: { slots: 3, make: ([a, b, c]) => split('row', [split('col', [leaf(b), leaf(c)]), leaf(a)]) },
  grid: { slots: 4, make: ([a, b, c, d]) => split('row', [split('col', [leaf(a), leaf(c)]), split('col', [leaf(b), leaf(d)])]) },
  thirds: { slots: 3, make: (t) => split('row', t.map(leaf)) },
  centre: { slots: 3, make: ([a, b, c]) => split('row', [leaf(b), leaf(a), leaf(c)], [0.25, 0.5, 0.25]) },
  five: { slots: 5, make: ([a, b, c, d, e]) => split('row', [split('col', [leaf(a), leaf(c)]), leaf(e), split('col', [leaf(b), leaf(d)])], [0.32, 0.36, 0.32]) },
  stacked: { slots: 2, make: (t) => split('col', t.map(leaf)) },
};

module.exports = { GAP, MIN, leaf, isLeaf, leaves, split, tidy, remove, insert, insertCentre, compute, coupled, moveDivider, equalise, PRESETS };
