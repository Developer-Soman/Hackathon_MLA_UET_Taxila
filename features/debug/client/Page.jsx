import React, { useMemo, useState } from 'react';
import {
  AutoGrowTextarea,
  Badge,
  Button,
  Card,
  CodeBlock,
  Notice,
  Section,
  Spinner,
} from '../../../core/client/ui.jsx';
import { postJson } from '../../../core/client/api.js';
import { FlowDiagram, RadarChart, ScoreRing } from '../../../core/client/visuals.jsx';
import { DEMO_EXAMPLES, LANGUAGE_OPTIONS, detectLanguageClient } from './examples.js';

const SEVERITY_TONE = {
  low: 'neutral',
  medium: 'warn',
  high: 'danger',
  critical: 'danger',
};

const KIND_LABELS = {
  syntax_error: 'Syntax Error',
  logical_bug: 'Logical Bug',
  potential_runtime: 'Potential Runtime Issue',
  improvement: 'Improvement',
};

const MAX_CODE_CHARS = 12000;

export default function DebugPage({ health, activeView = 'home', onNavigate }) {
  const [language, setLanguage] = useState('auto');
  const [code, setCode] = useState(DEMO_EXAMPLES[1].code);
  const [errorText, setErrorText] = useState(DEMO_EXAMPLES[1].errorText);
  const [context, setContext] = useState(DEMO_EXAMPLES[1].context);

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [workspace, setWorkspace] = useState(null);
  const [expLevel, setExpLevel] = useState('beginner');
  const [selectedCategory, setSelectedCategory] = useState('readability');
  const [showSolution, setShowSolution] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState(null);
  const [improvedDraft, setImprovedDraft] = useState('');

  const detectedLangId = useMemo(() => detectLanguageClient(code), [code]);
  const effectiveLangId = language === 'auto' ? detectedLangId : language;
  const selectedLangMeta = useMemo(
    () => LANGUAGE_OPTIONS.find((l) => l.id === effectiveLangId) || LANGUAGE_OPTIONS[1],
    [effectiveLangId]
  );
  const showMismatchHint =
    language !== 'auto' && code.trim().length > 20 && detectedLangId !== language &&
    !(language === 'javascript' && detectedLangId === 'nodejs');

  function loadExample(example, targetView) {
    setLanguage(example.language);
    setCode(example.code);
    setErrorText(example.errorText || '');
    setContext(example.context || '');
    setWorkspace(null);
    setCompareResult(null);
    setErrorMsg('');
    setShowSolution(false);
    setFeedback(null);
    if (targetView && onNavigate) onNavigate(targetView);
  }

  async function handleAnalyze(e, targetView) {
    if (e) e.preventDefault();
    if (!code.trim()) {
      setErrorMsg('Please paste code to analyze.');
      return;
    }
    if (code.length > MAX_CODE_CHARS) {
      setErrorMsg(`Code exceeds the ${MAX_CODE_CHARS.toLocaleString()} character limit.`);
      return;
    }

    setLoading(true);
    setLoadingStep('Running deterministic AST checks & Gemini analysis...');
    setErrorMsg('');
    setCompareResult(null);
    setShowSolution(false);
    setFeedback(null);

    try {
      const res = await postJson('/api/debug/workspace', {
        code,
        language,
        errorText,
        context,
      });
      setWorkspace(res);
      setImprovedDraft(res.fix?.patchedCode || code);
      if (res.quality?.categories?.[0]?.id) {
        setSelectedCategory(res.quality.categories[0].id);
      }
      if (targetView && onNavigate) onNavigate(targetView);
    } catch (err) {
      setErrorMsg(err.message || 'Analysis failed.');
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  }

  async function handleCompare() {
    if (!improvedDraft.trim()) return;
    setComparing(true);
    setErrorMsg('');
    try {
      const res = await postJson('/api/debug/compare', {
        originalCode: code,
        improvedCode: improvedDraft,
        language,
      });
      setCompareResult(res);
      if (onNavigate) onNavigate('quality');
    } catch (err) {
      setErrorMsg(err.message || 'Comparison failed.');
    } finally {
      setComparing(false);
    }
  }

  function renderCodeInputPanel() {
    return (
      <Card className="input-panel">
        <form onSubmit={(e) => handleAnalyze(e)} className="form-stack">
          <div className="input-toolbar">
            <div className="toolbar-left">
              <label className="inline-field">
                <span>Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="ds-select"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <Badge tone={selectedLangMeta.id === 'javascript' || selectedLangMeta.id === 'nodejs' ? 'ok' : 'neutral'}>
                {language === 'auto' ? `Detected: ${selectedLangMeta.label} · ` : ''}
                {selectedLangMeta.staticNote}
              </Badge>
              {showMismatchHint && (
                <Button
                  type="button"
                  variant="ghost"
                  className="btn-sm"
                  onClick={() => setLanguage(detectedLangId)}
                >
                  Switch to {LANGUAGE_OPTIONS.find((l) => l.id === detectedLangId)?.label}?
                </Button>
              )}
            </div>

            <div className="toolbar-right">
              {DEMO_EXAMPLES.map((ex) => (
                <Button
                  key={ex.id}
                  type="button"
                  variant="ghost"
                  className="btn-sm"
                  onClick={() => loadExample(ex)}
                >
                  {ex.label}
                </Button>
              ))}
            </div>
          </div>

          <label className="field">
            <div className="field-label-row">
              <span>Source Code *</span>
              <span className="muted-sm">
                {code.length.toLocaleString()} / {MAX_CODE_CHARS.toLocaleString()} chars
              </span>
            </div>
            <AutoGrowTextarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste your code here..."
              rows={7}
              className="mono"
            />
          </label>

          <div className="two-col-inputs">
            <label className="field">
              <span>Observed Error or Expected Behavior (optional)</span>
              <input
                type="text"
                value={errorText}
                onChange={(e) => setErrorText(e.target.value)}
                placeholder="e.g. TypeError: Cannot read properties of undefined"
                maxLength={4000}
              />
            </label>
            <label className="field">
              <span>Context (optional)</span>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="e.g. Runs when user submits empty form"
                maxLength={2000}
              />
            </label>
          </div>

          {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

          <div className="form-actions">
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner /> {loadingStep || 'Analyzing...'}
                </>
              ) : (
                'Analyze Code'
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={() => {
                setCode('');
                setErrorText('');
                setContext('');
                setWorkspace(null);
                setCompareResult(null);
                setErrorMsg('');
              }}
            >
              Clear
            </Button>
            {workspace && (
              <div className="badge-row" style={{ marginLeft: 'auto', alignItems: 'center' }}>
                <Badge tone={workspace.mode === 'live' ? 'ok' : 'warn'}>
                  {workspace.mode === 'live' ? `Live (${workspace.model})` : 'Demo Mode'}
                </Badge>
                {workspace.cached && <Badge tone="info">Cached</Badge>}
              </div>
            )}
          </div>
        </form>
      </Card>
    );
  }

  function renderEmptyPrompt(title) {
    return (
      <Card>
        <div className="empty-state">
          <h3>{title}</h3>
          <p className="muted">
            Paste your code above (or load one of the Demo Examples) and click{' '}
            <strong>Analyze Code</strong> to generate a structured report.
          </p>
        </div>
      </Card>
    );
  }

  if (activeView === 'home') {
    return (
      <div className="page-stack">
        <Card className="hero-card">
          <div className="hero-eyebrow">DebugSage · Don&apos;t just fix your code. Understand it. Improve it. Prove it.</div>
          <h1 className="hero-title">Your Code. Understood. Improved. Verified.</h1>
          <p className="hero-sub">
            Understand complex code, uncover bugs, improve code quality, and learn better
            programming practices with an AI-powered developer assistant.
          </p>
          <div className="hero-actions">
            <Button type="button" onClick={() => onNavigate('explain')}>
              Analyze Your Code
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const el = document.getElementById('feature-showcase');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              Explore Features
            </Button>
          </div>
        </Card>

        {health?.mode === 'demo' && (
          <Notice tone="warn" title="Demo Mode Active">
            No <code>GEMINI_API_KEY</code> detected. Deterministic JavaScript AST checks still run
            live, while AI sections use local demo fallbacks until you add your key.
          </Notice>
        )}

        <div id="feature-showcase" className="feature-grid">
          <Card className="feature-card">
            <Badge tone="info">01 · Explain Code</Badge>
            <h3>Understand Execution &amp; Intent</h3>
            <p className="muted">
              Switch between Beginner, Intermediate, and Professional explanations with line-by-line
              annotations and a real control-flow diagram.
            </p>
            <Button type="button" variant="ghost" onClick={() => onNavigate('explain')}>
              Open Explain Code
            </Button>
          </Card>

          <Card className="feature-card">
            <Badge tone="danger">02 · Fix Suggestion</Badge>
            <h3>Root Cause &amp; Verified Diff</h3>
            <p className="muted">
              Distinguishes confirmed syntax/AST issues from logical bugs, explains &ldquo;Why this
              fix?&rdquo;, and shows a targeted before-and-after diff.
            </p>
            <Button type="button" variant="ghost" onClick={() => onNavigate('fix')}>
              Open Fix Suggestion
            </Button>
          </Card>

          <Card className="feature-card">
            <Badge tone="ok">03 · Code Quality Score</Badge>
            <h3>Consistent Rubric &amp; Delta</h3>
            <p className="muted">
              Scores 6 categories with deterministic AST metrics + AI review, radar visualization,
              and before-and-after score comparisons.
            </p>
            <Button type="button" variant="ghost" onClick={() => onNavigate('quality')}>
              Open Code Quality
            </Button>
          </Card>

          <Card className="feature-card">
            <Badge tone="warn">04 · Learning Mode</Badge>
            <h3>Turn Mistakes Into Mastery</h3>
            <p className="muted">
              Connects each bug to the underlying programming concept, a clean example, and a
              practice question with an explained solution.
            </p>
            <Button type="button" variant="ghost" onClick={() => onNavigate('learning')}>
              Open Learning Mode
            </Button>
          </Card>
        </div>

        <Card>
          <Section title="Try a Real Demonstration Journey">
            <p className="muted" style={{ marginBottom: 12 }}>
              Load a prepared demonstration program directly into the live analysis pipeline:
            </p>
            <div className="sample-row">
              {DEMO_EXAMPLES.map((ex) => (
                <Button
                  key={ex.id}
                  type="button"
                  variant="ghost"
                  onClick={() => loadExample(ex, 'explain')}
                >
                  Load {ex.label}
                </Button>
              ))}
            </div>
          </Section>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>
            {activeView === 'explain' && 'Explain Code'}
            {activeView === 'fix' && 'Fix Suggestion'}
            {activeView === 'quality' && 'Code Quality Score'}
            {activeView === 'learning' && 'Learning Mode'}
          </h1>
          <p className="muted">
            {activeView === 'explain' &&
              'Paste your code and understand exactly what it does, how it works, and why.'}
            {activeView === 'fix' &&
              'Find the problem, understand its root cause, and inspect a targeted before-and-after fix.'}
            {activeView === 'quality' &&
              'Evaluate readability, security, and best practices with a consistent rubric.'}
            {activeView === 'learning' &&
              'Learn the programming concept behind the issue and test yourself.'}
          </p>
        </div>
        {workspace && (
          <div className="sample-row">
            <Button type="button" variant="ghost" className="btn-sm" onClick={() => onNavigate('explain')}>
              Explain
            </Button>
            <Button type="button" variant="ghost" className="btn-sm" onClick={() => onNavigate('fix')}>
              Fix ({workspace.quality?.findings?.length || 0})
            </Button>
            <Button type="button" variant="ghost" className="btn-sm" onClick={() => onNavigate('quality')}>
              Score: {workspace.quality?.overallScore}/100
            </Button>
            <Button type="button" variant="ghost" className="btn-sm" onClick={() => onNavigate('learning')}>
              Learn
            </Button>
          </div>
        )}
      </div>

      {renderCodeInputPanel()}

      {!workspace && renderEmptyPrompt('Ready to Analyze')}

      {workspace && activeView === 'explain' && (
        <div className="page-stack">
          <Card>
            <div className="result-header">
              <h2>Experience-Level Explanation</h2>
              <div className="segmented">
                {['beginner', 'intermediate', 'professional'].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`seg-btn ${expLevel === lvl ? 'active' : ''}`}
                    onClick={() => setExpLevel(lvl)}
                  >
                    {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <p className="level-callout">{workspace.explain?.levels?.[expLevel]}</p>

            <Section title="Overview">
              <p>{workspace.explain?.overview}</p>
              <div className="kv-grid">
                <div>
                  <span className="muted-sm">Primary Purpose</span>
                  <p>{workspace.explain?.primaryPurpose}</p>
                </div>
                <div>
                  <span className="muted-sm">Expected Behavior</span>
                  <p>{workspace.explain?.expectedBehavior}</p>
                </div>
              </div>
            </Section>

            <Section title="Execution Flow Diagram">
              <FlowDiagram flow={workspace.explain?.flow} />
            </Section>

            <Section title="How It Works">
              <ol className="step-list">
                {(workspace.explain?.howItWorks || []).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </Section>

            <Section title="Line-by-Line Walkthrough">
              <div className="line-table">
                {(workspace.explain?.lineByLine || []).map((item, i) => (
                  <div key={i} className="line-row">
                    <span className="line-num">L{item.line}</span>
                    <span className="line-exp">{item.explanation}</span>
                  </div>
                ))}
              </div>
            </Section>

            {(workspace.explain?.insights || []).length > 0 && (
              <Section title="Additional Insights">
                <ul className="doc-list">
                  {workspace.explain.insights.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
              </Section>
            )}
          </Card>
        </div>
      )}

      {workspace && activeView === 'fix' && (
        <div className="page-stack">
          <Notice
            tone={
              workspace.verification?.status === 'static_passed'
                ? 'info'
                : workspace.verification?.status === 'syntax_failed'
                  ? 'danger'
                  : 'warn'
            }
            title="Verification Status (Static Only — Code Not Executed)"
          >
            {workspace.verification?.label}
          </Notice>

          <Card>
            <div className="result-header">
              <h2>Detected Issues ({workspace.quality?.findings?.length || 0})</h2>
            </div>
            {(workspace.quality?.findings || []).length === 0 ? (
              <p className="muted">No bugs or static issues were flagged for this snippet.</p>
            ) : (
              <div className="finding-list">
                {workspace.quality.findings.map((f) => (
                  <div key={f.id} className="finding-item">
                    <div className="finding-top">
                      <strong>{f.title}</strong>
                      <div className="badge-row">
                        <Badge tone={SEVERITY_TONE[f.severity] || 'neutral'}>{f.severity}</Badge>
                        <Badge tone="neutral">{KIND_LABELS[f.kind] || f.kind}</Badge>
                        <Badge tone={f.source === 'deterministic' ? 'ok' : 'info'}>
                          {f.source === 'deterministic' ? 'Deterministic AST' : 'AI-Assisted'}
                        </Badge>
                        <Badge tone="neutral">
                          Line {f.lineStart}
                          {f.lineEnd && f.lineEnd !== f.lineStart ? `–${f.lineEnd}` : ''}
                        </Badge>
                      </div>
                    </div>
                    <p className="muted-sm">
                      <strong>Evidence:</strong> {f.evidence}
                    </p>
                    {f.consequence && (
                      <p className="muted-sm">
                        <strong>Consequence:</strong> {f.consequence}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="result-header">
              <h2>Root Cause Analysis</h2>
              <div className="segmented">
                {['beginner', 'intermediate', 'professional'].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`seg-btn ${expLevel === lvl ? 'active' : ''}`}
                    onClick={() => setExpLevel(lvl)}
                  >
                    {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <p className="level-callout">{workspace.fix?.rootCause?.levels?.[expLevel]}</p>
            <div className="kv-grid">
              <div>
                <span className="muted-sm">Why It Happens</span>
                <p>{workspace.fix?.rootCause?.whyItHappens}</p>
              </div>
              <div>
                <span className="muted-sm">Trigger &amp; Impact If Unfixed</span>
                <p>
                  {workspace.fix?.rootCause?.triggerCondition}{' '}
                  {workspace.fix?.rootCause?.ifUnfixed}
                </p>
              </div>
            </div>

            <Section title="Why This Fix?">
              <p>{workspace.fix?.whyThisFix}</p>
              <ul className="doc-list" style={{ marginTop: 8 }}>
                {(workspace.fix?.changeSummary || []).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </Section>
          </Card>

          <Card>
            <div className="result-header">
              <h2>Before &amp; After Comparison</h2>
              <div className="badge-row">
                <Badge tone={workspace.verification?.patchSyntaxValid === false ? 'danger' : 'ok'}>
                  {workspace.verification?.patchSyntaxValid === null
                    ? 'Patch static check unavailable'
                    : workspace.verification?.patchSyntaxValid
                      ? 'Patch syntax valid'
                      : 'Patch syntax error'}
                </Badge>
                <Button type="button" variant="ghost" className="btn-sm" onClick={handleCompare} disabled={comparing}>
                  {comparing ? 'Comparing Scores...' : 'Compare Quality Score'}
                </Button>
              </div>
            </div>

            <div className="diff-box mono">
              {(workspace.fix?.diff || []).map((row, idx) => (
                <div key={idx} className={`diff-line diff-${row.type}`}>
                  <span className="diff-sign">
                    {row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' '}
                  </span>
                  <span className="diff-text">{row.text}</span>
                </div>
              ))}
            </div>

            <Section title="Corrected Code (Copyable)">
              <CodeBlock code={workspace.fix?.patchedCode} language={workspace.languageLabel} />
            </Section>

            {(workspace.fix?.suggestedTests || []).length > 0 && (
              <Section title="Tests Suggested by AI (Not Executed)">
                <ul className="doc-list">
                  {workspace.fix.suggestedTests.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </Section>
            )}
          </Card>
        </div>
      )}

      {workspace && activeView === 'quality' && (
        <div className="page-stack">
          <Card>
            <div className="quality-hero">
              <ScoreRing
                score={workspace.quality?.overallScore || 0}
                max={workspace.quality?.maxPossibleScore || 100}
              />
              <div className="quality-summary">
                <h2>Overall Code Health</h2>
                <p className="muted">
                  Evaluated using the DebugSage 6-category rubric. Click any category card below to
                  inspect its findings and actionable recommendations.
                </p>
                <div className="badge-row">
                  <Badge tone="danger">
                    Critical: {workspace.quality?.severityDistribution?.critical || 0}
                  </Badge>
                  <Badge tone="danger">
                    High: {workspace.quality?.severityDistribution?.high || 0}
                  </Badge>
                  <Badge tone="warn">
                    Medium: {workspace.quality?.severityDistribution?.medium || 0}
                  </Badge>
                  <Badge tone="neutral">
                    Low: {workspace.quality?.severityDistribution?.low || 0}
                  </Badge>
                </div>
              </div>
              <RadarChart categories={workspace.quality?.categories || []} />
            </div>

            <div className="category-grid">
              {(workspace.quality?.categories || []).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`category-card ${selectedCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  <div className="category-top">
                    <span>{cat.name}</span>
                    <strong>{cat.score}/100</strong>
                  </div>
                  <div className="category-bar">
                    <div className="category-fill" style={{ width: `${cat.score}%` }} />
                  </div>
                  <span className="muted-sm">{cat.findings.length} finding(s)</span>
                </button>
              ))}
            </div>

            {(() => {
              const activeCat = workspace.quality?.categories?.find((c) => c.id === selectedCategory);
              if (!activeCat) return null;
              return (
                <Section title={`${activeCat.name} Details (${activeCat.score}/100)`}>
                  <p className="muted" style={{ marginBottom: 10 }}>
                    {activeCat.description}
                  </p>
                  {activeCat.findings.length === 0 ? (
                    <p>No deductions in this category.</p>
                  ) : (
                    <ul className="doc-list">
                      {activeCat.findings.map((f) => (
                        <li key={f.id}>
                          <strong>[{f.severity}]</strong> {f.title} (L{f.lineStart}) — {f.evidence}
                        </li>
                      ))}
                    </ul>
                  )}
                  {activeCat.recommendations.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <strong>Recommendations:</strong>
                      <ul className="doc-list">
                        {activeCat.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Section>
              );
            })()}
          </Card>

          <Card>
            <div className="result-header">
              <h2>Before-and-After Score Comparison</h2>
              <Button type="button" onClick={handleCompare} disabled={comparing}>
                {comparing ? 'Evaluating Improved Code...' : 'Compare Original vs Improved'}
              </Button>
            </div>
            <label className="field" style={{ marginBottom: 12 }}>
              <span>Improved Code to Evaluate (pre-filled with Suggested Fix)</span>
              <AutoGrowTextarea
                value={improvedDraft}
                onChange={(e) => setImprovedDraft(e.target.value)}
                rows={5}
                className="mono"
              />
            </label>

            {compareResult && (
              <div className="compare-results">
                <div className="delta-banner">
                  <span>
                    Before: <strong>{compareResult.comparison.beforeOverall}/100</strong>
                  </span>
                  <span>→</span>
                  <span>
                    After: <strong>{compareResult.comparison.afterOverall}/100</strong>
                  </span>
                  <Badge
                    tone={
                      compareResult.comparison.overallDelta > 0
                        ? 'ok'
                        : compareResult.comparison.overallDelta < 0
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {compareResult.comparison.overallDelta >= 0 ? '+' : ''}
                    {compareResult.comparison.overallDelta} pts
                  </Badge>
                </div>

                <div className="category-grid">
                  {compareResult.comparison.categoryDeltas.map((cd) => (
                    <div key={cd.id} className="category-card">
                      <div className="category-top">
                        <span>{cd.name}</span>
                        <Badge tone={cd.delta > 0 ? 'ok' : cd.delta < 0 ? 'danger' : 'neutral'}>
                          {cd.delta >= 0 ? `+${cd.delta}` : cd.delta}
                        </Badge>
                      </div>
                      <span className="muted-sm">
                        {cd.before} → {cd.after}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="kv-grid" style={{ marginTop: 12 }}>
                  <div>
                    <span className="muted-sm">
                      Resolved Issues ({compareResult.comparison.resolvedIssues.length})
                    </span>
                    <ul className="doc-list">
                      {compareResult.comparison.resolvedIssues.map((i) => (
                        <li key={i.id}>{i.title}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="muted-sm">
                      Remaining Issues ({compareResult.comparison.remainingIssues.length})
                    </span>
                    <ul className="doc-list">
                      {compareResult.comparison.remainingIssues.map((i) => (
                        <li key={i.id}>{i.title}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </Card>

          <Notice tone="info" title="Rubric &amp; Limitations">
            <ul className="doc-list">
              {(workspace.quality?.limitations || []).map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}

      {workspace && activeView === 'learning' && (
        <div className="page-stack">
          <Card>
            <div className="result-header">
              <h2>Concept: {workspace.learning?.concept}</h2>
              <Badge tone="info">Connected to Your Code</Badge>
            </div>

            <Section title="Simple Explanation">
              <p>{workspace.learning?.simpleExplanation}</p>
            </Section>

            <Section title="Why the Original Implementation Failed">
              <p>{workspace.learning?.whyOriginalFailed}</p>
            </Section>

            <Section title="Correct Example">
              <CodeBlock code={workspace.learning?.correctExample} language={workspace.languageLabel} />
            </Section>

            <Section title="Practice Question">
              <p>{workspace.learning?.practiceQuestion}</p>
              <div style={{ marginTop: 10 }}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowSolution((s) => !s)}
                >
                  {showSolution ? 'Hide Explained Solution' : 'Reveal Explained Solution'}
                </Button>
              </div>
              {showSolution && (
                <Notice tone="info" title="Explained Solution">
                  {workspace.learning?.explainedSolution}
                </Notice>
              )}
            </Section>

            <Section title="Quick Understanding Check">
              <p className="muted-sm" style={{ marginBottom: 8 }}>
                Did this explanation and fix help you understand the issue?
              </p>
              <div className="sample-row">
                {['Yes, clear', 'Partially', 'Need more detail'].map((opt) => (
                  <Button
                    key={opt}
                    type="button"
                    variant={feedback === opt ? 'primary' : 'ghost'}
                    className="btn-sm"
                    onClick={() => setFeedback(opt)}
                  >
                    {opt}
                  </Button>
                ))}
              </div>
              {feedback && (
                <p className="muted-sm" style={{ marginTop: 8 }}>
                  Recorded for this session: <strong>{feedback}</strong>.
                </p>
              )}
            </Section>
          </Card>
        </div>
      )}
    </div>
  );
}
