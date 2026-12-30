# Zeepy Browser

A Windows browser you can customise and share. It's still in beta, so expect some bugs here and there. Don't be shy to report them or tell me how to fix them.

<img width="900" alt="Zeepy new tab page with a custom wallpaper" src="https://github.com/user-attachments/assets/7c5c2af8-cd59-4ba6-a5ed-7f2ed30f52ce" />

## Download

-- Either click Download or follow the steps at the bottom to install

[Download](https://github.com/epp977ool/zeepy-browser/blob/main/Zeepy%20browsers%20Installer.exe) (for windows only)

--Steps
1. Go to [Releases](https://github.com/epp977ool/zeepy-browser/releases) and download **Zeepy-Setup.exe** from the newest version.
2. Run it. It's small and downloads the rest of Zeepy for you (about 110 MB).
3. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**. It shows up because the app is new and not signed yet.
4. Open Zeepy from the icon on your desktop.

Installing on a PC without internet? Download **Zeepy-Full-Installer.exe** instead. It has everything inside.

Zeepy updates itself when you close it. You can change that in Settings > Updates.

Needs Windows 10 or 11 (64-bit). To remove it, go to Windows Settings > Apps.

### Don't trust it? Check it first

Each [release](https://github.com/epp977ool/zeepy-browser/releases) lists the SHA-256 of both installers. Search them on [VirusTotal](https://www.virustotal.com/gui/home/search), or upload the file there yourself.

To make sure your copy is the real one, open PowerShell in the folder you downloaded it to and run this. It should show the same code.

```powershell
Get-FileHash Zeepy-Setup.exe
```

If it doesn't match, don't run it. If your antivirus flags it, tell me on Discord.

## What it looks like

**Wanna doomscroll or watch some streams while you do your school work?**

<img width="900" alt="Streams and videos side by side" src="https://github.com/user-attachments/assets/374cbeac-055f-453d-af30-7eea072c108e" />

**Design your new tab.** Move everything wherever you want, and use a picture, GIF or 4K video as your wallpaper, like Wallpaper Engine. Cursor effects too.

<img width="396" alt="The Customise panel on the Cursor tab" src="https://github.com/user-attachments/assets/c2d56332-2374-40f9-a4e8-a9b7ae175c5f" />

**Group your shortcuts and emails**

<img width="393" alt="Shortcuts grouped into a folder" src="https://github.com/user-attachments/assets/6bcc2fdf-c3e7-4fe6-aed2-5abd5fbec088" /> <img width="294" alt="Email list with search" src="https://github.com/user-attachments/assets/e81a8a59-2aac-460c-90ab-2328f9d0a499" />

**Extensions from the Chrome Web Store.** Some might not work yet. I'll try to fix those.

<img width="900" alt="Adding an extension from the Chrome Web Store" src="https://github.com/user-attachments/assets/aa9840c6-fa89-4679-99df-985262c2da75" />

## What it does

- **Split screen:** drag tabs out and dock them side by side.
- **Your own look:** wallpapers, colours, icons, fonts, layouts and cursor effects.
- **Sharing:** send your whole design as a code, link or file.
- **Tabs:** groups, search, and tabs on any side of the window.
- **Dark mode:** uses a site's own dark mode, or forces it.
- **Chrome extensions:** many work, but not all.
- **Download checks:** files are checked for known viruses before you open them.

## Help and contact

- **Discord:** https://discord.gg/QXUgV7S8s
- **Bugs:** post in the forum on my Discord, or [open an issue here](https://github.com/epp977ool/zeepy-browser/issues). Say what you did, what happened, and add a screenshot.

## Run it from the code

1. Install [Node.js](https://nodejs.org).
2. Download [zeepy-browser.zip](https://github.com/epp977ool/zeepy-browser/raw/main/zeepy-browser.zip) and extract it.
3. Open the `pane-browser` folder and double-click `START.bat`.

## License

Zeepy Browser is open source under the [Mozilla Public License 2.0](LICENSE).

## Code signing policy

We have applied for free code signing provided by [SignPath.io](https://about.signpath.io/), with a certificate by [SignPath Foundation](https://signpath.org/). Releases are not signed by them yet.

- **Author, reviewer and approver:** [epp977ool](https://github.com/epp977ool)
- **Privacy:** see the [privacy policy](PRIVACY.md).
