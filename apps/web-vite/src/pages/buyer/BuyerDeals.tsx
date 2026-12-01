import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { Handshake, Clock, CheckCircle, XCircle } from 'lucide-react'

const STATUS_COLORS: Record<string, string> = {
  NEGOTIATING: 'bg-amber-100 text-amber-700',
  CONTRACTED: 'bg-blue-100 text-blue-700',
  IN_PROGRESS: 'bg-purple-100 text-purple-700',
  REVIEW: 'bg-cyan-100 text-cyan-700',
  CLOSED: 'bg-emerald-100 text-emerald-700',
  RESOLVED: 'bg-emerald-100 text-emerald-700',
  CANCELLED: 'bg-slate-100 text-slate-600',
  DISPUTED: 'bg-red-100 text-red-700',
}

export default function BuyerDeals() {
  const { data: deals, isLoading: dealsLoading } = useQuery({
    queryKey: ['buyer-deals-list'],
    queryFn: async () => {
      const res = await api.get('/api/cmp/deals/list?role=buyer') as any
      return res.data || []
    },
  })

  const active = (deals || []).filter((d: any) => ['CONTRACTED', 'IN_PROGRESS', 'REVIEW', 'NEGOTIATING'].includes(d.status))
  const completed = (deals || []).filter((d: any) => ['CLOSED', 'RESOLVED'].includes(d.status))
  const cancelled = (deals || []).filter((d: any) => ['CANCELLED', 'DISPUTED'].includes(d.status))

  const DealCard = ({ deal }: { deal: any }) => (
    <Link to={`/dashboard/buyer/deals/${deal.id}`}
      className="block bg-white border border-slate-200 rounded-xl p-4 hover:border-indigo-300 hover:shadow-sm transition-all">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="font-mono text-indigo-600 font-semibold text-sm">{deal.vendor_alias}</span>
          {deal.requirement_title && (
            <p className="text-xs text-slate-600 mt-0.5">{deal.requirement_title}</p>
          )}
        </div>
        <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[deal.status] || 'bg-slate-100 text-slate-600'}`}>{deal.status}</span>
      </div>
      <div className="flex items-center gap-4 text-xs text-slate-500">
        <span>${deal.agreed_price?.toLocaleString() || '—'}</span>
        <span>{new Date(deal.created_at).toLocaleDateString()}</span>
      </div>
    </Link>
  )

  if (dealsLoading) return <div className="animate-pulse space-y-4">{[...Array(3)].map((_, i) => <div key={i} className="h-24 bg-white rounded-xl" />)}</div>

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Handshake className="w-7 h-7 text-indigo-600" /> My Deals</h1>

      <div className="space-y-6">
        {active.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2"><Clock className="w-4 h-4" /> Active ({active.length})</h2>
            <div className="grid gap-3">{active.map((d: any) => <DealCard key={d.id} deal={d} />)}</div>
          </div>
        )}
        {completed.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2"><CheckCircle className="w-4 h-4" /> Completed ({completed.length})</h2>
            <div className="grid gap-3">{completed.map((d: any) => <DealCard key={d.id} deal={d} />)}</div>
          </div>
        )}
        {cancelled.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2"><XCircle className="w-4 h-4" /> Cancelled / Disputed ({cancelled.length})</h2>
            <div className="grid gap-3">{cancelled.map((d: any) => <DealCard key={d.id} deal={d} />)}</div>
          </div>
        )}
        {(!deals || deals.length === 0) && (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 border-dashed">
            <Handshake className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-slate-800 mb-2">No deals yet</h3>
            <p className="text-slate-500">Accept a proposal to create your first deal.</p>
          </div>
        )}
      </div>
    </div>
  )
}
