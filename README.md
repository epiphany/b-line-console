# B-Line Console

A desktop app for the [B-Line](https://github.com/nxtlvlyt/b-line) web UI with an enterprise-style look.

> Unofficial community project. Not affiliated with or endorsed by Intel or nxtlvltech.

## What it does
- Signs in automatically (optional), so you do not paste the API key every time
- Starts, stops, restarts and health-checks a local B-Line from the **Server** menu (Linux)
- Sets up Codex CLI, OpenCode or Continue from the **Connect tools** menu, with a preview first
- Command palette and shortcuts (see below)
- Tells you when a reply finishes while the window is in the background
- Opens your B-Line server in its own window, with no browser needed
- Adds a branded header, an overview row (status, model, context, address) and side navigation
- Remembers your server address (change it under **Server → Change address**)
- Sends nothing anywhere except to the server you enter; a saved key is encrypted with your system's key storage

The app does not contain B-Line. You need a B-Line server running on this machine or one you can reach.

## Shortcuts
| Keys | Action |
|---|---|
| Ctrl+K | Command palette |
| Ctrl+N | New chat |
| Ctrl+L | Write a message |
| Ctrl+1 to 8 | Switch tabs |
| Esc | Stop the reply |
| Ctrl+Shift+Space | Bring the console forward from any program (some Linux desktops block this) |

On macOS use Cmd instead of Ctrl.

## Adapting to B-Line updates
B-Line's screens are loaded live from your server, so new B-Line features appear without updating this app. The styling sits on top and checks what it finds:

| If an update... | The app... |
|---|---|
| adds features or tabs | shows them as they are |
| renames a value on the overview row | hides that card |
| changes the tab structure | drops the side menu and overview row, and keeps B-Line's layout |
| breaks the look in some other way | can be switched to **Look → Original B-Line look** |

No add-on can guarantee every future change will look right, but the original screens are always one click away.

## Install
- **Windows:** run `B-Line-Console-Setup.exe`. The installer is unsigned, so Windows may warn you; choose **More info → Run anyway** only if you got the file from a source you trust.
- **Ubuntu/Debian:** `sudo apt install ./b-line-console_0.4.0_amd64.deb`
- **Other Linux:** `chmod +x B-Line-Console.AppImage`, then run it.

The default address is `http://127.0.0.1:8000/ui`.

## Build from source
```
npm ci
npm start
npm run dist:linux    # or dist:win, on Windows
```
Or run the **Build installers** workflow from the repository's Actions tab.

## Status
Version 0.4.0. Server controls and tool setup were tested with stand-ins, not a real B-Line install. Tested on Linux against the B-Line web UI with a stand-in model, not on Intel Arc hardware. The Windows installer has not been run on Windows.
