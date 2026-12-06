import crypto from 'node:crypto'
// Moves guitar photos that are still on ImgBB into our own public bucket (site-images/guitars/<guitar id>/), with a tile thumbnail
// for each, and points guitars.image_urls / primary_image_url / primary_thumb_url and guitar_photos.url / thumb_url at them.
// Full images are copied byte-for-byte. The old addresses are written to scripts/.guitar-image-backup.json first (for rollback).
//   node scripts/mirror-guitar-images.mjs            dry run
//   node scripts/mirror-guitar-images.mjs --apply
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const apply = process.argv.includes('--apply')
const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
const rules = fs.readFileSync(path.join(root, 'src/lib/image-rules.ts'), 'utf8')
const num = k => Number(rules.match(new RegExp(`export const ${k} = ([0-9]+)`))[1])
const WIDTH = num('THUMB_WIDTH'), QUALITY = num('THUMB_QUALITY')
const base = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SECRET_KEY
if (!key) throw new Error('SUPABASE_SECRET_KEY is missing from .env.local')
const H = { apikey: key }
const J = { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }
const api = async (p, init) => { const r = await fetch(`${base}/rest/v1/${p}`, { headers: H, ...init }); if (!r.ok) throw new Error(`${p} ${r.status}`); return init ? r : r.json() }
const pubBase = `${base}/storage/v1/object/public/site-images/`

const guitars = (await api('guitars?select=id,mgr_id,image_urls,primary_image_url,primary_thumb_url')).filter(g => (g.image_urls ?? []).some(u => u.includes('ibb.co')) || (g.primary_image_url ?? '').includes('ibb.co'))
const photos = await api('guitar_photos?select=id,guitar_id,url,thumb_url')
fs.writeFileSync(path.join(root, 'scripts/.guitar-image-backup.json'), JSON.stringify({ guitars, photos }, null, 1))
console.log(`${guitars.length} guitar(s) with photos on ImgBB. Old addresses saved to scripts/.guitar-image-backup.json`)

async function upload(objectPath, bytes) {
  const r = await fetch(`${base}/storage/v1/object/site-images/${objectPath}`, { method: 'POST', headers: { ...H, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: bytes })
  if (!r.ok) throw new Error(`upload ${r.status} ${await r.text()}`)
}
for (const g of guitars) {
  const map = new Map()   // old url -> { url, thumb }
  const urls = [...new Set([...(g.image_urls ?? []), g.primary_image_url, ...photos.filter(p => p.guitar_id === g.id).map(p => p.url)].filter(u => u && u.includes('ibb.co')))]
  for (const u of urls) {
    const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) throw new Error(`download ${res.status} ${u}`)
    const bytes = Buffer.from(await res.arrayBuffer())
    const meta = await sharp(bytes).metadata()
    if (meta.format !== 'jpeg') throw new Error(`not a jpeg: ${u}`)
    const name = crypto.randomUUID()
    const thumbBytes = meta.width > WIDTH ? await sharp(bytes).rotate().resize({ width: WIDTH }).jpeg({ quality: QUALITY, mozjpeg: true }).toBuffer() : bytes
    console.log(`  ${u.split('/').pop()}  ${meta.width}x${meta.height}  full ${(bytes.length / 1024) | 0} KB, tile ${(thumbBytes.length / 1024) | 0} KB${thumbBytes === bytes ? ' (already tile-sized, same file)' : ''}`)
    if (apply) {
      await upload(`guitars/${g.id}/${name}.jpg`, bytes); await upload(`guitars/${g.id}/${name}_t.jpg`, thumbBytes)
      map.set(u, { url: `${pubBase}guitars/${g.id}/${name}.jpg`, thumb: `${pubBase}guitars/${g.id}/${name}_t.jpg` })
    }
  }
  if (apply) {
    const sw = u => map.get(u)?.url ?? u
    await api(`guitars?id=eq.${g.id}`, { method: 'PATCH', headers: J, body: JSON.stringify({
      image_urls: (g.image_urls ?? []).map(sw), primary_image_url: g.primary_image_url ? sw(g.primary_image_url) : null,
      primary_thumb_url: map.get(g.primary_image_url)?.thumb ?? g.primary_thumb_url }) })
    for (const p of photos.filter(p => p.guitar_id === g.id && map.has(p.url)))
      await api(`guitar_photos?id=eq.${p.id}`, { method: 'PATCH', headers: J, body: JSON.stringify({ url: map.get(p.url).url, thumb_url: map.get(p.url).thumb }) })
    console.log(`  guitar ${g.mgr_id}: switched ${map.size} photos`)
  }
}
console.log(apply ? 'Done.' : 'Dry run only.')
