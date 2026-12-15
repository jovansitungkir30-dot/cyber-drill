import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/form'
import { EmptyState, PageHeader, Table, Td, Th } from '@/components/ui/misc'
import { useApp } from '@/context/AppContext'
import { describeAudit, entityLabel } from '@/lib/audit'
import { fmtDateTime } from '@/lib/utils'

const PAGE = 100

export default function Audit() {
  const { data } = useApp()
  const d = data!
  const [entity, setEntity] = useState('all')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return d.audit.map((a) => ({ a, v: describeAudit(a, d) }))
      .filter(({ a, v }) => (entity === 'all' || a.entity === entity) && (!s || `${a.actor_name} ${v.subject} ${v.detail}`.toLowerCase().includes(s)))
  }, [d, entity, q])
  const entities = [...new Set(d.audit.map((a) => a.entity))]

  return (
    <>
      <PageHeader title="Audit Log" mascot="alarm" description="Seluruh perubahan data dan skor tercatat otomatis: siapa, kapan, apa yang berubah." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full sm:w-52"><Select value={entity} onChange={(e) => { setEntity(e.target.value); setLimit(PAGE) }} aria-label="Filter jenis data">
          <option value="all">Semua jenis</option>{entities.map((e) => <option key={e} value={e}>{entityLabel(e)}</option>)}
        </Select></div>
        <Input className="w-full sm:w-72" placeholder="Cari pelaku, objek, atau perubahan…" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} aria-label="Cari audit log" />
      </div>
      <Card>
        {rows.length === 0 ? <EmptyState title="Tidak ada catatan" description="Aktivitas akan muncul di sini setelah ada perubahan data." /> : (
          <>
            <Table>
              <thead><tr><Th>Waktu</Th><Th>Pelaku</Th><Th>Jenis</Th><Th>Aksi</Th><Th>Objek</Th><Th>Perubahan</Th></tr></thead>
              <tbody>
                {rows.slice(0, limit).map(({ a, v }) => (
                  <tr key={a.id} className="hover:bg-muted/40">
                    <Td className="num whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(a.at)}</Td>
                    <Td>{a.actor_name || 'system'}</Td>
                    <Td><Badge className="border-input bg-muted text-muted-foreground">{v.entity}</Badge></Td>
                    <Td className="text-muted-foreground">{v.action}</Td>
                    <Td className="max-w-[260px] font-medium">{v.subject}</Td>
                    <Td className="num max-w-[360px] text-xs text-muted-foreground">{v.detail || '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {rows.length > limit && <div className="border-t p-3 text-center"><Button variant="ghost" size="sm" onClick={() => setLimit(limit + PAGE)}>Tampilkan lebih banyak ({rows.length - limit})</Button></div>}
          </>
        )}
      </Card>
    </>
  )
}
