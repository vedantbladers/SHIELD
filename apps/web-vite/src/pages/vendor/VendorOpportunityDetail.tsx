import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useMarketplaceDetail, useSubmitProposal } from "@/lib/hooks/use-api";
import { ArrowLeft, DollarSign, Clock, Shield, Send, CheckCircle, AlertCircle } from "lucide-react";

export default function VendorOpportunityDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading } = useMarketplaceDetail(id || "") as { data: any; isLoading: boolean };
  const submitProposal = useSubmitProposal();

  const [coverNote, setCoverNote] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");
  const [timelineWeeks, setTimelineWeeks] = useState("4");
  const [methodology, setMethodology] = useState("");
  const [relevantExperience, setRelevantExperience] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 bg-white rounded-xl w-1/3" />
        <div className="h-48 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  const req = data?.requirement;
  const existingProposal = data?.existing_proposal;

  if (!req) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <p className="text-slate-600 mb-4">Requirement not found.</p>
        <Link to="/dashboard/vendor/opportunities" className="text-indigo-600 font-medium hover:underline">
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const price = Number(proposedPrice);
    const weeks = Number(timelineWeeks);
    if (coverNote.trim().length < 100) {
      setError("Cover note must be at least 100 characters.");
      return;
    }
    if (!price || price <= 0) {
      setError("Proposed price must be positive.");
      return;
    }
    if (!weeks || weeks < 1 || weeks > 52) {
      setError("Timeline must be between 1 and 52 weeks.");
      return;
    }
    if (methodology.trim().length < 50) {
      setError("Methodology must be at least 50 characters.");
      return;
    }
    if (relevantExperience.trim().length < 20) {
      setError("Relevant experience must be at least 20 characters.");
      return;
    }

    try {
      await submitProposal.mutateAsync({
        requirement_id: req._id,
        cover_note: coverNote.trim(),
        proposed_price: price,
        proposed_timeline_weeks: weeks,
        methodology: methodology.trim(),
        relevant_experience: relevantExperience.trim(),
      });
      navigate("/dashboard/vendor/proposals");
    } catch (err: any) {
      setError(typeof err === "string" ? err : err?.message || "Failed to submit proposal");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        to="/dashboard/vendor/opportunities"
        className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Opportunities
      </Link>

      {/* Requirement Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{req.title}</h1>
            <p className="text-xs text-slate-500 mt-1 font-mono">Posted by {req.alias}</p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 capitalize">
            {req.urgency} urgency
          </span>
        </div>

        <p className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed">{req.description}</p>

        <div className="flex flex-wrap gap-2">
          {(req.service_type || []).map((t: string) => (
            <span key={t} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-medium">
              {t}
            </span>
          ))}
          {(req.compliance_needs || []).map((c: string) => (
            <span key={c} className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium">
              {c}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-sm">
          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> Budget Range
            </p>
            <p className="font-semibold text-slate-900">
              ${req.budget_range?.min?.toLocaleString()} – ${req.budget_range?.max?.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-indigo-600" /> Timeline
            </p>
            <p className="font-semibold text-slate-900">{req.timeline_weeks} weeks</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-slate-500" /> Engagement
            </p>
            <p className="font-semibold text-slate-900 capitalize">{req.engagement_type}</p>
          </div>
        </div>
      </div>

      {/* Proposal Form or Existing Proposal */}
      {existingProposal ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            Proposal Already Submitted ({existingProposal.status})
          </div>
          <p className="text-sm text-emerald-700">
            Proposed ${existingProposal.proposed_price?.toLocaleString()} · {existingProposal.proposed_timeline_weeks} weeks
          </p>
          <Link
            to="/dashboard/vendor/proposals"
            className="inline-block mt-2 text-sm font-semibold text-emerald-800 underline"
          >
            View My Proposals →
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">Submit Proposal</h2>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Proposed Price (USD) *</label>
              <input
                type="number"
                value={proposedPrice}
                onChange={(e) => setProposedPrice(e.target.value)}
                placeholder="e.g. 5000"
                min={1}
                required
                className="w-full px-4 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Timeline (weeks) *</label>
              <input
                type="number"
                value={timelineWeeks}
                onChange={(e) => setTimelineWeeks(e.target.value)}
                min={1}
                max={52}
                required
                className="w-full px-4 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Cover Note * <span className="text-xs text-slate-400">({coverNote.length}/100 min)</span>
            </label>
            <textarea
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              rows={4}
              required
              placeholder="Explain your approach, deliverables, and why you are a strong fit..."
              className="w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Methodology * <span className="text-xs text-slate-400">({methodology.length}/50 min)</span>
            </label>
            <textarea
              value={methodology}
              onChange={(e) => setMethodology(e.target.value)}
              rows={3}
              required
              placeholder="Outline your testing/audit methodology (e.g., OWASP, PTES, NIST)..."
              className="w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Relevant Experience * <span className="text-xs text-slate-400">({relevantExperience.length}/20 min)</span>
            </label>
            <textarea
              value={relevantExperience}
              onChange={(e) => setRelevantExperience(e.target.value)}
              rows={2}
              required
              placeholder="Summarize relevant engagements or certifications..."
              className="w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitProposal.isPending}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {submitProposal.isPending ? "Submitting..." : "Submit Proposal"}
          </button>
        </form>
      )}
    </div>
  );
}
