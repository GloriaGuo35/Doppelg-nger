import { useEffect, useRef, useState } from 'react';
import { SUGGESTED_PROBES, withQuestions } from '../core/questions';
import type { ChatMessage, Replica } from '../core/types';
import { replyAs } from '../lib/brain';
import { store } from '../lib/store';
import { Typing } from './bits';

interface Msg extends ChatMessage {
  /** The user question this replica message answers. */
  question?: string;
  verify?: 'sending' | 'sent' | 'error';
  greeting?: boolean;
}

export default function Chat({ replica, askerName, onVerifySent }: { replica: Replica; askerName: string; onVerifySent?: () => void }) {
  const profile = replica.profile!;
  const answers = withQuestions(replica.coreAnswers);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'replica',
      greeting: true,
      text: `hey ${askerName}! I'm ${replica.name}'s doppelgänger. ask me anything, then send my answer to the real ${replica.name} to see if I got it right.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || thinking) return;
    setInput('');
    const history: ChatMessage[] = messages.filter((m) => !m.greeting).map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: 'user', text: message }]);
    setThinking(true);
    const started = Date.now();
    const { value } = await replyAs(replica.name, profile, answers, message, history, askerName);
    // A small pause so replies feel typed, not instant.
    const wait = Math.max(0, 500 + Math.min(1200, value.length * 15) - (Date.now() - started));
    await new Promise((r) => setTimeout(r, wait));
    setMessages((m) => [...m, { role: 'replica', text: value, question: message }]);
    setThinking(false);
  }

  async function verify(index: number) {
    const msg = messages[index];
    if (!msg.question) return;
    const update = (verify: Msg['verify']) => setMessages((m) => m.map((x, i) => (i === index ? { ...x, verify } : x)));
    update('sending');
    try {
      await store.createVerify(replica.id, { askerName, question: msg.question, replicaAnswer: msg.text });
      update('sent');
      onVerifySent?.();
    } catch {
      update('error');
    }
  }

  return (
    <div className="chat card">
      <div className="chat-log">
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.role === 'replica' && <span className="avatar" aria-hidden>{replica.name[0]?.toUpperCase()}</span>}
            <div className="msg-body">
              <p className="msg-text">{m.text}</p>
              {m.role === 'replica' && m.question && (
                <button className="verify-btn" disabled={!!m.verify && m.verify !== 'error'} onClick={() => verify(i)}>
                  {m.verify === 'sent'
                    ? `Sent to ${replica.name} ✓`
                    : m.verify === 'sending'
                      ? 'Sending…'
                      : m.verify === 'error'
                        ? "Couldn't send, try again"
                        : `Would ${replica.name} really say that? Ask the real one →`}
                </button>
              )}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="msg msg-replica">
            <span className="avatar" aria-hidden>{replica.name[0]?.toUpperCase()}</span>
            <div className="msg-body">
              <Typing />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {messages.length <= 2 && (
        <div className="suggestions">
          {SUGGESTED_PROBES.slice(0, 4).map((s) => (
            <button key={s} className="chip-btn" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Ask ${replica.name} anything…`} maxLength={500} aria-label="Message" />
        <button className="btn btn-primary" disabled={!input.trim() || thinking}>
          Send
        </button>
      </form>
    </div>
  );
}
