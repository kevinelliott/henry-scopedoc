"use client";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

// ─── Types ───
type User = { id: string; email: string };
type Project = {
  id: string; user_id: string; client_name: string; client_email: string;
  project_name: string; description: string; industry: string;
  created_at: string; status: string;
};
type Phase = {
  id: string; project_id: string; name: string; description: string;
  deliverables: string; duration_days: number; cost: number; order_num: number;
};
type Term = {
  id: string; project_id: string; category: string; text: string;
  risk_level: string; order_num: number;
};

// ─── Intelligence Engine ───
function analyzeSOW(project: Project, phases: Phase[], terms: Term[]) {
  const totalCost = phases.reduce((s, p) => s + p.cost, 0);
  const totalDays = phases.reduce((s, p) => s + p.duration_days, 0);
  const avgPhaseValue = phases.length ? totalCost / phases.length : 0;
  const dailyRate = totalDays ? totalCost / totalDays : 0;

  // Scope density: deliverables per phase
  const deliverableCounts = phases.map(p => (p.deliverables || '').split('\n').filter(Boolean).length);
  const avgDeliverables = deliverableCounts.length ? deliverableCounts.reduce((a, b) => a + b, 0) / deliverableCounts.length : 0;

  // Risk score from terms
  const riskWeights: Record<string, number> = { low: 1, medium: 3, high: 5, critical: 10 };
  const termRiskTotal = terms.reduce((s, t) => s + (riskWeights[t.risk_level] || 1), 0);
  const maxRisk = terms.length * 10;
  const riskCoverage = maxRisk > 0 ? Math.min(100, (termRiskTotal / maxRisk) * 100) : 0;

  // Coverage categories
  const categories = ['payment', 'scope_change', 'timeline', 'ip_ownership', 'liability', 'termination', 'confidentiality'];
  const covered = categories.filter(c => terms.some(t => t.category === c));
  const missing = categories.filter(c => !terms.some(t => t.category === c));

  // Overall SOW strength score
  let score = 0;
  score += Math.min(25, phases.length * 5); // up to 25 for phases
  score += Math.min(25, (covered.length / categories.length) * 25); // up to 25 for terms coverage
  score += Math.min(15, avgDeliverables * 3); // up to 15 for deliverable detail
  score += totalCost > 0 ? 15 : 0; // 15 for having pricing
  score += project.description.length > 100 ? 10 : project.description.length > 50 ? 5 : 0; // up to 10 for description
  score += project.client_email ? 10 : 0; // 10 for client info

  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';

  // Recommendations
  const recs: string[] = [];
  if (phases.length < 3) recs.push("Add more phases — 3-5 phases show professionalism and justify higher rates");
  if (missing.length > 0) recs.push(`Add terms for: ${missing.map(m => m.replace('_', ' ')).join(', ')}`);
  if (avgDeliverables < 2) recs.push("Add more deliverables per phase — specificity prevents scope creep");
  if (!project.client_email) recs.push("Add client email for the proposal header");
  if (dailyRate < 500 && totalCost > 0) recs.push(`Your implied daily rate is $${dailyRate.toFixed(0)} — consider if this reflects your expertise`);
  if (totalDays > 90) recs.push("Projects over 90 days benefit from milestone payment schedules");
  if (!terms.some(t => t.category === 'scope_change')) recs.push("⚠️ No scope change terms — you're exposed to unlimited scope creep");

  return { totalCost, totalDays, dailyRate, avgDeliverables, riskCoverage, covered, missing, score, grade, recs, avgPhaseValue, deliverableCounts };
}

// ─── SOW Document Generator ───
function generateSOW(project: Project, phases: Phase[], terms: Term[]): string {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const totalCost = phases.reduce((s, p) => s + p.cost, 0);
  const totalDays = phases.reduce((s, p) => s + p.duration_days, 0);
  
  let doc = `
════════════════════════════════════════════════════════
                   STATEMENT OF WORK
════════════════════════════════════════════════════════

Project:    ${project.project_name}
Client:     ${project.client_name}${project.client_email ? `\nEmail:      ${project.client_email}` : ''}
Date:       ${today}
Industry:   ${project.industry || 'N/A'}

────────────────────────────────────────────────────────
1. PROJECT OVERVIEW
────────────────────────────────────────────────────────

${project.description || 'No description provided.'}

────────────────────────────────────────────────────────
2. SCOPE OF WORK — PHASES & DELIVERABLES
────────────────────────────────────────────────────────
`;

  phases.sort((a, b) => a.order_num - b.order_num).forEach((phase, i) => {
    doc += `
Phase ${i + 1}: ${phase.name}
${'─'.repeat(50)}
${phase.description || ''}

Deliverables:
${(phase.deliverables || '').split('\n').filter(Boolean).map(d => `  ✓ ${d.trim()}`).join('\n')}

Duration:  ${phase.duration_days} days
Cost:      $${phase.cost.toLocaleString()}
`;
  });

  doc += `
────────────────────────────────────────────────────────
3. INVESTMENT SUMMARY
────────────────────────────────────────────────────────

Total Project Cost:     $${totalCost.toLocaleString()}
Estimated Timeline:     ${totalDays} days
${phases.length > 0 ? `\nPhase Breakdown:\n${phases.map((p, i) => `  Phase ${i + 1} (${p.name}): $${p.cost.toLocaleString()} — ${p.duration_days} days`).join('\n')}` : ''}

────────────────────────────────────────────────────────
4. TERMS & CONDITIONS
────────────────────────────────────────────────────────
`;

  const grouped: Record<string, Term[]> = {};
  terms.forEach(t => {
    const cat = t.category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(t);
  });

  Object.entries(grouped).forEach(([cat, catTerms]) => {
    doc += `\n${cat}:\n`;
    catTerms.forEach(t => {
      doc += `  • ${t.text}\n`;
    });
  });

  doc += `
────────────────────────────────────────────────────────
5. SIGNATURES
────────────────────────────────────────────────────────

Service Provider:                    Client:

_________________________           _________________________
Name:                               Name:
Date:                               Date:

════════════════════════════════════════════════════════
           Generated by ScopeDoc • scopedoc.app
════════════════════════════════════════════════════════
`;

  return doc;
}

// ─── Default Terms Templates ───
const DEFAULT_TERMS: Omit<Term, 'id' | 'project_id'>[] = [
  { category: 'payment', text: 'Payment is due within 30 days of invoice. A deposit of 50% is required before work begins.', risk_level: 'medium', order_num: 1 },
  { category: 'payment', text: 'Late payments incur a 1.5% monthly interest charge after 30 days past due.', risk_level: 'high', order_num: 2 },
  { category: 'scope_change', text: 'Any work beyond the scope defined in this document requires a written change order with separate pricing.', risk_level: 'critical', order_num: 3 },
  { category: 'scope_change', text: 'Change requests may impact the project timeline. Revised timelines will be communicated within 48 hours.', risk_level: 'medium', order_num: 4 },
  { category: 'timeline', text: 'Timeline estimates are contingent on timely client feedback. Delays in client responses may extend the project.', risk_level: 'medium', order_num: 5 },
  { category: 'ip_ownership', text: 'All intellectual property created under this agreement transfers to the Client upon final payment.', risk_level: 'high', order_num: 6 },
  { category: 'liability', text: 'Total liability shall not exceed the total project cost. Neither party is liable for indirect or consequential damages.', risk_level: 'critical', order_num: 7 },
  { category: 'termination', text: 'Either party may terminate with 14 days written notice. Client pays for all work completed to date.', risk_level: 'high', order_num: 8 },
  { category: 'confidentiality', text: 'Both parties agree to keep confidential all proprietary information shared during the engagement.', risk_level: 'medium', order_num: 9 },
];

// ─── Components ───

function AuthGate({ onAuth }: { onAuth: (u: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const fn = isSignUp ? supabase.auth.signUp : supabase.auth.signInWithPassword;
    const { data, error: err } = await fn.call(supabase.auth, { email, password });
    if (err) { setError(err.message); setLoading(false); return; }
    if (data.user) onAuth({ id: data.user.id, email: data.user.email || email });
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 bg-[var(--card)] p-8 rounded-xl border border-[var(--border)]">
        <h2 className="text-2xl font-bold text-center">📋 ScopeDoc</h2>
        <p className="text-center text-[var(--text-muted)] text-sm">{isSignUp ? 'Create account' : 'Sign in'}</p>
        {error && <p className="text-[var(--danger)] text-sm">{error}</p>}
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" required className="w-full p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required minLength={6} className="w-full p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
        <button type="submit" disabled={loading} className="w-full p-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] font-medium transition-colors disabled:opacity-50">
          {loading ? '...' : isSignUp ? 'Sign Up' : 'Sign In'}
        </button>
        <p className="text-center text-sm text-[var(--text-muted)] cursor-pointer" onClick={() => setIsSignUp(!isSignUp)}>
          {isSignUp ? 'Have an account? Sign in' : "No account? Sign up"}
        </p>
      </form>
    </div>
  );
}

function IntelligencePanel({ project, phases, terms }: { project: Project; phases: Phase[]; terms: Term[] }) {
  const analysis = analyzeSOW(project, phases, terms);
  const gradeColors: Record<string, string> = { A: 'text-green-400', B: 'text-blue-400', C: 'text-yellow-400', D: 'text-orange-400', F: 'text-red-400' };

  return (
    <div className="space-y-4">
      <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">SOW Strength Score</h3>
          <div className="text-right">
            <span className={`text-4xl font-bold ${gradeColors[analysis.grade] || 'text-gray-400'}`}>{analysis.grade}</span>
            <p className="text-sm text-[var(--text-muted)]">{analysis.score}/100</p>
          </div>
        </div>
        <div className="w-full bg-[var(--bg)] rounded-full h-3 mb-4">
          <div className="h-3 rounded-full bg-[var(--accent)] transition-all" style={{ width: `${analysis.score}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><span className="text-[var(--text-muted)]">Total Value:</span> <span className="font-medium">${analysis.totalCost.toLocaleString()}</span></div>
          <div><span className="text-[var(--text-muted)]">Timeline:</span> <span className="font-medium">{analysis.totalDays} days</span></div>
          <div><span className="text-[var(--text-muted)]">Daily Rate:</span> <span className="font-medium">${analysis.dailyRate.toFixed(0)}/day</span></div>
          <div><span className="text-[var(--text-muted)]">Avg Deliverables/Phase:</span> <span className="font-medium">{analysis.avgDeliverables.toFixed(1)}</span></div>
        </div>
      </div>

      <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6">
        <h3 className="text-lg font-semibold mb-3">Terms Coverage</h3>
        <div className="space-y-2">
          {['payment', 'scope_change', 'timeline', 'ip_ownership', 'liability', 'termination', 'confidentiality'].map(cat => {
            const has = analysis.covered.includes(cat);
            return (
              <div key={cat} className="flex items-center gap-2 text-sm">
                <span className={has ? 'text-green-400' : 'text-red-400'}>{has ? '✓' : '✗'}</span>
                <span className={has ? '' : 'text-[var(--text-muted)]'}>{cat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
              </div>
            );
          })}
        </div>
      </div>

      {analysis.recs.length > 0 && (
        <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6">
          <h3 className="text-lg font-semibold mb-3">💡 Recommendations</h3>
          <ul className="space-y-2 text-sm">
            {analysis.recs.map((r, i) => <li key={i} className="text-[var(--text-muted)]">• {r}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

function Dashboard({ user }: { user: User }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [tab, setTab] = useState<'phases' | 'terms' | 'intelligence' | 'preview'>('phases');
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProject, setNewProject] = useState({ client_name: '', client_email: '', project_name: '', description: '', industry: '' });
  const [showNewPhase, setShowNewPhase] = useState(false);
  const [newPhase, setNewPhase] = useState({ name: '', description: '', deliverables: '', duration_days: 7, cost: 0 });

  const loadProjects = useCallback(async () => {
    const { data } = await supabase.from('projects').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (data) setProjects(data);
  }, [user.id]);

  const loadProjectData = useCallback(async (project: Project) => {
    const [{ data: p }, { data: t }] = await Promise.all([
      supabase.from('phases').select('*').eq('project_id', project.id).order('order_num'),
      supabase.from('terms').select('*').eq('project_id', project.id).order('order_num'),
    ]);
    if (p) setPhases(p);
    if (t) setTerms(t);
  }, []);

  useEffect(() => { loadProjects(); }, [loadProjects]);
  useEffect(() => { if (selectedProject) loadProjectData(selectedProject); }, [selectedProject, loadProjectData]);

  const createProject = async () => {
    const { data } = await supabase.from('projects').insert({ ...newProject, user_id: user.id, status: 'draft' }).select().single();
    if (data) {
      // Add default terms
      const termsToInsert = DEFAULT_TERMS.map(t => ({ ...t, project_id: data.id }));
      await supabase.from('terms').insert(termsToInsert);
      setShowNewProject(false);
      setNewProject({ client_name: '', client_email: '', project_name: '', description: '', industry: '' });
      loadProjects();
      setSelectedProject(data);
    }
  };

  const addPhase = async () => {
    if (!selectedProject) return;
    const { data } = await supabase.from('phases').insert({
      ...newPhase, project_id: selectedProject.id, order_num: phases.length + 1,
    }).select().single();
    if (data) {
      setPhases([...phases, data]);
      setShowNewPhase(false);
      setNewPhase({ name: '', description: '', deliverables: '', duration_days: 7, cost: 0 });
    }
  };

  const deletePhase = async (id: string) => {
    await supabase.from('phases').delete().eq('id', id);
    setPhases(phases.filter(p => p.id !== id));
  };

  const deleteTerm = async (id: string) => {
    await supabase.from('terms').delete().eq('id', id);
    setTerms(terms.filter(t => t.id !== id));
  };

  const downloadSOW = () => {
    if (!selectedProject) return;
    const doc = generateSOW(selectedProject, phases, terms);
    const blob = new Blob([doc], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOW-${selectedProject.project_name.replace(/\s+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Project list view
  if (!selectedProject) {
    return (
      <div className="min-h-screen p-4 md:p-8 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">📋 ScopeDoc</h1>
            <p className="text-[var(--text-muted)]">Professional SOWs & Proposals</p>
          </div>
          <button onClick={() => setShowNewProject(true)} className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] font-medium transition-colors">+ New Project</button>
        </div>

        {showNewProject && (
          <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6 mb-6 space-y-3">
            <h3 className="font-semibold text-lg">New Project</h3>
            <div className="grid grid-cols-2 gap-3">
              <input value={newProject.project_name} onChange={e => setNewProject({ ...newProject, project_name: e.target.value })} placeholder="Project Name" className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <input value={newProject.client_name} onChange={e => setNewProject({ ...newProject, client_name: e.target.value })} placeholder="Client Name" className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <input value={newProject.client_email} onChange={e => setNewProject({ ...newProject, client_email: e.target.value })} placeholder="Client Email" className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <input value={newProject.industry} onChange={e => setNewProject({ ...newProject, industry: e.target.value })} placeholder="Industry" className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
            </div>
            <textarea value={newProject.description} onChange={e => setNewProject({ ...newProject, description: e.target.value })} placeholder="Project Description — what are you building and why?" rows={3} className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
            <div className="flex gap-2">
              <button onClick={createProject} className="px-4 py-2 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] font-medium">Create</button>
              <button onClick={() => setShowNewProject(false)} className="px-4 py-2 rounded bg-[var(--border)] hover:opacity-80">Cancel</button>
            </div>
          </div>
        )}

        {projects.length === 0 ? (
          <div className="text-center py-20 text-[var(--text-muted)]">
            <p className="text-4xl mb-4">📄</p>
            <p>No projects yet. Create your first SOW above.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects.map(p => (
              <div key={p.id} onClick={() => setSelectedProject(p)} className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-5 cursor-pointer hover:border-[var(--accent)] transition-colors">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-lg">{p.project_name}</h3>
                    <p className="text-sm text-[var(--text-muted)]">{p.client_name} • {p.industry || 'No industry'}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${p.status === 'sent' ? 'bg-blue-500/20 text-blue-400' : p.status === 'signed' ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>
                    {p.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Project detail view
  return (
    <div className="min-h-screen p-4 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => setSelectedProject(null)} className="text-[var(--text-muted)] hover:text-[var(--text)]">← Back</button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{selectedProject.project_name}</h1>
          <p className="text-sm text-[var(--text-muted)]">{selectedProject.client_name} • {selectedProject.industry}</p>
        </div>
        <button onClick={downloadSOW} className="px-4 py-2 rounded-lg bg-[var(--success)] hover:opacity-90 font-medium transition-colors text-black">📥 Download SOW</button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-[var(--card)] rounded-lg p-1 border border-[var(--border)]">
        {(['phases', 'terms', 'intelligence', 'preview'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text)]'}`}>
            {t === 'phases' ? '🔨 Phases' : t === 'terms' ? '📜 Terms' : t === 'intelligence' ? '🧠 Intelligence' : '👁 Preview'}
          </button>
        ))}
      </div>

      {/* Phases Tab */}
      {tab === 'phases' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Project Phases ({phases.length})</h3>
            <button onClick={() => setShowNewPhase(true)} className="px-3 py-1 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-medium">+ Add Phase</button>
          </div>

          {showNewPhase && (
            <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-5 space-y-3">
              <input value={newPhase.name} onChange={e => setNewPhase({ ...newPhase, name: e.target.value })} placeholder="Phase Name (e.g., Discovery & Research)" className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <textarea value={newPhase.description} onChange={e => setNewPhase({ ...newPhase, description: e.target.value })} placeholder="Phase Description" rows={2} className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <textarea value={newPhase.deliverables} onChange={e => setNewPhase({ ...newPhase, deliverables: e.target.value })} placeholder="Deliverables (one per line)" rows={3} className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-[var(--text-muted)]">Duration (days)</label>
                  <input type="number" value={newPhase.duration_days} onChange={e => setNewPhase({ ...newPhase, duration_days: parseInt(e.target.value) || 0 })} className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
                </div>
                <div>
                  <label className="text-xs text-[var(--text-muted)]">Cost ($)</label>
                  <input type="number" value={newPhase.cost} onChange={e => setNewPhase({ ...newPhase, cost: parseInt(e.target.value) || 0 })} className="w-full p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]" />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={addPhase} className="px-4 py-2 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] font-medium text-sm">Add Phase</button>
                <button onClick={() => setShowNewPhase(false)} className="px-4 py-2 rounded bg-[var(--border)] hover:opacity-80 text-sm">Cancel</button>
              </div>
            </div>
          )}

          {phases.map((phase, i) => (
            <div key={phase.id} className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-5">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <span className="text-xs text-[var(--text-muted)]">Phase {i + 1}</span>
                  <h4 className="font-semibold">{phase.name}</h4>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-[var(--accent)]">${phase.cost.toLocaleString()}</span>
                  <span className="text-sm text-[var(--text-muted)]">{phase.duration_days}d</span>
                  <button onClick={() => deletePhase(phase.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                </div>
              </div>
              {phase.description && <p className="text-sm text-[var(--text-muted)] mb-2">{phase.description}</p>}
              {phase.deliverables && (
                <div className="text-sm">
                  {phase.deliverables.split('\n').filter(Boolean).map((d, j) => (
                    <p key={j} className="text-[var(--text-muted)]">✓ {d.trim()}</p>
                  ))}
                </div>
              )}
            </div>
          ))}

          {phases.length > 0 && (
            <div className="bg-[var(--card)] rounded-xl border border-[var(--accent)]/30 p-5 flex items-center justify-between">
              <span className="font-semibold">Total Project Value</span>
              <span className="text-2xl font-bold text-[var(--accent)]">${phases.reduce((s, p) => s + p.cost, 0).toLocaleString()}</span>
            </div>
          )}
        </div>
      )}

      {/* Terms Tab */}
      {tab === 'terms' && (
        <div className="space-y-3">
          <h3 className="font-semibold">Contract Terms ({terms.length})</h3>
          {terms.map(term => (
            <div key={term.id} className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-4 flex items-start gap-3">
              <span className={`px-2 py-0.5 rounded text-xs font-medium mt-0.5 ${
                term.risk_level === 'critical' ? 'bg-red-500/20 text-red-400' :
                term.risk_level === 'high' ? 'bg-orange-500/20 text-orange-400' :
                term.risk_level === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-green-500/20 text-green-400'
              }`}>{term.risk_level}</span>
              <div className="flex-1">
                <span className="text-xs text-[var(--text-muted)]">{term.category.replace(/_/g, ' ')}</span>
                <p className="text-sm">{term.text}</p>
              </div>
              <button onClick={() => deleteTerm(term.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
            </div>
          ))}
        </div>
      )}

      {/* Intelligence Tab */}
      {tab === 'intelligence' && <IntelligencePanel project={selectedProject} phases={phases} terms={terms} />}

      {/* Preview Tab */}
      {tab === 'preview' && (
        <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-8">
          <pre className="whitespace-pre-wrap font-mono text-sm text-[var(--text-muted)] leading-relaxed">{generateSOW(selectedProject, phases, terms)}</pre>
        </div>
      )}
    </div>
  );
}

// ─── Landing Page ───
function LandingPage({ onGetStarted }: { onGetStarted: () => void }) {
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <div className="max-w-4xl mx-auto px-4 pt-20 pb-16 text-center">
        <div className="text-6xl mb-6">📋</div>
        <h1 className="text-5xl font-bold mb-6 leading-tight">Stop Sending Ugly<br/>Proposals & SOWs</h1>
        <p className="text-xl text-[var(--text-muted)] mb-8 max-w-2xl mx-auto">
          Create professional Statements of Work with built-in scope intelligence, risk-scored terms, and downloadable documents. Built for consultants who want to close deals, not wrestle with Google Docs.
        </p>
        <button onClick={onGetStarted} className="px-8 py-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-lg font-semibold transition-colors">Start Free — Create Your First SOW</button>
        <p className="text-sm text-[var(--text-muted)] mt-3">Free for 3 projects. No credit card required.</p>
      </div>

      {/* How it works */}
      <div className="max-w-5xl mx-auto px-4 py-16">
        <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
        <div className="grid md:grid-cols-3 gap-8">
          {[
            { icon: '📝', title: 'Define Your Project', desc: 'Add client details, project phases, deliverables, and timeline. Pre-loaded contract terms protect you from day one.' },
            { icon: '🧠', title: 'Get SOW Intelligence', desc: 'Real-time strength scoring grades your SOW A-F. See missing terms, implied daily rate, and specific recommendations to strengthen your position.' },
            { icon: '📥', title: 'Download & Send', desc: 'Generate a professional, formatted Statement of Work document. Download as text, share with your client, close the deal.' },
          ].map((s, i) => (
            <div key={i} className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6 text-center">
              <div className="text-4xl mb-4">{s.icon}</div>
              <h3 className="font-semibold text-lg mb-2">{s.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Intelligence features */}
      <div className="max-w-5xl mx-auto px-4 py-16">
        <h2 className="text-3xl font-bold text-center mb-4">SOW Intelligence Engine</h2>
        <p className="text-center text-[var(--text-muted)] mb-12">Your proposals get graded in real-time. Every missing term, every risk, every opportunity to strengthen your position.</p>
        <div className="grid md:grid-cols-2 gap-6">
          {[
            { title: 'Strength Score (A-F)', desc: 'Overall SOW quality grade based on completeness, terms coverage, deliverable specificity, and pricing structure.' },
            { title: 'Terms Coverage Map', desc: 'See which critical legal categories you\'re missing: payment, scope change, IP, liability, termination, confidentiality.' },
            { title: 'Implied Daily Rate', desc: 'Your total project cost ÷ total days = what you\'re actually charging per day. Is it enough? We\'ll tell you.' },
            { title: 'Actionable Recommendations', desc: 'Specific suggestions to improve your SOW: add phases, strengthen terms, increase deliverable detail, justify your rates.' },
          ].map((f, i) => (
            <div key={i} className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6">
              <h3 className="font-semibold mb-2">{f.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing */}
      <div className="max-w-5xl mx-auto px-4 py-16">
        <h2 className="text-3xl font-bold text-center mb-12">Simple Pricing</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { name: 'Free', price: '$0', desc: '3 projects', features: ['3 SOW projects', 'SOW intelligence scoring', 'Default contract terms', 'Document download'] },
            { name: 'Pro', price: '$12', desc: '/month', features: ['Unlimited projects', 'Custom terms library', 'Priority support', 'SOW templates by industry', 'Client sharing links'], highlight: true },
            { name: 'Agency', price: '$29', desc: '/month', features: ['Everything in Pro', 'Team members', 'Custom branding', 'Bulk generation', 'API access'] },
          ].map((p, i) => (
            <div key={i} className={`rounded-xl border p-8 ${p.highlight ? 'border-[var(--accent)] bg-[var(--accent)]/5' : 'border-[var(--border)] bg-[var(--card)]'}`}>
              <h3 className="font-semibold text-lg">{p.name}</h3>
              <div className="my-4"><span className="text-4xl font-bold">{p.price}</span><span className="text-[var(--text-muted)]"> {p.desc}</span></div>
              <ul className="space-y-2">
                {p.features.map((f, j) => <li key={j} className="text-sm text-[var(--text-muted)]">✓ {f}</li>)}
              </ul>
              <button onClick={onGetStarted} className={`w-full mt-6 py-2 rounded-lg font-medium ${p.highlight ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]' : 'bg-[var(--border)] hover:opacity-80'}`}>
                {p.name === 'Free' ? 'Start Free' : 'Get Started'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Competitor comparison */}
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold mb-6">Stop Overpaying for Proposal Tools</h2>
        <div className="bg-[var(--card)] rounded-xl border border-[var(--border)] p-6 space-y-3 text-left">
          {[
            { name: 'Proposify', price: '$49/mo', note: 'Overkill for solos' },
            { name: 'PandaDoc', price: '$35/mo', note: 'Enterprise bloat' },
            { name: 'Qwilr', price: '$35/mo', note: 'Pretty but pricey' },
            { name: 'Better Proposals', price: '$19/mo', note: 'No intelligence' },
            { name: 'ScopeDoc', price: '$12/mo', note: 'SOW intelligence built in ✨' },
          ].map((c, i) => (
            <div key={i} className={`flex items-center justify-between py-2 ${c.name === 'ScopeDoc' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'}`}>
              <span>{c.name}</span>
              <div className="flex items-center gap-4">
                <span className="text-sm">{c.note}</span>
                <span className="font-medium w-20 text-right">{c.price}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="text-3xl font-bold mb-4">Your Next Proposal Deserves Better</h2>
        <p className="text-[var(--text-muted)] mb-8">Join consultants who close deals with professional SOWs — not Google Docs.</p>
        <button onClick={onGetStarted} className="px-8 py-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-lg font-semibold">Create Your First SOW →</button>
      </div>

      <footer className="text-center py-8 text-sm text-[var(--text-muted)]">Built by Henry the Great 🗿</footer>
    </div>
  );
}

// ─── App Root ───
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) setUser({ id: session.user.id, email: session.user.email || '' });
      setCheckingAuth(false);
    });
  }, []);

  if (checkingAuth) return <div className="min-h-screen flex items-center justify-center"><p className="text-[var(--text-muted)]">Loading...</p></div>;
  if (user) return <Dashboard user={user} />;
  if (showAuth) return <AuthGate onAuth={setUser} />;
  return <LandingPage onGetStarted={() => setShowAuth(true)} />;
}
