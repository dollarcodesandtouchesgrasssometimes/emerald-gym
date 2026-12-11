import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export async function migratedDb(projectDir, { seed = false } = {}) {
  const db = new PGlite({ extensions: { btree_gist } })
  try { await db.exec(readFileSync(new URL('./bootstrap.sql', import.meta.url), 'utf8')) } catch (e) { throw new Error('bootstrap: ' + e.message) }
  const dir = join(projectDir, 'supabase/migrations')
  for (const file of readdirSync(dir).sort()) {
    try { await db.exec(readFileSync(join(dir, file), 'utf8')) }
    catch (error) { throw new Error(`${file}: ${error.message} ${error.where ?? ''} pos ${error.position ?? ''}`) }
    console.log('applied', file)
  }
  if (seed) { try { await db.exec(readFileSync(join(projectDir, 'supabase/seed.sql'), 'utf8')) } catch (e) { throw new Error('seed.sql: ' + e.message + ' ' + (e.where ?? '')) } console.log('applied seed.sql') }
  return db
}

process.on('unhandledRejection', (e) => { console.error('FAILED:', e.message); process.exit(1) })
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const db = await migratedDb(process.argv[2], { seed: process.argv[3] === 'seed' })
  const r = await db.query(`select count(*)::int n from pg_tables where schemaname='public'`)
  const nr = await db.query(`select tablename from pg_tables where schemaname='public' and not rowsecurity`)
  console.log('public tables', r.rows[0].n, 'without RLS:', nr.rows.map(x => x.tablename))
}
