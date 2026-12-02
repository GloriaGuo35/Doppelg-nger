import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Chat from '../components/Chat';
import GuessGame from '../components/GuessGame';
import Leaderboard from '../components/Leaderboard';
import { VerifyCard } from '../components/Verify';
import { ErrorBox, Loading, Tabs } from '../components/bits';
import { getPlayerName, setPlayerName } from '../lib/identity';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

type Tab = 'chat' | 'game' | 'asked';

export default function FriendHub() {
  const { id = '' } = useParams();
  const [name, setName] = useState(getPlayerName());
  const [draft, setDraft] = useState(name);
  const [tab, setTab] = useState<Tab>('chat');
  const [runId, setRunId] = useState<string | undefined>();

  const base = useAsync(async () => {
    const [replica, uid, played] = await Promise.all([store.getReplica(id), store.uid(), store.hasPlayed(id)]);
    return { replica, uid, played };
  }, [id]);
  const asked = useAsync(() => store.listVerify(id), [id]);

  if (base.loading) return <Loading />;
  if (base.error) return <ErrorBox error={base.error} />;
  const { replica, uid, played } = base.data!;
  if (!replica) return <div className="card center">This replica doesn't exist (or the link is wrong). <Link to="/">Make your own →</Link></div>;
  if (replica.status !== 'ready' || !replica.profile) return <div className="card center">{replica.name}'s replica isn't ready yet. Check back soon!</div>;

  const isOwner = replica.ownerId === uid && store.mode === 'firebase';
  const hasPlayed = played || !!runId;

  if (!name) {
    return (
      <div className="card center name-gate">
        <div className="mirror small" aria-hidden>
          <div className="face face-a" />
          <div className="face face-b" />
        </div>
        <h2>Meet {replica.name}'s doppelgänger</h2>
        <p className="muted">{replica.profile.archetype}</p>
        <form
          className="create"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            setPlayerName(draft.trim().slice(0, 40));
            setName(draft.trim().slice(0, 40));
          }}
        >
          <input className="input" placeholder="Your name" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} autoFocus aria-label="Your name" />
          <button className="btn btn-primary" disabled={!draft.trim()}>
            Let's go
          </button>
        </form>
      </div>
    );
  }

  const myAsked = (asked.data ?? []).filter((v) => v.askerName !== 'Twin test');

  return (
    <div className="friend">
      <section className="friend-head">
        <div>
          <p className="eyebrow">Talking to</p>
          <h1>{replica.name}'s replica</h1>
          <p className="muted">
            {replica.profile.archetype} · you're <button className="link-btn" onClick={() => setName('')}>{name}</button>
          </p>
        </div>
        {isOwner && (
          <Link className="btn btn-small" to={`/me/${id}`}>
            This is you → dashboard
          </Link>
        )}
      </section>

      <Tabs<Tab>
        value={tab}
        onChange={(t) => {
          setTab(t);
          if (t === 'asked') asked.reload();
        }}
        tabs={[
          { id: 'chat', label: 'Chat' },
          { id: 'game', label: 'Guess the answers' },
          { id: 'asked', label: 'Real vs replica' },
        ]}
      />

      {tab === 'chat' && <Chat replica={replica} askerName={name} onVerifySent={asked.reload} />}

      {tab === 'game' &&
        (isOwner ? (
          <div className="card center muted">You can't guess your own answers 😄 Share the link with friends instead.</div>
        ) : hasPlayed ? (
          <Leaderboard replica={replica} highlightRunId={runId ?? uid} />
        ) : (
          <GuessGame replica={replica} playerName={name} onDone={setRunId} />
        ))}

      {tab === 'asked' && (
        <div className="stack">
          <div className="row between">
            <p className="muted">Questions people sent to the real {replica.name}, and how the replica did.</p>
            <button className="btn btn-small" onClick={asked.reload}>
              Refresh
            </button>
          </div>
          {myAsked.length === 0 ? (
            <div className="card center muted">Nothing yet. Ask the replica something in Chat, then tap “Ask the real one”.</div>
          ) : (
            myAsked.map((v) => <VerifyCard key={v.id} replica={replica} item={v} isOwner={false} onSaved={asked.reload} />)
          )}
        </div>
      )}
    </div>
  );
}
