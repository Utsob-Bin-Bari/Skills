#!/bin/zsh
# Page count, link targets and extracted text of a PDF, as a text-based ATS parser sees it (macOS PDFKit).
# Usage: pdf-text.sh <file.pdf>
set -u
F="${1:?pdf file}"; F="${F:A}"
[ -f "$F" ] || { echo "Not found: $F"; exit 1; }
osascript -l JavaScript - "$F" <<'EOF'
ObjC.import("PDFKit");
function run(argv) {
  var d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  if (!d || d.isNil()) return "Could not open PDF";
  var out = ["pages=" + d.pageCount, "links:"];
  for (var i = 0; i < d.pageCount; i++) {
    var a = d.pageAtIndex(i).annotations;
    for (var j = 0; j < a.count; j++) {
      var u = a.objectAtIndex(j).URL;
      if (u && !u.isNil()) out.push("  p" + (i + 1) + " " + u.absoluteString.js);
    }
  }
  out.push("text:");
  for (var p = 0; p < d.pageCount; p++) out.push("--- page " + (p + 1) + " ---", d.pageAtIndex(p).string.js);
  return out.join("\n");
}
EOF
