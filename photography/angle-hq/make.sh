#!/usr/bin/env bash
# Angle HQ (the fictional office building) from angle-hq-master.png (lossless, 7600×4276) into dist/photography/:
#   full/       the whole frame at five widths: lossless (PNG, WebP) and lossy (JPEG q90, WebP q85, HEIC q85)
#   wallpaper/  crops for screens: JPEG q90 and lossless PNG
# `npm run photos` when the master or a crop changes. Needs ImageMagick, and macOS's sips for HEIC (skipped
# elsewhere). `npm run build` keeps dist/photography/ and lists it.
set -euo pipefail
cd "$(dirname "$0")"
out=../../dist/photography
rm -rf "$out" && mkdir -p "$out/full" "$out/wallpaper"
m=angle-hq-master.png

for w in 7600 5120 3840 1920 1280; do
  b="$out/full/angle-hq-$w"
  if [ "$w" = 7600 ]; then cp "$m" "$b.png"; else magick "$m" -resize "${w}x" -strip "PNG24:$b.png"; fi
  magick "$b.png" -strip -interlace JPEG -sampling-factor 4:2:0 -quality 90 "$b.jpg"
  magick "$b.png" -strip -quality 85 -define webp:method=6 "$b.webp"
  magick "$b.png" -strip -define webp:lossless=true -define webp:method=6 "$b-lossless.webp"
  if command -v sips >/dev/null; then sips -s format heic -s formatOptions 85 "$b.png" --out "$b.heic" >/dev/null; fi
done

# name            crop (WxH+X+Y of the master)  size
while read -r name crop size; do
  b="$out/wallpaper/angle-hq-$name"
  magick "$m" -crop "$crop" +repage -resize "${size}^" -gravity center -extent "$size" -strip "PNG24:$b.png"
  magick "$b.png" -strip -interlace JPEG -sampling-factor 4:2:0 -quality 90 "$b.jpg"
done <<'CROPS'
5k              7600x4276+0+0        5120x2880
4k              7600x4276+0+0        3840x2160
macbook-pro-16  6615x4276+200+0      3456x2234
macbook-pro-14  6585x4276+200+0      3024x1964
iphone-pro-max  1968x4276+1150+0     1320x2868
iphone-pro      1968x4276+1150+0     1206x2622
square          3000x3000+1040+450   2048x2048
og              7600x3990+0+143      1200x630
CROPS
du -sh "$out"/*
