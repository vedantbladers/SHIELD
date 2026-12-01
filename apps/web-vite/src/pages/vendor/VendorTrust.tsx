import { useTrustEvents, useVendorStats } from '@/lib/hooks/use-api';
import { Star, TrendingUp, Shield, CheckCircle, Award } from 'lucide-react';

const EVENT_ICONS: Record<string, any> = {
  deal_completed: CheckCircle,
  cert_verified: Shield,
  cert_approved: Shield,
  proposal_accepted: TrendingUp,
  dispute_closed: Shield,
  review_received: Star,
  moderator_adjustment: Award,
};

const EVENT_COLORS: Record<string, string> = {
  deal_completed: 'text-emerald-400',
  cert_verified: 'text-purple-400',
  cert_approved: 'text-purple-400',
  proposal_accepted: 'text-blue-400',
  dispute_closed: 'text-red-400',
  review_received: 'text-amber-400',
  moderator_adjustment: 'text-orange-400',
};

export default function VendorTrust() {
  const { data: events, isLoading: eventsLoading } = useTrustEvents() as { data: any; isLoading: boolean };
  const { data: stats, isLoading: statsLoading } = useVendorStats() as { data: any; isLoading: boolean };

  const score = stats?.trust_score || 0;
  const percentile = events?.percentile || 50;

  // Build the circular progress
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const progress = (score / 100) * circumference;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Star className="w-7 h-7 text-amber-500" /> Trust Score</h1>

      {/* Score Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center">
          <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
            <circle cx="70" cy="70" r={radius} fill="none" stroke="rgb(226,232,240)" strokeWidth="10" />
            <circle cx="70" cy="70" r={radius} fill="none" stroke="url(#trustGradientVite)" strokeWidth="10"
              strokeDasharray={circumference} strokeDashoffset={circumference - progress}
              strokeLinecap="round" className="transition-all duration-1000" />
            <defs>
              <linearGradient id="trustGradientVite" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
          </svg>
          <div className="text-center -mt-1">
            <p className="text-4xl font-bold text-slate-900">{statsLoading ? '—' : score}</p>
            <p className="text-sm text-slate-500">out of 100</p>
          </div>
        </div>

        <div className="lg:col-span-2 grid grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <Award className="w-5 h-5 text-amber-500 mb-2" />
            <p className="text-2xl font-bold text-slate-900">{percentile}th</p>
            <p className="text-sm text-slate-500">Percentile</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <CheckCircle className="w-5 h-5 text-emerald-600 mb-2" />
            <p className="text-2xl font-bold text-slate-900">{stats?.completed_deals ?? '—'}</p>
            <p className="text-sm text-slate-500">Deals Completed</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <Shield className="w-5 h-5 text-purple-600 mb-2" />
            <p className="text-2xl font-bold text-slate-900">{events?.events?.filter((e: any) => e.event_type === 'cert_verified' || e.event_type === 'cert_approved')?.length ?? 0}</p>
            <p className="text-sm text-slate-500">Certs Verified</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <TrendingUp className="w-5 h-5 text-indigo-600 mb-2" />
            <p className="text-2xl font-bold text-slate-900">{events?.events?.length ?? 0}</p>
            <p className="text-sm text-slate-500">Trust Events</p>
          </div>
        </div>
      </div>

      {/* How Trust Score Works */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">How Your Score is Calculated</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <p className="text-emerald-700 font-medium">Deal Completion</p>
            <p className="text-slate-600">+15 pts per deal closed successfully</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <p className="text-purple-700 font-medium">Certifications</p>
            <p className="text-slate-600">+10 pts per approved certification</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <p className="text-amber-700 font-medium">Buyer Rating</p>
            <p className="text-slate-600">+0.5 to +2.5 pts per review</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
            <p className="text-red-700 font-medium">Cancellations / Disputes</p>
            <p className="text-slate-600">-8 to -20 pts on penalties</p>
          </div>
        </div>
      </div>

      {/* Trust Event History */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Trust Event History</h2>
        {eventsLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="animate-pulse h-10 bg-slate-100 rounded" />)}</div>
        ) : events && events.events && events.events.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {events.events.map((event: any, i: number) => {
              const Icon = EVENT_ICONS[event.event_type] || Star;
              const color = EVENT_COLORS[event.event_type] || 'text-slate-500';
              const isPositive = event.score_delta > 0;
              return (
                <div key={event.id || i} className="flex items-center gap-3 py-3">
                  <Icon className={`w-4 h-4 ${color} flex-shrink-0`} />
                  <div className="flex-1">
                    <p className="text-sm text-slate-900 capitalize font-medium">{event.event_type?.replace(/_/g, ' ')}</p>
                    {event.deal_id && <p className="text-xs text-slate-500">Deal #{event.deal_id.slice(0, 8)}</p>}
                  </div>
                  <span className={`text-sm font-semibold ${isPositive ? 'text-emerald-600' : event.score_delta === 0 ? 'text-slate-500' : 'text-red-600'}`}>
                    {isPositive ? '+' : ''}{event.score_delta} pts
                  </span>
                  <span className="text-xs text-slate-400 w-24 text-right">{new Date(event.created_at).toLocaleDateString()}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-slate-500 text-sm">No trust events recorded yet.</p>
            <p className="text-slate-400 text-xs mt-1">Trust events are created when you complete deals, get certifications approved, or receive reviews.</p>
          </div>
        )}
      </div>
    </div>
  );
}
