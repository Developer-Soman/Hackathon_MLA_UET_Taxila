import React, { useEffect, useRef, useState } from 'react';

export function Card({ children, className = '' }) {
  return <div className={`ds-card ${className}`.trim()}>{children}</div>;
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={`ds-badge ds-badge-${tone}`}>{children}</span>;
}

export function Notice({ children, tone = 'info', title }) {
  return (
    <div className={`ds-notice ds-notice-${tone}`} role="status">
      {title && <div className="ds-notice-title">{title}</div>}
      <div className="ds-notice-body">{children}</div>
    </div>
  );
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  return (
    <button className={`ds-btn ds-btn-${variant} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

export function Spinner() {
  return <span className="ds-spinner" aria-hidden="true" />;
}

export function Section({ title, children }) {
  return (
    <section className="ds-section">
      {title && <h3 className="ds-section-title">{title}</h3>}
      <div>{children}</div>
    </section>
  );
}

export function AutoGrowTextarea({ value, onChange, rows = 3, className = '', ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 360)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      onChange={onChange}
      className={`ds-textarea ${className}`.trim()}
      {...props}
    />
  );
}

export function CodeBlock({ code, language = '' }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="ds-codeblock">
      <div className="ds-codeblock-bar">
        <span className="ds-codeblock-lang">{language || 'code'}</span>
        <Button type="button" variant="ghost" onClick={handleCopy} className="ds-copy-btn">
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="ds-codeblock-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}
