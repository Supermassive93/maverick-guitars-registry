// Copies each archive image from ImgBB into our own 'site-images' bucket, byte-for-byte (no re-encoding, so no quality loss),
// then points source_material_images.image_url at the copy. The old address is kept in image_url_legacy for rollback.
// A row is only switched after the stored copy has been downloaded again and matches the original exactly.
//   node scripts/mirror-full.mjs            dry run (downloads and checks, uploads nothing)
//   node scripts/mirror-full.mjs --apply
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const root = path.resolve(import.meta.dirname, '..')
const apply = process.argv.includes('--apply')
const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
const base = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
if (!key) throw new Error('SUPABASE_SECRET_KEY is missing from .env.local')
const H = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
const sha = b => crypto.createHash('sha256').update(b).digest('hex')

const rows = await (await fetch(`${base}/rest/v1/source_material_images?select=id,image_url,image_url_legacy&order=id`, { headers: H })).json()
const todo = rows.filter(r => !r.image_url_legacy && r.image_url.includes('ibb.co'))
console.log(`${rows.length} images, ${todo.length} still on ImgBB.`)
let ok = 0, failed = 0
for (const r of todo) {
  try {
    const res = await fetch(r.image_url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) throw new Error(`download ${res.status}`)
    const bytes = Buffer.from(await res.arrayBuffer())
    const type = res.headers.get('content-type')?.split(';')[0]
    const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : null
    if (!ext) throw new Error(`unexpected type ${type}`)
    if (apply) {
      const objectPath = `archive/full/${r.id}.${ext}`
      const up = await fetch(`${base}/storage/v1/object/site-images/${objectPath}`, {
        method: 'POST', headers: { ...H, 'Content-Type': type, 'x-upsert': 'true' }, body: bytes })
      if (!up.ok) throw new Error(`upload ${up.status} ${await up.text()}`)
      const pub = `${base}/storage/v1/object/public/site-images/${objectPath}`
      const back = Buffer.from(await (await fetch(pub)).arrayBuffer())
      if (sha(back) !== sha(bytes)) throw new Error('stored copy does not match the original; not switching')
      const patch = await fetch(`${base}/rest/v1/source_material_images?id=eq.${r.id}`, {
        method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ image_url_legacy: r.image_url, image_url: pub }) })
      if (!patch.ok) throw new Error(`db ${patch.status}`)
    }
    ok++; console.log(`  ok ${r.id} ${type} ${(bytes.length / 1024) | 0} KB`)
  } catch (e) { failed++; console.log(`  FAILED ${r.id}: ${e.message}`) }
}
console.log(`Done: ${ok} ok, ${failed} failed. ${apply ? 'Switched to our own storage.' : 'Dry run only.'}`)
