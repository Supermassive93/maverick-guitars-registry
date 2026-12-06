// Server-only. The single place that decides whether a username may be taken: format, not already in use,
// and not reserved by a deleted member. Used by the availability check, username changes and registration.
import { isUsernameAvailable, isUsernameReserved, setUsernameChecked } from '@/lib/username-db'
import { usernameHash } from '@/lib/username-hash'

export const USERNAME_REGEX = /^[a-z0-9_-]{3,20}$/

// A throw means "can't tell right now" (database or hash key unavailable): callers fail closed.
export async function usernameIsFree(username: string, userId?: string): Promise<boolean> {
  if (!USERNAME_REGEX.test(username)) return false
  if (!(await isUsernameAvailable(username))) return false
  return !(await isUsernameReserved(usernameHash(username, userId ?? 'availability-check')))
}

export async function claimUsername(userId: string, username: string): Promise<boolean> {
  if (!(await usernameIsFree(username, userId))) return false
  return setUsernameChecked(userId, username)
}
