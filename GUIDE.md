# Zeepy guide

Everything Zeepy can do. To install it, see the [README](README.md).

## Split and join
- **Pull out:** drag a tab down off the tab bar.
- **Join:** drop it on the side of a page, or right beside another Zeepy window.
- **Back to a tab:** drop it on a tab bar.
- **Fill a side:** when one side is empty, click any tab to put it there.
- **Resize:** drag the bar between two pages. Double-click it for equal sizes.

## Make it yours
- **Theme:** Settings. Dark, light or same as your PC, plus six colours.
- **Wallpaper:** the button at the bottom right of a new tab. Pictures, GIFs, videos and Wallpaper Engine videos.
- **Search engine:** the logo beside the search bar, or Settings.
- **Clock:** click it to switch between 12 and 24 hours.
- **Tab bar:** drag the six dots beside your tabs to any side. At the bottom, the address bar follows.
- **Language:** Settings, then My language. Press the 文A button to translate a page. Its text goes to Google.
- **Bookmarks bar:** shows up after you star a site. Right-click a bookmark to move or remove it.
- **Now playing:** the music note on the toolbar. A small list floats over the page. Drag its title anywhere, or press Follow tabs.

## Ads
uBlock Origin Lite does all the blocking. Click its red shield to change a site. Settings, Ad blocker can switch to Zeepy's own blocker or turn blocking off. Only one runs at a time.
On YouTube, Zeepy leaves the page alone and skips ads as they start. If a video still stops, Zeepy reopens it and touches less each time. If it will not play at all, Zeepy offers to open it in your usual browser at the same second, and a setting can always do that. Google blocks sign-in from Electron apps, so signing in here may not work. Settings, Copy report shows what happened.
On Twitch, ads are covered and muted until the stream is back.

## Safety
- **Site button:** left of the address. Camera, microphone, screen sharing and more, each set to ask, allow or block.
- **Downloads:** Zeepy checks each file's SHA-256. Programs, scripts and downloads you did not click wait for Keep or Discard.
- **Design:** menu, then **Design my browser**. Click a part to colour it, drag buttons to move or hide them, and give any icon a drawing, picture or GIF. Each file is virus checked, then redrawn small.
- **New tab page:** press **Customise**. Layout lets you drag, resize, colour and animate the clock, date, search box and email button, and add your own text, pictures and GIFs. Draw a path to make something follow it.
- **Cursor effects:** Customise, then Cursor. Eight effects with your own colours. Nothing is drawn while the mouse is still, and YouTube pages are left alone.
- **Search box:** past searches and pages show as you type. Remove one with its x, or hide them all. **Ask AI** follows your search engine, or pick ChatGPT, Claude, Perplexity and others.
- **Five in a split:** drop a tab where the panes meet to put it in the middle, or right-click it and choose Put in the centre of this split.
- **Twitch ads:** handled by the Twitch Adblock extension, or another Twitch blocker you add. Zeepy covers ads until one is installed.
- **Many tabs:** they stop shrinking while the x still fits, and the strip scrolls with the mouse wheel. Ctrl+Shift+A searches every open tab, closes empty ones, and groups tabs by site.
- **Tab groups:** right-click a tab, Add to group. Click a group's name to fold it. Right-click the name to rename, recolour or close it.
- **Emails and shortcut groups:** add as many emails as you like. Give a shortcut a group name to put it in a folder. Lists with more than 3 entries scroll and have a search box.
- **Moving wallpapers:** Settings decides whether they pause when you are away, keep going while you use another monitor, or always run.
- **Hide a tab:** double-click it. It keeps running with no name or icon. Double-click again to show it.
- **Now Playing:** with tabs on the left or right it sits under them, and folds away to a button there. With tabs at the top or bottom it closes when you click elsewhere.
- **Unsafe connections:** a site with a bad certificate shows a red warning page with Reload and Details. Proceed is under Details. Your own devices are remembered by their exact certificate. Websites are allowed only until Zeepy closes.
- **Is this file safe?** In the menu. Drop any file to get a plain answer, with its VirusTotal report one click away.
- **Drawing:** Customise, Layout, Draw. Works with a mouse, a finger or a pen tablet. Pressing harder draws thicker, and the pen's eraser or side button rubs out. Keys: B pen, M marker, G glow, E eraser, [ and ] size.
- **Full screen in a split:** a video fills its own part. F11 or the button takes it to the whole screen.
- **Performance:** Settings. Fastest keeps tabs ready, Balanced tidies up when memory gets tight, Light uses the least. **Memory and CPU in use** shows what each part takes. Tabs where you typed something never sleep by themselves.
- **Wallpapers:** pick or drop a picture, GIF or video. Zeepy reads the file's real type, looks for a program inside it, and runs the virus check before using it. Community wallpapers go through the same steps.
- **Safe designs:** a new design is on trial for 12 seconds. If Zeepy freezes, crashes or shows an error, the last working one comes back, also after a restart. Settings has Go back and Normal.
- **Files in the search box:** press the paperclip, paste, or drop on the box. A picture can be searched with Google Lens or Bing. Any file can go to your chosen AI, where you check it and press send yourself.
- **Shortcuts:** tiles under the search box. Add, change, drag to reorder. Right-click a tab for Add to shortcuts. Shared designs never contain them.
- **Text:** in Layout, every piece has its own font, size, colour, bold and italic. The search box, shortcuts and email button also have a background, corners and width.
- **Boxes:** In the layout editor, the email button, search bar and shortcuts each have a box colour with a Brightness slider.
- **Minimise:** While moving things, the panel fades out of the way. Minimise shrinks it to a small bar with Options, Undo and Done. Done or Esc leaves layout mode.
- **Text:** On the Wallpaper page of Customise, click any text on the new tab page to change its words, font, size or colour.
- **Dark websites:** With a dark theme, Zeepy uses a site's own dark mode when it has one. Force dark in Settings makes every site dark, though some may be hard to read. Right-click a page to leave that site out.
- **AI:** Customise, AI turns it on or off and picks which one. Most answer without an account. Claude's own site needs one, but Duck.ai offers a free Claude model without.
- **Sharing:** Customise, then Share. A short code fits in a chat message. With pictures ticked it is longer. A link works from a GitHub gist or post. A `.zeepy` file also carries the full wallpaper, videos included. Paste a code or link, or drop the file on a new tab, to use one. Undo puts yours back.
- **Community:** designs are issues in a public GitHub repository. Connect one on the Community page. To ship it for everyone, put its name in `package.json` as `"community": "name/repository"`. Close an issue to remove a design.
- **Remote control programs** such as AnyDesk get their own warning, and a file that changed after its check will not open.
- **Scam sites:** Zeepy stops known scam sites and shows a red page. The list comes from [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (MIT licence), updates once a day and is checked on your PC. It cannot know every scam, so still be careful.
- **Passwords:** Menu > Passwords. Zeepy offers to save one when you sign in, and fills it in when you say so. Press Show to see one for 10 seconds. While it shows, Zeepy is left out of streams, recordings and screenshots. Turn on **Hide names too** when you are live, and add a master password if others use your PC.
- **Security keys:** sites cannot open the Windows Security window by themselves. It opens after you pick a passkey button. Turn this off in Settings with **Stop security key pop-ups**.
- **Virus check:** free, no key. Each file's SHA-256 is looked up in Team Cymru's Malware Hash Registry (free for non-commercial use) and [CIRCL hashlookup](https://www.circl.lu/services/hashlookup) (CC-BY), and Microsoft Defender scans it on your PC. A VirusTotal key is optional. Only the hash is sent.

## Spotify, Netflix and others

Zeepy can play protected music and video. The first start fetches Widevine from Google, which takes a moment. Settings > Protected music and video says if it is ready. Each service decides which browsers it allows, so some may refuse or play in lower quality. The Microsoft Store version and `START.bat` cannot play protected music and video.

## Shortcuts
| Keys | Does |
| --- | --- |
| Ctrl+T / Ctrl+W | New tab / close tab |
| Ctrl+Shift+T | Reopen closed tab |
| Ctrl+N / Ctrl+Shift+N | New window / Incognito |
| Ctrl+Shift+E | Extensions |
| Ctrl+Shift+L | Split screen layouts |
| Ctrl+Shift+B | Hide or show the address bar |
| Ctrl+M | Now playing |
| Ctrl+H / Ctrl+J / Ctrl+F | History / downloads / find |

## Code
- `src/main.js`: windows, tabs, dragging and joining
- `src/layout.js`: split maths (`npm test`)
- `src/extensions.js`: extensions, pins, your scripts
- `src/ui/`: tab bar, toolbar, menus

Ad blocking uses the Ghostery engine (MPL-2.0) with EasyList and EasyPrivacy filters.
