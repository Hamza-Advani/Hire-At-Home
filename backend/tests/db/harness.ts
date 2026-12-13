/**
 * Runs the real migrations in an in-memory Postgres (PGlite) that emulates
 * the parts of Supabase the schema relies on: the anon / authenticated /
 * service_role roles, the auth schema with auth.users and auth.uid(), and
 * Supabase's default grants on the public schema.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATIONS_DIR = join(process.cwd(), 'supabase', 'migrations')

const SUPABASE_EMULATION = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(SUPABASE_EMULATION)
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'))
    } catch (err) {
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`)
    }
  }
  return db
}

export type Role = 'anon' | 'authenticated' | 'service_role'

/**
 * Run `fn` inside a transaction as the given database role and user id,
 * the same way PostgREST does for each API request. Always rolled back
 * unless `commit` is true.
 */
export async function as<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
  commit = false,
): Promise<T> {
  let result!: T
  const rollback = new Error('rollback')
  try {
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
      await tx.exec(`set local role ${role}`)
      result = await fn(tx)
      if (!commit) throw rollback
    })
  } catch (err) {
    if (err !== rollback) throw err
  }
  return result
}

/** Insert an auth user (fires the profile trigger) as the superuser. */
export async function createUser(
  db: PGlite,
  id: string,
  email: string,
  meta: Record<string, string>,
): Promise<void> {
  await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
    id,
    email,
    JSON.stringify(meta),
  ])
}
