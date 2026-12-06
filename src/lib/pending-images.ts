// Member photos wait in a PRIVATE bucket until an admin approves the guitar.
// While waiting, a guitar's photo fields hold a reference like "pending:<user-id>/<name>.jpg" instead of a web address.
// Nothing outside the admin tools can resolve a reference, and the photo components draw a placeholder for one.
export const PENDING_PREFIX = 'pending:'
export const isPendingRef = (v: string | null | undefined): v is string => !!v && v.startsWith(PENDING_PREFIX)
export const pendingPath = (ref: string) => ref.slice(PENDING_PREFIX.length)
// The thumbnail stored next to a pending photo: "<name>.jpg" -> "<name>_t.jpg"
export const pendingThumbPath = (path: string) => path.replace(/\.jpg$/, '_t.jpg')
// Public-bucket names
export const PUBLIC_BUCKET = 'site-images'
export const MAX_PENDING_FILES = 32   // 16 photos (a photo and its thumbnail are two files)
