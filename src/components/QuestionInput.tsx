import type { Question } from '../core/types';

interface Props {
  question: Question;
  value: string;
  /** Called with the picked option. */
  onPick: (value: string) => void;
}

/** Multiple-choice options as big tappable buttons (A, B, C, D). */
export default function QuestionInput({ question: q, value, onPick }: Props) {
  return (
    <div className="options" role="radiogroup" aria-label={q.prompt}>
      {q.options.map((opt, i) => (
        <button key={opt} role="radio" aria-checked={value === opt} className={value === opt ? 'option selected' : 'option'} onClick={() => onPick(opt)}>
          <span className="option-key">{String.fromCharCode(65 + i)}</span>
          {opt}
        </button>
      ))}
    </div>
  );
}
