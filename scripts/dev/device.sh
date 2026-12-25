#!/usr/bin/env bash
# Helpers for looking at the preview app on a device over adb (Git Bash): `. scripts/dev/device.sh`, then
#   dev            show the page from the dev server on this machine (npm run dev) in the app
#   shot NAME      a screenshot of the main screen into $SHOTS/NAME.png, and the page's console since the last one
#   pad BUTTON     press a button of the pad: a b x y l1 r1 l2 r2 select start l3 r3 up down left right
SHOTS="${SHOTS:-${TMPDIR:-/tmp}}"
APP=dev.flexoid.preview
dev() { adb reverse tcp:5173 tcp:5173 >/dev/null && adb shell am start -n $APP/.MainActivity --es url "http://localhost:5173/preview.html${1:-}" >/dev/null; }
shot() { adb exec-out screencap -p > "$SHOTS/$1.png"; adb logcat -d -s FlexoidPreview:V | grep -v "^-----" | tail -${2:-8}; adb logcat -c; }
pad() {
  for b in "$@"; do
    case $b in a) k=96;; b) k=97;; x) k=99;; y) k=100;; l1) k=102;; r1) k=103;; l2) k=104;; r2) k=105;; select) k=109;; start) k=108;; l3) k=106;; r3) k=107;; up) k=19;; down) k=20;; left) k=21;; right) k=22;; *) echo "no button $b"; return 1;; esac
    adb shell input gamepad -d 0 keyevent $k
  done
}
