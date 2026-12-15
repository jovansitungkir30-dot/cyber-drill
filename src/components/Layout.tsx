import {
  Bug, ClipboardCheck, FileText, History, LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, Trophy, UserCog, UserRound, Users, X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '@/context/AppContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const main = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/teams', label: 'Performa Tim', icon: Users },
  { to: '/scoring', label: 'Penilaian', icon: ClipboardCheck },
  { to: '/participants', label: 'Peserta', icon: UserRound },
  { to: '/vulnerabilities', label: 'Kerentanan', icon: Bug },
]
const admin = [
  { to: '/reports', label: 'Laporan', icon: FileText },
  { to: '/evaluators', label: 'Pengguna & Evaluator', icon: UserCog },
  { to: '/audit', label: 'Audit Log', icon: History },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
]

function NavItem({ to, label, icon: Icon, onClick }: (typeof main)[number] & { onClick: () => void }) {
  return (
    <NavLink to={to} end={to === '/'} onClick={onClick}
      className={({ isActive }) => cn(
        'group flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
        isActive && 'bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary',
      )}>
      <Icon className="h-4 w-4" />
      {label}
    </NavLink>
  )
}

export function Layout() {
  const { profile, isAdmin, mode, signOut, data } = useApp()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const close = () => setOpen(false)

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={close} />}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r bg-card transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}>
        <div className="flex h-14 items-center justify-between border-b px-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <div className="leading-tight">
              <div className="text-sm font-semibold">Cyber Drill</div>
              <div className="label-mono text-[10px]">Scoring System</div>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={close} aria-label="Tutup menu"><X className="h-4 w-4" /></Button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {main.map((i) => <NavItem key={i.to} {...i} onClick={close} />)}
          {isAdmin && (
            <>
              <div className="label-mono px-3 pb-1 pt-5">Administrasi</div>
              {admin.map((i) => <NavItem key={i.to} {...i} onClick={close} />)}
            </>
          )}
        </nav>
        <div className="space-y-3 border-t p-4">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{profile?.full_name}</div>
            <div className="mt-1 flex items-center gap-2">
              <Badge className="border-primary/30 bg-primary/10 text-primary">{isAdmin ? 'Administrator' : 'Evaluator'}</Badge>
            </div>
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={() => void signOut()}><LogOut className="h-4 w-4" /> Keluar</Button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Buka menu"><Menu className="h-5 w-5" /></Button>
          <div className="min-w-0 flex-1 truncate">
            <span className="label-mono">Kegiatan</span>
            <span className="ml-2 text-sm font-medium">{data?.settings.event_name}</span>
          </div>
          <Badge className={mode === 'supabase' ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'}
            title={mode === 'supabase' ? 'Terhubung ke Supabase' : 'Data disimpan di browser ini (localStorage)'}>
            {mode === 'supabase' ? 'Supabase' : 'Demo lokal'}
          </Badge>
        </header>
        <main key={loc.pathname} className="mx-auto w-full max-w-[1400px] p-4 lg:p-8"><Outlet /></main>
      </div>
    </div>
  )
}
