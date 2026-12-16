// Hash flag: SHA-256(salt + ':' + flag) heksadesimal. Skema yang sama dipakai di SQL (digest(salt || ':' || flag, 'sha256')).
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function hashFlag(salt: string, flag: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${flag}`)))
}
export const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(12)).buffer)

/** Perbandingan waktu-konstan agar tidak membocorkan panjang prefix yang cocok. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}
