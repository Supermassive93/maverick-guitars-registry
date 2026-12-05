// Server-only. Talks to Postgres as the restricted `username_service` role, which can run
// exactly two functions (get_email_from_username, is_username_available) and nothing else.
// Never import this from a client component.
import postgres from 'postgres'

let sql: ReturnType<typeof postgres> | null = null

function db() {
  if (!sql) {
    const url = process.env.USERNAME_SERVICE_DATABASE_URL
    if (!url) throw new Error('USERNAME_SERVICE_DATABASE_URL is not set')
    // prepare:false is required for Supabase's transaction pooler
    sql = postgres(url, { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 5 })
  }
  return sql
}

export async function resolveEmailFromUsername(username: string): Promise<string | null> {
  const rows = await db()`select public.get_email_from_username(${username}) as email`
  return (rows[0]?.email as string | null) ?? null
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const rows = await db()`select public.is_username_available(${username}) as ok`
  return rows[0]?.ok === true
}
