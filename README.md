# Family Dashboard

A touch dashboard for a 10.1" Frameo photo frame (1280×800, Android 8.1): calendar, to-do list, a
note, and a photo slideshow when nobody is touching it. Built as a Christmas gift.

Adapted from Wes Bos's [photo-frame-dashboard](https://github.com/wesbos/photo-frame-dashboard)
(MIT). The `kiosk/` Android app is his, with three additions: it fetches calendar feeds for the page
(they block direct browser access), serves photos from the frame's `Pictures` and `DCIM` folders, and
runs a small photo upload page on port 8080 for phones (`UploadServer.java`, key-protected).
Fonts: Nunito, Lora and Caveat (SIL OFL, `site/fonts/`). QR codes: qrcode-generator (MIT).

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
  public calendar link, Outlook published calendar). Add as many as you like in Settings. The
  "Connect a calendar" dialog shows a QR code: the phone page (`site/calendar.html`, served by the
  frame on :8080) has per-app help and sends the pasted link to the frame, so nobody types it.
- **Weather:** add the Weather box, tap it, and search your city or ZIP (Open-Meteo, no account).
- **Sports:** add the Sports box, tap it, and follow teams from the NFL, NBA, MLB, NHL, college football and college basketball. It shows today’s game (live score while it’s on) or the next game. Scores come from ESPN’s public feed (no account, but unofficial, so it may change).
- **Stocks:** add the Stocks box, tap it, and add tickers (like AAPL or KO). Each shows the price, today’s change and a small chart of the day. In a one-row box, turn on **Scrolling ticker** for a ticker tape. Prices come from Yahoo Finance’s public feed (unofficial, can lag about 15 minutes).
- **Recipes:** tap the serving-dish button at the top, scan the code with a phone on the same Wi-Fi, and paste a recipe link. The frame reads the recipe block most recipe sites include and shows the ingredients and steps until you tap Close. Tap a line to cross it off.
- **Cookbook:** tap **Save to Cookbook** at the bottom of a recipe. The Cookbook box cycles through saved titles; tap it to search saved recipes (by name or ingredient) and open one full screen. Recipes are saved whole on the frame, so they still open if the site changes.
- **News:** add the News box for the latest headlines, with the source and how long ago each was posted. NBC News and the New York Times are on to start; tap the box to switch on NPR, BBC, CBS, ABC, Fox, the Guardian or Google News, or follow a topic or town. Tapping the box opens Headlines (5 to a page) and Sources tabs; tap a headline for a QR code to read the story on a phone. Headlines come from each outlet's free public RSS feed.
- **Timer:** add the Timer box and tap it to set a time (quick buttons or hours/minutes/seconds). Pause, Resume and Cancel sit on the box while it runs. When it ends, a pop-up shows over everything (even the photo slideshow) and a chime repeats until you tap Done or Start again. It keeps time through a reload.
- **Word of the day:** shows Merriam-Webster’s Word of the Day from their public feed (word, part of speech, short meaning, example). If the frame is offline it uses a built-in list of 368 words (`site/words.js`), one per day.
- **Wi-Fi:** Settings → **Wi-Fi** lists nearby networks. Tap one and type its password to join. The first time, Android asks to allow location access, which Android 6 needs before it lists networks. If Location is off, use **Open Android's Wi-Fi settings**. A network saved in Android's own Wi-Fi screen may need to be forgotten there before a new password can be set here.
- **Photos:** Settings → **See and delete photos**: tap photos to pick them, then **Delete images**.
  Settings → **Add photos from a phone** shows a QR code. Anyone on the same Wi-Fi
  scans it with their camera, picks photos, and they're shrunk and saved to the frame
  (`/sdcard/Pictures/Dashboard`). Anything in `Pictures` or `DCIM` shows, so `adb push` works too.
- **Arrange:** tap ✏️ (or hold a finger on any box) to arrange the home screen: drag boxes to
  move them (boxes in the way swap places), drag the ◢ corner to resize, × to remove, and the
  chips at the top to add. Boxes snap to a 6×4 grid and can never go off screen. Boxes: calendar,
  to-do, notes, photos, fun fact, countdown. The time sits centered at the top.
- **Customize:** ⚙️ sets the color theme, accent, font, text size, sound (the frame's speaker volume, with a Test chime) and night mode.
- **Updates:** each night (and from ⚙️ → Check for updates) the frame looks at the `latest` release
  on GitHub. Publishing a GitHub release (any tag) copies its `site/` there as `site.zip` and
  `version.json`; pushing to main only rebuilds the USB kit. When `version.json` has a higher build, ⚙️ gets a dot and Settings shows
  "Update available". Update now downloads `site.zip` and reloads; settings, photos and notes stay.
  If the new version doesn't start within 90 seconds, the frame goes back to the old one. This
  also offers a newer frame app when the release's `kiosk/VERSION` is higher (Android asks to
  Install; the first time it may ask to turn on Unknown sources). Bump `kiosk/VERSION` with every
  kiosk change. It needs
  the repo to be public.
- **iCloud shared album:** ⚙️ → Photos → Add album link takes a shared album's Public Website
  link (classic `icloud.com/sharedalbum/#B0…` or the newer `photos.icloud.com/shared/album/…`).
  The frame app copies it into `Pictures/Shared Album` every 4 hours (up to 500 photos, ~2048 px
  JPEGs), so it mixes with the other photos and works offline. Newer albums need frame app 9.
- **Sleep mode:** ⚙️ → Sleep mode turns the screen off between two times (off by default). Tap the
  dark screen to use it for 5 minutes. Screen-off and wake-up need the Build 48 frame app (USB);
  older apps just show a black screen.
- **Typing:** every text box opens in the top half of the screen so the keyboard never covers it.
- **Stuck?** Hold two fingers still on the screen for 2 seconds for the frame menu (Wi-Fi, reload).

## Developing

The build number (`data-build` on the version line at the bottom of Settings in `site/index.html`)
goes up by 1 with every version installed on a frame. It isn't shown; Settings shows "Version 1.0".

`site/` is plain HTML/CSS/JS with no build step; open `site/index.html` through any local web
server to preview (calendars only load there when the feed allows it, the frame app proxies
them). Keep it working on the frame's old WebView (Chrome 61): no `?.`/`??`, no flex `gap`, no
modules.

Pushing to `main` builds the app and publishes `frame-kit.zip` to the `latest` release
(`.github/workflows/build.yml`). The calendar reader has a test: `TZ=America/New_York node test/ics.test.js`.
