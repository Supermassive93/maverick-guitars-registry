// Server-only. Reserved usernames are stored as a keyed hash (HMAC-SHA256), so the database holds no
// readable list of deleted members' names. The key (USERNAME_HASH_KEY) lives only in environment variables.
import { createHmac } from 'node:crypto'

// Fold case, separators and common look-alike characters so "Alex_93" and "a1ex93" collide.
export function normaliseUsername(username: string): string {
  return username
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[_\-.\s]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
}

// userId is only used when the account never chose a username (nothing meaningful to reserve).
export function usernameHash(username: string | null | undefined, userId: string): string {
  const key = process.env.USERNAME_HASH_KEY
  if (!key) throw new Error('USERNAME_HASH_KEY is not set')
  const subject = username && username.trim() ? normaliseUsername(username) : `unnamed:${userId}`
  return createHmac('sha256', key).update(subject).digest('hex')
}
