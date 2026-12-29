# yt-presence

Shows the YouTube video you're watching as your Discord status.

Works on Windows with Chrome, Edge or Chromium and the Discord desktop app.

## Setup

1. Download or clone this repo and put the folder somewhere it can stay.
2. Make an app at https://discord.com/developers/applications and copy its Application ID.
3. Paste the ID into `clientId` in `config.json`.
4. Run `install.bat`.
5. Go to `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the `extension` folder.

That's it. Refresh any YouTube tabs you had open and play something. It starts and stops with your browser.

If the extension icon shows a `!`, hover over it to see what's wrong. If you move the folder, run `install.bat` and load the extension again.

To remove it, run `uninstall.bat` and delete the extension.

by aero
