import { useState, type ReactNode } from 'react';

export function ScoreRing({ value, size = 64, label }: { value: number | null; size?: number; label?: string }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value));
  const tone = value == null ? 'muted' : pct >= 65 ? 'good' : pct >= 40 ? 'mid' : 'low';
  return (
    <div className={`ring ring-${tone}`} style={{ width: size, height: size }} aria-label={label ?? `${pct}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="ring-fill"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ring-text">{value == null ? '–' : `${Math.round(pct)}%`}</span>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? 'tab active' : 'tab'} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ text, label = 'Copy link' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn btn-small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt('Copy this link:', text);
        }
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? 'Copied ✓' : label}
    </button>
  );
}

export function Loading({ text = 'Loading…' }: { text?: string }) {
  return (
    <div className="card center muted">
      <div className="spinner" aria-hidden />
      {text}
    </div>
  );
}

export function ErrorBox({ error }: { error: Error }) {
  return <div className="card error">Something went wrong: {error.message}</div>;
}

export function Typing() {
  return (
    <span className="typing" aria-label="typing">
      <i />
      <i />
      <i />
    </span>
  );
}
