import { supabaseConfigured } from '../backend/supabase'
import { localCtf } from './local'
import { supabaseCtf } from './supabase'

export const ctfBackend = supabaseConfigured ? supabaseCtf : localCtf
export type { CtfBackend } from './backend-types'
