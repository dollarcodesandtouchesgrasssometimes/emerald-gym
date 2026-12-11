// Checks the built PWA in dist/ (run after `npm run build`): manifest, icons, and that the
// service worker caches only this site's own static files. Exits 1 on the first problem.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = process.argv[2] ?? 'dist'
const read = (file) => readFileSync(join(dist, file), 'utf8')
const problems = []
const check = (ok, message) => ok || problems.push(message)

const manifest = JSON.parse(read('manifest.webmanifest'))
check(manifest.name && manifest.short_name, 'manifest needs name and short_name')
check(manifest.display === 'standalone' && manifest.start_url === '/', 'manifest must open standalone at /')
check(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'), 'manifest needs a 512px maskable icon')
check(manifest.icons.some((icon) => icon.sizes === '192x192'), 'manifest needs a 192px icon')
for (const icon of manifest.icons) check(existsSync(join(dist, icon.src)), `missing icon file ${icon.src}`)
check(existsSync(join(dist, 'apple-touch-icon-180x180.png')), 'missing apple-touch-icon-180x180.png')

const html = read('index.html')
check(/<link rel="manifest" href="\/manifest\.webmanifest"/.test(html), 'index.html does not link the manifest')
check(html.includes('rel="apple-touch-icon"'), 'index.html has no apple-touch-icon')

const sw = read('sw.js')
const precache = [...sw.matchAll(/url:"([^"]+)"/g)].map((match) => match[1])
check(precache.length > 0, 'service worker precaches nothing')
check(precache.every((url) => !/^[a-z]+:\/\//i.test(url)), 'service worker precaches another origin')
check(precache.includes('index.html'), 'app shell (index.html) is not precached')
check(!/supabase/i.test(sw), 'service worker mentions Supabase: no API, auth or storage response may be cached')
check(!/NetworkFirst|StaleWhileRevalidate|CacheFirst/.test(sw), 'service worker has runtime caching: only the precached app shell is allowed')
check(/no-cache/.test(read('_headers').split('/sw.js')[1] ?? ''), '_headers must stop /sw.js being cached')

if (problems.length) {
  console.error(`PWA check failed:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`PWA check passed: ${manifest.icons.length} icons, ${precache.length} precached files, no runtime caching.`)
