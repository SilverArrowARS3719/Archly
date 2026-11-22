// Turns the planner screenshots in shots/ into the home page's pictures in public/img/: crop, scale down
// with a box filter, save as JPEG. Run after shooting: node scripts/pictures.mjs
import fs from 'node:fs'
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'

// [source, output, crop x, y, w, h (in source pixels), output width]
const JOBS = [
  ['raw-hero.png', 'planner.jpg', 0, 0, 1600, 620, 1440],
  ['raw-plan.png', 'plan.jpg', 180, 180, 880, 700, 760],
  ['raw-eye.png', 'eye.jpg', 0, 60, 1232, 940, 900],
  ['raw-corner-ltable.png', 'ltable.jpg', 640, 60, 960, 640, 900],
  ['raw-corner-sofa.png', 'drag.jpg', 200, 280, 880, 600, 760],
  ['raw-live.png', 'live.jpg', 0, 0, 1280, 600, 1280],
]

function resize(src, sw, sh, sx, sy, cw, ch, ow) {
  const oh = Math.round((ch * ow) / cw)
  const out = Buffer.alloc(ow * oh * 4)
  const fx = cw / ow, fy = ch / oh
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    let r = 0, g = 0, b = 0, n = 0
    const x0 = sx + Math.floor(x * fx), x1 = sx + Math.max(Math.floor((x + 1) * fx), Math.floor(x * fx) + 1)
    const y0 = sy + Math.floor(y * fy), y1 = sy + Math.max(Math.floor((y + 1) * fy), Math.floor(y * fy) + 1)
    for (let yy = y0; yy < Math.min(y1, sh); yy++) for (let xx = x0; xx < Math.min(x1, sw); xx++) {
      const i = (yy * sw + xx) * 4
      r += src[i]; g += src[i + 1]; b += src[i + 2]; n++
    }
    const o = (y * ow + x) * 4
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255
  }
  return { data: out, width: ow, height: oh }
}

fs.mkdirSync('public/img', { recursive: true })
for (const [file, name, x, y, w, h, ow] of JOBS) {
  const png = PNG.sync.read(fs.readFileSync(`shots/${file}`))
  const img = resize(png.data, png.width, png.height, x, y, Math.min(w, png.width - x), Math.min(h, png.height - y), ow)
  const buf = jpeg.encode(img, 86).data
  fs.writeFileSync(`public/img/${name}`, buf)
  console.log(`${name} ${img.width}x${img.height} ${Math.round(buf.length / 1024)} KB`)
}
