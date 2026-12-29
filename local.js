// Zeepy Browser 1.0, by Zeepy
// Devices on your own network, such as routers, NAS boxes and test servers, sign their own
// certificates. Those can be allowed by hand. Websites on the internet cannot.
const net = require('net');
function isLocal(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(h)) { const [a, b] = h.split('.').map(Number); return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128); }
  if (net.isIPv6(h)) return h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
  return !!h && (!h.includes('.') || /\.(local|localhost|lan|home|internal|intranet|test|home\.arpa)$/.test(h));
}
// What went wrong, in plain words, for the page shown in place of a site that did not open.
const CERT = { '-201': 'Its certificate is out of date, or the clock on this PC is wrong.', '-200': 'Its certificate belongs to a different address.', '-202': 'Nobody Windows trusts has vouched for it.', '-206': 'Its certificate was cancelled.' };
const NET = {
  '-102': ['refused to connect.', ['Check the address and the port number', 'The device or server may be off, or its web page may not be running']],
  '-105': ['could not be found.', ['Check the spelling', 'Your DNS may not know this name']], '-137': ['could not be found.', ['Check the spelling', 'Your DNS may not know this name']],
  '-106': ['did not load, because this PC is offline.', ['Check the Wi-Fi or the cable', 'Restart the router']],
  '-118': ['took too long to answer.', ['It may be busy or switched off', 'A firewall or VPN may be in the way']], '-7': ['took too long to answer.', ['It may be busy or switched off', 'A firewall or VPN may be in the way']],
  '-109': ['cannot be reached from this network.', ['Check that you are on the right Wi-Fi or VPN', 'Check the address']], '-101': ['closed the connection.', ['Try again in a moment', 'A firewall or VPN may be in the way']], '-100': ['closed the connection.', ['Try again in a moment', 'If it only takes HTTPS, type https:// before the address']],
  '-107': ['did not answer with a proper secure connection.', ['If it is your own device, type http:// before the address', 'Its security settings may be too old']], '-324': ['sent nothing back.', ['Try again in a moment', 'The server may have crashed']],
};
function explain(f) {
  if (f.cert) {
    const why = CERT[f.code] || 'Its certificate is not valid.';
    if (f.stop) return { title: 'This site is not safe', text: `${f.host} was blocked. ${why}`, more: ['Its certificate was cancelled or swapped, which is a strong sign of trouble. Zeepy does not open it.'] };
    if (f.changed) return { title: 'The certificate has changed', text: `${f.host} is not showing the certificate you allowed before.`, more: ['Fine if you reset or updated the device. If you did not, someone may be pretending to be it.', why] };
    if (f.near) return { title: 'Your connection is not verified', text: `${f.host} is on your own network and made its own certificate.`, more: ['Normal for routers, NAS boxes, printers and test servers. Go on only if you know this device.', 'Zeepy remembers this exact certificate and warns you if it ever changes.'] };
    return { title: 'Your connection is not private', text: `Someone could be pretending to be ${f.host}, to steal passwords, messages or card numbers.`, more: [why, 'If this happens on many sites, check the date and time on this PC. School and office Wi-Fi, or an antivirus that scans web traffic, can cause it too.', 'If you go on, do not type passwords or card numbers. Zeepy allows it only until you close it.'] };
  }
  const n = NET[f.code] || ['did not open.', ['Check the address', 'Check your internet connection']];
  return { title: 'This site can\'t be reached', text: `${f.host} ${n[0]}`, more: n[1] };
}
module.exports = { isLocal, explain };
