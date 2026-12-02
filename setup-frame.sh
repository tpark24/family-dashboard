#!/usr/bin/env bash
# One-command setup for a Frameo frame that already has ADB on (Android 6 to 10;
# first used on a YunQiDeer YQ101009 / DPF102, Rockchip RK3126, Android 6.0.1).
#
#   ./setup-frame.sh                         install the dashboard and make it the home screen
#   ./setup-frame.sh --photos ~/Pictures/Mom also copy a folder of photos onto the frame
#   ./setup-frame.sh --calendar <ics-url> [--calendar-name Family]   pre-connect a calendar
#   ./setup-frame.sh --undo                  put the frame back to the stock Frameo app
#
# Needs `adb` on this computer and family-dashboard.apk next to this script
# (download it from the repo's Releases page).
set -euo pipefail
cd "$(dirname "$0")"

PKG=com.wesbos.homehq
FRAMEO=net.frameo.frame
APK=family-dashboard.apk
PHOTOS=""; CAL=""; CAL_NAME="Calendar"; UNDO=0

while [ $# -gt 0 ]; do
  case "$1" in
    --photos) PHOTOS="$2"; shift 2 ;;
    --calendar) CAL="$2"; shift 2 ;;
    --calendar-name) CAL_NAME="$2"; shift 2 ;;
    --apk) APK="$2"; shift 2 ;;
    --undo) UNDO=1; shift ;;
    -h|--help) sed -n 2,11p "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 1 ;;
  esac
done

say() { printf '\n==> %s\n' "$*"; }
urlencode() {
  local s="$1" out="" c i
  for ((i = 0; i < ${#s}; i++)); do
    c="${s:i:1}"
    case "$c" in [a-zA-Z0-9.~_-]) out+="$c" ;; *) out+=$(printf '%%%02X' "'$c") ;; esac
  done
  printf '%s' "$out"
}

command -v adb >/dev/null || { echo "adb not found. Install Android platform-tools first." >&2; exit 1; }
say "Looking for the frame"
adb wait-for-device
echo "Found: $(adb shell getprop ro.product.model | tr -d '\r'), Android $(adb shell getprop ro.build.version.release | tr -d '\r')"

if [ "$UNDO" = 1 ]; then
  say "Restoring the Frameo app"
  adb shell pm enable "$FRAMEO" || true
  adb shell pm enable android.rockchip.update.service >/dev/null 2>&1 || true
  adb uninstall "$PKG" || true
  adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null
  echo "Done. Frameo is back."
  exit 0
fi

[ -f "$APK" ] || { echo "Can't find $APK. Download it from the repo's Releases page and put it next to this script." >&2; exit 1; }

say "Installing the dashboard app"
adb install -r "$APK"
# Lets the slideshow read photos in Pictures/ and DCIM/, and phones save photos via the QR code.
adb shell pm grant "$PKG" android.permission.READ_EXTERNAL_STORAGE
adb shell pm grant "$PKG" android.permission.WRITE_EXTERNAL_STORAGE
adb shell mkdir -p /sdcard/Pictures/Dashboard

if [ -n "$PHOTOS" ]; then
  say "Copying photos from $PHOTOS"
  adb shell mkdir -p /sdcard/Pictures/Dashboard
  adb push "$PHOTOS"/. /sdcard/Pictures/Dashboard/
fi

URL="http://127.0.0.1:8765/"
[ -n "$CAL" ] && URL="${URL}?ics=$(urlencode "$CAL")&calname=$(urlencode "$CAL_NAME")"

say "Starting the dashboard and making it the home screen"
adb shell "am start -n $PKG/.MainActivity --es url '$URL' --ez home true --ez boot true --ez bootanim_exit true" >/dev/null
sleep 3
ok=0
for _ in 1 2 3; do
  if adb shell cmd package set-home-activity "$PKG/.Home" 2>&1 | grep -qi success; then ok=1; break; fi
  sleep 3
done
if [ "$ok" = 0 ]; then
  adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null
  # Android 6 has no set-home-activity, so the choice is made on the frame.
  echo "ON THE FRAME: tap 'Family Dashboard', then 'Always'."
fi

say "Turning off the stock Frameo app"
# Android 6 refuses this without root; the dashboard still wins as Home and opens itself at boot.
adb shell pm disable-user --user 0 "$FRAMEO" 2>&1 | grep -q "new state: disabled" \
  && echo "Frameo turned off." || echo "Couldn't turn Frameo off (normal on Android 6). The dashboard still opens at boot."
# The vendor updater could push firmware that undoes this setup.
adb shell pm disable-user --user 0 android.rockchip.update.service >/dev/null 2>&1 || true

say "Checking"
adb shell cmd package resolve-activity -c android.intent.category.HOME -a android.intent.action.MAIN 2>/dev/null | grep -q "$PKG" \
  && echo "Home screen: Family Dashboard ✓" || echo "Home screen check inconclusive; reboot the frame to confirm."
echo "Wait 30 seconds before unplugging or rebooting, so Android saves the home setting."
echo "Undo any time with: ./setup-frame.sh --undo"
