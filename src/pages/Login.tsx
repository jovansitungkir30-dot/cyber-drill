import { useState, type FormEvent } from 'react'
import { useApp } from '@/context/AppContext'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { SEED_ADMIN, SEED_PASSWORDS, SEED_TEAM_ACCOUNTS } from '@/lib/seed'
import { errMessage } from '@/lib/utils'

export default function Login() {
  const { signIn, signUp, mode } = useApp()
  const [signup, setSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(''); setInfo(''); setBusy(true)
    try {
      if (signup) {
        if (!name.trim()) throw new Error('Nama lengkap wajib diisi.')
        if (password.length < 6) throw new Error('Password minimal 6 karakter.')
        const r = await signUp(email, password, name.trim())
        setInfo(r.pending ? 'Pendaftaran berhasil. Periksa email untuk konfirmasi (jika diaktifkan), lalu tunggu aktivasi dari administrator.' : 'Pendaftaran berhasil. Silakan masuk.')
        setSignup(false)
      } else {
        await signIn(email, password)
      }
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: 'url(/brand/bg-gedung.jpg)' }} />
        <div className="absolute inset-0 bg-gradient-to-r from-background/35 via-background/60 to-background/92" />
      </div>
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/5 p-12 lg:flex">
        <div className="relative flex items-center gap-2.5"><img src="/brand/pusdatik-sm.png" alt="" className="h-7 w-7" /><span className="text-sm font-semibold">Cyber Drill Arena</span></div>

        <div className="relative mx-auto flex max-w-md flex-col items-center text-center">
          <div className="relative mb-9 h-[300px] w-[300px]">
            <div className="absolute -inset-10 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.06),transparent_65%)]" aria-hidden />
            <img src="/brand/pusdatik.png" alt="Logo Pusdatik BSSN" className="relative h-full w-full select-none drop-shadow-[0_12px_40px_rgba(0,0,0,0.55)]" draggable={false} />
          </div>
          <h1 className="text-[34px] font-semibold leading-[1.1] tracking-tight">Cyber Drill Arena</h1>
        </div>

        <span />
      </div>

      <div className="relative flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6 rounded-xl border border-white/5 bg-background/40 p-6 backdrop-blur-md">
          <img src="/brand/pusdatik-sm.png" alt="Pusdatik BSSN" className="mx-auto h-16 w-16 lg:hidden" />
          <div>
            <h2 className="text-xl font-semibold">{signup ? 'Daftar akun' : 'Masuk'}</h2>
          </div>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {signup && <Field label="Nama lengkap"><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
            <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
            <Field label="Password"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} required /></Field>
            {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
            {info && <p className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">{info}</p>}
            <Button type="submit" className="w-full" loading={busy} disabled={!email || !password}>{signup ? 'Daftar' : 'Masuk'}</Button>
          </form>
          {mode === 'supabase' && (
            <button className="text-sm text-primary hover:underline" onClick={() => { setSignup(!signup); setError(''); setInfo('') }}>
              {signup ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}
            </button>
          )}
          {mode === 'local' && (
            <div className="rounded-lg border bg-card/70 p-4 backdrop-blur-md">
              <p className="label-mono mb-2">Akun demo</p>
              <div className="space-y-1.5">
                {[{ l: 'Administrator', e: SEED_ADMIN.email, p: SEED_PASSWORDS.admin },
                  ...SEED_TEAM_ACCOUNTS.map((x) => ({ l: x.full_name, e: x.email, p: SEED_PASSWORDS[x.role] }))].map((a) => (
                  <button key={a.e} type="button" onClick={() => { setEmail(a.e); setPassword(a.p) }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-muted">
                    <span className="font-medium">{a.l}</span><span className="num text-muted-foreground">{a.e}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
