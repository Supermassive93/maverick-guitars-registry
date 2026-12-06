// Server-only. Talks to Postgres as the restricted `username_service` role, which can run
// four functions (get_email_from_username, is_username_available, is_username_reserved, set_username_checked) and nothing else.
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

export async function isUsernameReserved(hash: string): Promise<boolean> {
  const rows = await db()`select public.is_username_reserved(${hash}) as reserved`
  return rows[0]?.reserved === true
}

// Only call with a user id taken from a verified session. Returns false if the name is invalid or taken.
export async function setUsernameChecked(userId: string, username: string): Promise<boolean> {
  const rows = await db()`select public.set_username_checked(${userId}::uuid, ${username}) as ok`
  return rows[0]?.ok === true
}
