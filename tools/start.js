// Zeepy Browser 1.0, by Zeepy
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

(async () => {
  // The first time, this line downloads Electron.
  let program = require('electron');
  if (process.platform === 'win32') {
    // A failure here only costs the name, so Zeepy still opens.
    try { await require('./brand').brand(); } catch (e) { console.log(`Could not put the Zeepy name on the program yet: ${e.message}`); }
    const mine = path.join(path.dirname(program), 'Zeepy.exe');
    if (fs.existsSync(mine)) program = mine;
  }
  const child = spawn(program, [path.join(__dirname, '..'), ...process.argv.slice(2)], { stdio: 'inherit' });
  child.on('error', (e) => { console.error(e.message); process.exit(1); });
  child.on('close', (code) => process.exit(code ?? 1));
})();
