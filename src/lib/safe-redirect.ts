// Only allow same-site relative paths (blocks "@evil.com", "//evil.com", "https://evil.com", backslash tricks).
export function safeNext(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback
  return raw
}
