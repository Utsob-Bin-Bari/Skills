#!/bin/zsh
# Capture a LinkedIn profile from the user's logged-in Chrome: page text + window screenshots.
# Usage: capture-linkedin.sh <profile-url> <out-dir>
# Needs: Chrome → View → Developer → Allow JavaScript from Apple Events.
#        Screen Recording permission for screenshots (text capture works without it).
# Never use a variable named `path` in zsh: it is tied to PATH.
set -u
URL="${1:?profile URL}"; OUT="${2:?output dir}"
URL="${URL%/}"; mkdir -p "$OUT"
SLUG="${URL##*/in/}"

find_tab() {
  osascript -e "tell application \"Google Chrome\"
    repeat with w from 1 to count of windows
      repeat with t from 1 to count of tabs of window w
        if URL of tab t of window w contains \"/in/$SLUG\" then return (w as text) & \" \" & (t as text)
      end repeat
    end repeat
  end tell"
}
WT=$(find_tab)
if [ -z "$WT" ]; then open -a "Google Chrome" "$URL/"; sleep 6; WT=$(find_tab); fi
[ -n "$WT" ] || { echo "No Chrome tab with the profile; is the user logged in?"; exit 1; }
W=${WT% *}; T=${WT#* }

js() { osascript -e "tell application \"Google Chrome\" to execute tab $T of window $W javascript \"$1\""; }
js "1" >/dev/null 2>&1 || { echo "Enable Chrome → View → Developer → Allow JavaScript from Apple Events, then rerun."; exit 1; }

osascript -e "tell application \"Google Chrome\" to set active tab index of window $W to $T" \
          -e 'tell application "System Events" to set frontmost of process "Google Chrome" to true' >/dev/null
sleep 2
WID=$(osascript -l JavaScript -e 'ObjC.import("CoreGraphics");var a=ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1|16,0));var id="";for(var i=0;i<a.count;i++){var d=a.objectAtIndex(i);var n=d.objectForKey("kCGWindowName");if(d.objectForKey("kCGWindowOwnerName").js=="Google Chrome"&&n&&!n.isNil()&&n.js.indexOf("LinkedIn")>=0){id=d.objectForKey("kCGWindowNumber").js;break}};id')

i=0
for pg in "/" "/details/experience/" "/details/projects/" "/details/skills/" "/details/education/" "/details/featured/" "/details/languages/"; do
  name=$(echo "$pg" | tr '/' '_')
  osascript -e "tell application \"Google Chrome\" to set URL of tab $T of window $W to \"$URL$pg\""
  sleep 7
  for k in 1 2 3 4 5 6; do js "window.scrollTo(0,document.documentElement.scrollHeight)" >/dev/null; sleep 1.2; done
  js "(document.querySelector('main')||document.body).innerText" > "$OUT/text$name.txt"
  if [ -n "$WID" ]; then
    H=$(js "document.documentElement.scrollHeight"); y=0
    while [ "$y" -lt "${H:-0}" ] && [ "$y" -le 9000 ]; do
      js "window.scrollTo(0,$y)" >/dev/null; sleep 1.2; i=$((i+1))
      screencapture -x -o -l "$WID" "$OUT/$(printf %02d $i)$name.png" 2>/dev/null || { WID=""; echo "Screenshots unavailable (Screen Recording permission)"; break; }
      y=$((y+850))
    done
  fi
done
osascript -e "tell application \"Google Chrome\" to set URL of tab $T of window $W to \"$URL/\""
echo "Saved to $OUT:"; ls "$OUT"
echo "Note: the skills page lazy-loads; ask the user for screenshots of the full skills list."
