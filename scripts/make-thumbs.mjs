// Makes reduced-resolution tile copies of the archive images and records them in source_material_images.thumb_url.
// Run locally only (needs the service-role key in .env.local; never put that key on Vercel).
//   node scripts/make-thumbs.mjs            dry run: downloads, resizes, writes previews to scripts/.thumb-preview/, uploads nothing
//   node scripts/make-thumbs.mjs --apply    uploads to the public 'site-images' bucket and sets thumb_url
// Resolution rule lives in src/lib/image-rules.ts (read from there, so there is one source of truth).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const apply = process.argv.includes('--apply')

const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
const rules = fs.readFileSync(path.join(root, 'src/lib/image-rules.ts'), 'utf8')
const num = k => Number(rules.match(new RegExp(`export const ${k} = ([0-9]+)`))[1])
const WIDTH = num('THUMB_WIDTH'), MIN = num('THUMB_MIN_WIDTH'), QUALITY = num('THUMB_QUALITY')

const base = env.NEXT_PUBLIC_SUPABASE_URL
// New-style projects have a 'secret key' (sb_secret_...) in place of the old service_role key. It goes in the apikey header only
// (it is not a JWT, so it must not be sent as a Bearer token). Either name works in .env.local.
const secret = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
const key = apply ? secret : (secret || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
if (!key) throw new Error('SUPABASE_SECRET_KEY is missing from .env.local')
const H = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }

const rows = await (await fetch(`${base}/rest/v1/source_material_images?select=id,image_url,thumb_url&order=id`, { headers: H })).json()
const todo = rows.filter(r => !r.thumb_url)
console.log(`${rows.length} images, ${todo.length} without a thumbnail. Rule: ${WIDTH}px wide, q${QUALITY}, never upscaled (floor ${MIN}px).`)
const preview = path.join(root, 'scripts/.thumb-preview'); fs.mkdirSync(preview, { recursive: true })

let ok = 0, small = 0, failed = 0, totalIn = 0, totalOut = 0
for (const r of todo) {
  try {
    const res = await fetch(r.image_url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) throw new Error(`download ${res.status}`)
    const input = Buffer.from(await res.arrayBuffer())
    const meta = await sharp(input).metadata()
    const target = Math.min(WIDTH, meta.width)               // never upscale
    if (meta.width <= WIDTH) {                                // already tile-sized: re-encoding would only lose quality
      small++; console.log(`  skip ${r.id}: original is ${meta.width}px wide (${(input.length / 1024) | 0} KB), used as is`); continue
    }
    const out = await sharp(input).rotate().resize({ width: target, withoutEnlargement: true })
      .jpeg({ quality: QUALITY, mozjpeg: true }).toBuffer()   // metadata (EXIF/GPS) is dropped by default
    if (out.length > input.length * 0.85) {                   // not worth it: keep the original, lose nothing
      small++; console.log(`  skip ${r.id}: thumb would save under 15% (${(input.length / 1024) | 0} -> ${(out.length / 1024) | 0} KB), used as is`); continue
    }
    totalIn += input.length; totalOut += out.length
    fs.writeFileSync(path.join(preview, `${r.id}.jpg`), out)
    if (apply) {
      const objectPath = `archive/thumbs/${r.id}.jpg`
      const up = await fetch(`${base}/storage/v1/object/site-images/${objectPath}`, {
        method: 'POST', headers: { ...H, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: out })
      if (!up.ok) throw new Error(`upload ${up.status} ${await up.text()}`)
      const pub = `${base}/storage/v1/object/public/site-images/${objectPath}`
      const patch = await fetch(`${base}/rest/v1/source_material_images?id=eq.${r.id}`, {
        method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ thumb_url: pub }) })
      if (!patch.ok) throw new Error(`db ${patch.status}`)
    }
    ok++
    console.log(`  ${r.id}  ${meta.width}x${meta.height} (${(input.length / 1024) | 0} KB) -> ${target}px (${(out.length / 1024) | 0} KB)`)
  } catch (e) { failed++; console.log(`  FAILED ${r.id}: ${e.message}`) }
}
console.log(`Thumbnailed images: ${(totalIn/1048576).toFixed(1)} MB of originals become ${(totalOut/1048576).toFixed(1)} MB.`)
console.log(`Done: ${ok} thumbnails, ${small} left as they are (already small or no real saving), ${failed} failed. ${apply ? 'Uploaded.' : 'Dry run only (nothing uploaded). Previews in scripts/.thumb-preview/'}`)
