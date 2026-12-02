# Family Dashboard

A touch dashboard for a 10.1" Frameo photo frame (1280×800, Android 8.1): calendar, to-do list, a
note, and a photo slideshow when nobody is touching it. Built as a Christmas gift.

Adapted from Wes Bos's [photo-frame-dashboard](https://github.com/wesbos/photo-frame-dashboard)
(MIT). The `kiosk/` Android app is his, with two additions: it fetches calendar feeds for the page
(they block direct browser access) and serves photos from the frame's `Pictures` and `DCIM` folders.

## Setting up a frame

1. On the frame: **Settings → About → Enable Beta Program**, then turn on **ADB access**.
2. Plug the frame into your computer with a **USB-A to USB-C** cable (USB-C to USB-C often doesn't work)
   and accept the "Allow USB debugging" prompt on the frame.
3. Install `adb` ([Android platform-tools](https://developer.android.com/tools/releases/platform-tools)).
4. Download `frame-kit.zip` from this repo's **Releases** page, unzip it, and run:

```sh
./setup-frame.sh                                  # basic setup
./setup-frame.sh --photos ~/Pictures/ForMom       # also copy photos onto the frame
./setup-frame.sh --calendar 'https://…/basic.ics' --calendar-name Family   # pre-connect a calendar
./setup-frame.sh --undo                           # back to the stock Frameo app
```

The script installs the dashboard app, makes it the home screen, and turns off the Frameo app.
On first start the frame shows a short welcome tour. **Settings → Reset the dashboard** erases
everything and shows the tour again.

On Windows, run the script from Git Bash or WSL.

## Using it

- **Calendars:** any calendar with an iCal/ICS link (Google "secret address in iCal format", iCloud
  public calendar link, Outlook published calendar). Add as many as you like in Settings.
- **Photos:** anything in the frame's `Pictures` or `DCIM` folders. Add more with
  `adb push photos/. /sdcard/Pictures/Dashboard/` or by copying over USB.
- **Customize:** the ⚙️ button turns boxes on/off and reorders them.
- **Stuck?** Hold two fingers still on the screen for 2 seconds for the frame menu (Wi-Fi, reload).

## Developing

`site/` is plain HTML/CSS/JS with no build step; open `site/index.html` through any local web
server to preview (calendars only load there when the feed allows it, the frame app proxies
them). Keep it working on the frame's old WebView (Chrome 61): no `?.`/`??`, no flex `gap`, no
modules.

Pushing to `main` builds the app and publishes `frame-kit.zip` to the `latest` release
(`.github/workflows/build.yml`). The calendar reader has a test: `TZ=America/New_York node test/ics.test.js`.
