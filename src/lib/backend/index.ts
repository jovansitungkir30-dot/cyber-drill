import { localBackend } from './local'
import { supabaseBackend, supabaseConfigured } from './supabase'

/** Memakai Supabase jika env tersedia; jika tidak, mode demo lokal (localStorage). */
export const backend = supabaseConfigured ? supabaseBackend : localBackend
export { AppError } from './types'
export type { Backend } from './types'
