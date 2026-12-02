import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Chat from '../components/Chat';
import Leaderboard from '../components/Leaderboard';
import ProfileCard from '../components/ProfileCard';
import TwinTest from '../components/TwinTest';
import { VerifyCard } from '../components/Verify';
import { CopyButton, ErrorBox, Loading, ScoreRing, Tabs } from '../components/bits';
import { rankRuns } from '../core/scoring';
import { shareUrl } from '../lib/identity';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

type Tab = 'test' | 'inbox' | 'leaderboard' | 'profile' | 'chat';

export default function Dashboard() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('test');

  const base = useAsync(async () => {
    const [replica, uid] = await Promise.all([store.getReplica(id), store.uid()]);
    return { replica, uid };
  }, [id]);
  const extra = useAsync(async () => {
    const [verify, runs, truth] = await Promise.all([store.listVerify(id), store.listRuns(id), store.getSecretAnswers(id)]);
    return { verify, runs, truth };
  }, [id]);

  if (base.loading) return <Loading />;
  if (base.error) return <ErrorBox error={base.error} />;
  const { replica, uid } = base.data!;
  if (!replica) return <div className="card center">This replica doesn't exist. <Link to="/">Go home</Link></div>;
  if (replica.ownerId !== uid) {
    return (
      <div className="card center">
        This dashboard belongs to {replica.name}. <Link to={`/r/${id}`}>Chat with their replica instead →</Link>
      </div>
    );
  }
  if (replica.status !== 'ready' || !replica.profile) {
    return (
      <div className="card center">
        Finish the questionnaire first.{' '}
        <Link className="btn btn-primary" to={`/build/${id}`}>
          Continue
        </Link>
      </div>
    );
  }

  const verify = extra.data?.verify ?? [];
  const answered = verify.filter((v) => v.match);
  const pending = verify.filter((v) => !v.realAnswer && v.askerName !== 'Twin test');
  const accuracy = answered.length ? Math.round(answered.reduce((s, v) => s + v.match!.score, 0) / answered.length) : null;
  const ranked = extra.data?.truth ? rankRuns(extra.data.runs, extra.data.truth) : [];
  const ai = ranked.find((r) => r.run.isAI);
  const bestFriend = ranked.find((r) => !r.run.isAI);
  const link = shareUrl(id);

  async function remove() {
    if (!window.confirm(`Delete ${replica!.name}'s replica? This can't be undone.`)) return;
    await store.deleteReplica(id);
    navigate('/');
  }

  return (
    <div className="dashboard">
      <section className="dash-head card">
        <div>
          <p className="eyebrow">Your doppelgänger</p>
          <h1>{replica.name}</h1>
          <p className="muted">{replica.profile.archetype}</p>
        </div>
        <div className="share">
          <span className="small muted">Send this to friends</span>
          <code className="share-link">{link}</code>
          <div className="row">
            <CopyButton text={link} />
            <Link className="btn btn-small" to={`/r/${id}`}>
              Open friend view
            </Link>
          </div>
          {store.mode === 'local' && <span className="small muted">Saved in this browser only, so the link works on this device. Add Firebase to share it.</span>}
        </div>
      </section>

      <section className="stats">
        <div className="card stat">
          <ScoreRing value={accuracy} size={72} />
          <div>
            <strong>Replica accuracy</strong>
            <div className="muted small">{answered.length ? `Average over ${answered.length} checked answer${answered.length > 1 ? 's' : ''}` : 'Run a twin test to measure it'}</div>
          </div>
        </div>
        <div className="card stat">
          <ScoreRing value={ai?.percent ?? null} size={72} />
          <div>
            <strong>Replica's guessing score</strong>
            <div className="muted small">How many of your secret answers it predicted</div>
          </div>
        </div>
        <div className="card stat">
          <ScoreRing value={bestFriend?.percent ?? null} size={72} />
          <div>
            <strong>{bestFriend ? `Best friend: ${bestFriend.run.playerName}` : 'Best friend'}</strong>
            <div className="muted small">{bestFriend ? `Out of ${ranked.length - (ai ? 1 : 0)} friend${ranked.length - (ai ? 1 : 0) === 1 ? '' : 's'} who played` : 'Nobody has played yet'}</div>
          </div>
        </div>
      </section>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'test', label: 'Twin test' },
          { id: 'inbox', label: <>Friends' questions {pending.length > 0 && <span className="badge">{pending.length}</span>}</> },
          { id: 'leaderboard', label: 'Leaderboard' },
          { id: 'profile', label: 'Profile' },
          { id: 'chat', label: 'Chat with yourself' },
        ]}
      />

      {tab === 'test' && (
        <div className="stack">
          <TwinTest replica={replica} onSaved={extra.reload} />
          {answered.filter((v) => v.askerName === 'Twin test').map((v) => (
            <VerifyCard key={v.id} replica={replica} item={v} isOwner onSaved={extra.reload} />
          ))}
        </div>
      )}

      {tab === 'inbox' && (
        <div className="stack">
          <div className="row between">
            <p className="muted">When friends ask your replica something, they can send it here. Answer it for real and see how close the replica got.</p>
            <button className="btn btn-small" onClick={extra.reload}>
              Refresh
            </button>
          </div>
          {verify.filter((v) => v.askerName !== 'Twin test').length === 0 ? (
            <div className="card center muted">No questions yet. Share your link!</div>
          ) : (
            verify
              .filter((v) => v.askerName !== 'Twin test')
              .sort((a, b) => Number(!!a.realAnswer) - Number(!!b.realAnswer) || b.createdAt - a.createdAt)
              .map((v) => <VerifyCard key={v.id} replica={replica} item={v} isOwner onSaved={extra.reload} />)
          )}
        </div>
      )}

      {tab === 'leaderboard' && <Leaderboard replica={replica} />}

      {tab === 'profile' && (
        <div className="stack">
          <ProfileCard name={replica.name} profile={replica.profile} />
          <div className="row">
            <Link className="btn" to={`/build/${id}`}>
              Retake questionnaire
            </Link>
            <button className="btn btn-danger" onClick={remove}>
              Delete replica
            </button>
          </div>
        </div>
      )}

      {tab === 'chat' && <Chat replica={replica} askerName={replica.name} onVerifySent={extra.reload} />}
    </div>
  );
}
