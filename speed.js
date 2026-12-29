// Zeepy Browser 1.0, by Zeepy
// Speed first, then memory. Decides which tabs may sleep, and reports what Zeepy really uses.
const os = require('os');
const { app } = require('electron');

const MODES = ['fast', 'smart', 'light'];
// How little free memory counts as tight, and as nearly out.
const room = (free = os.freemem(), total = os.totalmem()) => (free < Math.max(total * 0.08, 0.8e9) ? 'out' : free < Math.max(total * 0.18, 1.8e9) ? 'tight' : 'fine');

// tabs: [{ id, used, busy }]. Busy ones are on screen, playing, loading, or hold text someone typed.
function toSleep(mode, minutes, tabs, now, space) {
  const idle = tabs.filter((t) => !t.busy).sort((a, b) => a.used - b.used);
  const past = (m) => idle.filter((t) => now - t.used > m * 60000);
  // Fastest: keep every tab ready, and only let go when the PC is about to slow down.
  if (mode === 'fast') return space === 'out' ? past(0.5).slice(0, 3) : [];
  if (mode === 'light') return past(1);
  const usual = minutes ? past(minutes) : [];
  const extra = space === 'out' ? past(0.5) : space === 'tight' ? past(1).slice(0, 2) : [];
  return [...new Set([...usual, ...extra])];
}

// One reading. Windows gives each process its own private memory, so nothing is counted twice.
function usage(owners) {
  const list = new Map();
  let cpu = 0; let mem = 0;
  for (const m of app.getAppMetrics()) {
    const kb = m.memory.privateBytes || m.memory.workingSetSize || 0;
    const own = owners.get(m.pid);
    const key = own ? own.key : m.type === 'Browser' ? 'pane' : m.type === 'GPU' ? 'gpu' : m.type === 'Tab' ? 'ext' : 'net';
    const x = list.get(key) || { key, name: own ? own.name : { pane: 'Zeepy itself', gpu: 'Graphics', ext: 'Extensions', net: 'Network and sound' }[key], tab: own ? own.tab : null, mem: 0, cpu: 0 };
    x.mem += kb * 1024; x.cpu += m.cpu.percentCPUUsage;
    list.set(key, x);
    mem += kb * 1024; cpu += m.cpu.percentCPUUsage;
  }
  return { mem, cpu, free: os.freemem(), total: os.totalmem(), exact: process.platform === 'win32', list: [...list.values()].sort((a, b) => b.mem - a.mem) };
}
module.exports = { MODES, room, toSleep, usage };
