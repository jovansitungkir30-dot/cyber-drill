import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

const dt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
export const fmtDateTime = (iso: string | null | undefined) => (iso ? dt.format(new Date(iso)) : '—')

export const newId = () => crypto.randomUUID()

export function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Terjadi kesalahan tak terduga.'
}

export const isHttpUrl = (s: string) => {
  try { return ['http:', 'https:'].includes(new URL(s).protocol) } catch { return false }
}
