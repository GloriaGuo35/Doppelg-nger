import { useEffect, useRef } from 'react';
import type { Question } from '../core/types';

interface Props {
  question: Question;
  value: string;
  onChange: (value: string) => void;
  /** Called when a choice/scale is picked or Ctrl/Cmd+Enter is pressed in a text box. */
  onCommit?: (value: string) => void;
}

export default function QuestionInput({ question: q, value, onChange, onCommit }: Props) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (q.kind === 'text') textRef.current?.focus();
  }, [q.id, q.kind]);

  if (q.kind === 'choice') {
    return (
      <div className="options">
        {q.options!.map((opt, i) => (
          <button
            key={opt}
            className={value === opt ? 'option selected' : 'option'}
            onClick={() => {
              onChange(opt);
              onCommit?.(opt);
            }}
          >
            <span className="option-key">{String.fromCharCode(65 + i)}</span>
            {opt}
          </button>
        ))}
      </div>
    );
  }

  if (q.kind === 'scale') {
    const [low, high] = q.scale!;
    return (
      <div className="scale">
        <div className="scale-buttons">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              className={value === String(n) ? 'scale-btn selected' : 'scale-btn'}
              aria-label={`${n} of 5`}
              onClick={() => {
                onChange(String(n));
                onCommit?.(String(n));
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="scale-labels">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      </div>
    );
  }

  return (
    <textarea
      ref={textRef}
      className="textarea"
      rows={4}
      maxLength={600}
      value={value}
      placeholder={q.placeholder ?? 'Type your answer the way you would actually say it'}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onCommit?.(value);
      }}
    />
  );
}
