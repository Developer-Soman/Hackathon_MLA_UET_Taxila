import React, { useEffect, useMemo, useState } from 'react';
import { fetchHealth } from './api.js';
import { Badge, Notice } from './ui.jsx';

const manifestModules = import.meta.glob('../../features/*/manifest.json', { eager: true });
const pageModules = import.meta.glob('../../features/*/client/Page.jsx', { eager: true });

function loadClientFeatures() {
  const list = [];
  for (const [manifestPath, mod] of Object.entries(manifestModules)) {
    const manifest = mod.default || mod;
    const pagePath = manifestPath.replace('/manifest.json', '/client/Page.jsx');
    const pageMod = pageModules[pagePath];
    if (manifest?.id && pageMod?.default) {
      list.push({
        ...manifest,
        Component: pageMod.default,
      });
    }
  }
  return list.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

const NAV_VIEWS = [
  { id: 'home', label: 'Home', hint: 'Overview & Quick Start' },
  { id: 'explain', label: 'Explain Code', hint: 'Flow & Line-by-Line' },
  { id: 'fix', label: 'Fix Suggestion', hint: 'Bugs, Root Cause & Diff' },
  { id: 'quality', label: 'Code Quality', hint: 'Rubric & Score Delta' },
  { id: 'learning', label: 'Learning Mode', hint: 'Concepts & Practice' },
];

export default function App() {
  const features = useMemo(() => loadClientFeatures(), []);
  const [activeView, setActiveView] = useState('home');
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch((err) => setHealthError(err.message));
  }, []);

  const primaryFeature = features[0];
  const ActiveComponent = primaryFeature?.Component;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">DebugSage</div>
          <div className="brand-sub">Understand. Improve. Prove it.</div>
        </div>

        <nav className="nav-list" aria-label="Workspace Views">
          {NAV_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              className={`nav-item ${activeView === view.id ? 'active' : ''}`}
              onClick={() => setActiveView(view.id)}
            >
              <span className="nav-item-label">{view.label}</span>
              <span className="nav-item-hint">{view.hint}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          {health ? (
            <>
              <div className="status-row">
                <span>Engine</span>
                <Badge tone={health.mode === 'live' ? 'ok' : 'warn'}>
                  {health.mode === 'live' ? 'Live Gemini' : 'Demo Mode'}
                </Badge>
              </div>
              <div className="muted-sm">Model: {health.model}</div>
            </>
          ) : (
            <div>{healthError ? 'API offline' : 'Checking API...'}</div>
          )}
        </div>
      </aside>

      <main className="main-pane">
        {healthError && (
          <Notice tone="danger" title="API Connection Error">
            {healthError}. Make sure the backend server is running on port 3001.
          </Notice>
        )}
        {ActiveComponent ? (
          <ActiveComponent
            health={health}
            activeView={activeView}
            onNavigate={setActiveView}
          />
        ) : (
          <Notice tone="warn">No features found in features/*/manifest.json.</Notice>
        )}
      </main>
    </div>
  );
}
