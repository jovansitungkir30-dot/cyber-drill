import { ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useApp } from '@/context/AppContext'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { SEED_ADMIN, SEED_EVALUATORS, SEED_PASSWORDS } from '@/lib/seed'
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
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r bg-card p-12 lg:flex">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)', backgroundSize: '44px 44px' }} />
        <div className="relative flex items-center gap-2.5"><ShieldCheck className="h-6 w-6 text-primary" /><span className="font-semibold">Cyber Drill Scoring System</span></div>
        <div className="relative max-w-md">
          <p className="label-mono mb-3">Pusat evaluasi</p>
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">Penilaian Cyber Drill yang terpusat, transparan, dan terdokumentasi.</h1>
          <p className="mt-4 text-sm text-muted-foreground">Penetration Testing · Monitoring · Audit/GRC. Skor, peringkat, dan riwayat perubahan diperbarui langsung setiap kali penilaian disimpan.</p>
        </div>
        <p className="num relative text-xs text-muted-foreground">v1.0</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <h2 className="text-xl font-semibold">{signup ? 'Daftar akun evaluator' : 'Masuk'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{signup ? 'Akun baru perlu diaktifkan administrator.' : 'Gunakan akun administrator atau evaluator.'}</p>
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
            <div className="rounded-lg border bg-card p-4">
              <p className="label-mono mb-2">Akun demo (klik untuk mengisi)</p>
              <div className="space-y-1.5">
                {[{ l: 'Administrator', e: SEED_ADMIN.email, p: SEED_PASSWORDS.admin },
                  ...SEED_EVALUATORS.map((x) => ({ l: x.full_name, e: x.email, p: SEED_PASSWORDS.evaluator }))].map((a) => (
                  <button key={a.e} type="button" onClick={() => { setEmail(a.e); setPassword(a.p) }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-muted">
                    <span className="font-medium">{a.l}</span><span className="num text-muted-foreground">{a.e}</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Mode demo menyimpan data di browser. Atur <code className="num">VITE_SUPABASE_URL</code> untuk memakai Supabase.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
