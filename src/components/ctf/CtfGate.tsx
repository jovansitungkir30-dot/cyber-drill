import { Outlet } from 'react-router-dom'
import { useCtf } from '@/context/CtfContext'
import { ErrorState, Spinner } from '@/components/ui/misc'

export function CtfGate() {
  const { ctf, loading, error, reload } = useCtf()
  if (!ctf && error) return <ErrorState message={error} onRetry={() => void reload()} />
  if (!ctf || loading) return <Spinner />
  return <Outlet />
}
