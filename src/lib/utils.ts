import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

const dt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
export const fmtDateTime = (iso: string | null | undefined) => (iso ? dt.format(new Date(iso)) : '—')

/** "3 menit lalu" — untuk feed aktivitas. */
export function fmtRelative(iso: string, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000))
  if (s < 45) return 'baru saja'
  if (s < 3600) return `${Math.round(s / 60)} menit lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return `${Math.floor(s / 86400)} hari lalu`
}

export const newId = () => crypto.randomUUID()

export function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Terjadi kesalahan tak terduga.'
}

export const isHttpUrl = (s: string) => {
  try { return ['http:', 'https:'].includes(new URL(s).protocol) } catch { return false }
}
