// Zeepy Browser 1.0, by Zeepy
'use strict';
// Gets the Microsoft Store version ready to pack: the built app, its pictures and a manifest.
//   node tools/store.js <built app folder> <output folder>
// store.json holds the values from Partner Center, Product identity, and the exact name reserved there.
const fs = require('fs');
const path = require('path');

const [from, to] = process.argv.slice(2).map((x) => path.resolve(x));
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const id = JSON.parse(fs.readFileSync(path.join(root, 'store.json'), 'utf8'));
const title = id.appName || 'Zeepy Browser';
const real = Boolean(id.name && id.publisher && id.publisherName);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const name = real ? id.name : 'Zeepy.Test';
const publisher = real ? id.publisher : 'CN=Zeepy Test';
const by = real ? id.publisherName : 'Zeepy';
if (!/^[A-Za-z0-9.-]{3,50}$/.test(name) || !/^CN=/.test(publisher)) { console.error('store.json does not look right. Copy the values from Partner Center exactly.'); process.exit(1); }

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
fs.mkdirSync(path.join(to, 'store'));
for (const f of ['StoreLogo', 'Square44x44Logo', 'Square150x150Logo', 'Wide310x150Logo']) fs.copyFileSync(path.join(__dirname, 'store', `${f}.png`), path.join(to, 'store', `${f}.png`));
const link = (p) => `
        <uap3:Extension Category="windows.protocol">
          <uap3:Protocol Name="${p}" Parameters="&quot;%1&quot;" />
        </uap3:Extension>`;
// The Store wants the last number of the version to be 0.
fs.writeFileSync(path.join(to, 'AppxManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap uap3 rescap">
  <Identity Name="${esc(name)}" Publisher="${esc(publisher)}" Version="${pkg.version}.0" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${esc(title)}</DisplayName>
    <PublisherDisplayName>${esc(by)}</PublisherDisplayName>
    <Logo>store\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="en-us" />
  </Resources>
  <Applications>
    <Application Id="Zeepy" Executable="Zeepy.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${esc(title)}" Description="A browser you can customise and share" BackgroundColor="transparent" Square150x150Logo="store\\Square150x150Logo.png" Square44x44Logo="store\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="store\\Wide310x150Logo.png" />
      </uap:VisualElements>
      <Extensions>${link('http')}${link('https')}
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
    <DeviceCapability Name="microphone" />
    <DeviceCapability Name="webcam" />
  </Capabilities>
</Package>
`);
console.log(real ? 'store ready' : 'store test only: store.json is still empty');
