// Zeepy Browser 1.0, by Zeepy
// Keeps the last designs that were seen to work. A new one is on trial until it has run well for a
// while. If it freezes or crashes Zeepy first, the last good one comes back.
const store = require('./store');

const KEEP = 4;
const PROOF = 12000;
let list = [];
let trial = null;
let sig = '';
const of = (s) => JSON.stringify(s);
const write = () => { store.save('steady', { list, trial: !!trial }); store.flush(); };

// Called at the start. Gives the design to go back to if Zeepy died during the last trial.
function start(now) {
  const was = store.load('steady', {});
  list = Array.isArray(was.list) ? was.list.filter((x) => x && typeof x === 'object').slice(-KEEP) : [];
  sig = of(now);
  if (!was.trial) { if (!list.length) { list = [now]; write(); } return null; }
  trial = null;
  return last(now) || {};
}
const last = (now) => [...list].reverse().find((x) => of(x) !== of(now)) || null;
// Anything about the design changed: written down before it can do harm.
function changed(now, at = Date.now()) {
  const s = of(now);
  if (s === sig) return false;
  sig = s;
  const fresh = !trial;
  trial = { at };
  if (fresh) write();
  return true;
}
// Everything still answers. After long enough, this design counts as good.
function fine(now, at = Date.now()) {
  if (!trial || at - trial.at < PROOF) return false;
  passed(now);
  return true;
}
function passed(now) { trial = null; sig = of(now); list = [...list.filter((x) => of(x) !== sig), now].slice(-KEEP); write(); }
// Take the last good one that is not this one. Going back again goes further back.
function back(now) {
  const x = last(now);
  list = list.filter((y) => of(y) !== of(now));
  trial = null;
  sig = of(x || {});
  write();
  return x;
}
module.exports = { start, changed, fine, passed, back, last, onTrial: () => !!trial, list: () => list, PROOF };
