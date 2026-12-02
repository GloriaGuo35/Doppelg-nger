import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Leaderboard from '../components/Leaderboard';
import ProfileCard from '../components/ProfileCard';
import { CopyButton, ErrorBox, Loading, ScoreRing, Tabs } from '../components/bits';
import { rankRuns } from '../core/scoring';
import { shareUrl } from '../lib/identity';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

type Tab = 'results' | 'profile';

export default function Dashboard() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('results');
  const [refresh, setRefresh] = useState(0);

  const base = useAsync(async () => {
    const [replica, uid, runs, truth] = await Promise.all([store.getReplica(id), store.uid(), store.listRuns(id), store.getAnswers(id)]);
    return { replica, uid, runs, truth };
  }, [id]);

  if (base.loading) return <Loading />;
  if (base.error) return <ErrorBox error={base.error} />;
  const { replica, uid, runs, truth } = base.data!;
  if (!replica) return <div className="card center">This game doesn't exist. <Link to="/">Go home</Link></div>;
  if (replica.ownerId !== uid) {
    return (
      <div className="card center">
        This page belongs to {replica.name}. <Link to={`/r/${id}`}>Play their quiz instead →</Link>
      </div>
    );
  }
  if (replica.status !== 'ready' || !replica.profile) {
    return (
      <div className="card center">
        Finish your questions first.{' '}
        <Link className="btn btn-primary" to={`/build/${id}`}>
          Continue
        </Link>
      </div>
    );
  }

  const ranked = truth ? rankRuns(runs, truth) : [];
  const ai = ranked.find((r) => r.run.isAI);
  const friends = ranked.filter((r) => !r.run.isAI);
  const avg = friends.length ? Math.round(friends.reduce((s, r) => s + r.percent, 0) / friends.length) : null;
  const link = shareUrl(id);

  async function remove() {
    if (!window.confirm(`Delete ${replica!.name}'s game and all results? This can't be undone.`)) return;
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
          <span className="small muted">Send this link to friends. They answer your 25 questions as you.</span>
          <code className="share-link">{link}</code>
          <div className="row">
            <CopyButton text={link} />
            {typeof navigator.share === 'function' && (
              <button className="btn btn-small" onClick={() => navigator.share({ title: 'How well do you know me?', url: link }).catch(() => {})}>
                Share…
              </button>
            )}
            <Link className="btn btn-small" to={`/r/${id}`}>
              Open friend view
            </Link>
          </div>
          {store.mode === 'local' && <span className="small muted">Saved in this browser only, so the link works on this device. Add Firebase to share it.</span>}
        </div>
      </section>

      <section className="stats">
        <div className="card stat">
          <ScoreRing value={ai?.percent ?? null} size={72} />
          <div>
            <strong>AI compatibility</strong>
            <div className="muted small">How many answers the AI matched from your profile alone</div>
          </div>
        </div>
        <div className="card stat">
          <ScoreRing value={friends[0]?.percent ?? null} size={72} />
          <div>
            <strong>{friends[0] ? `Best match: ${friends[0].run.playerName}` : 'Best match'}</strong>
            <div className="muted small">{friends.length ? `${friends.length} friend${friends.length === 1 ? '' : 's'} played` : 'Nobody has played yet'}</div>
          </div>
        </div>
        <div className="card stat">
          <ScoreRing value={avg} size={72} />
          <div>
            <strong>Friends' average</strong>
            <div className="muted small">{avg == null ? 'Share your link to find out' : avg > (ai?.percent ?? 0) ? 'Your friends beat the AI' : 'The AI is winning'}</div>
          </div>
        </div>
      </section>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'results', label: 'Results' },
          { id: 'profile', label: 'Personality profile' },
        ]}
      />

      {tab === 'results' && (
        <div className="stack">
          <div className="row between">
            <p className="muted">Everyone who played, ranked by match percentage.</p>
            <button
              className="btn btn-small"
              onClick={() => {
                base.reload();
                setRefresh((n) => n + 1);
              }}
            >
              Refresh
            </button>
          </div>
          <Leaderboard key={refresh} replica={replica} />
        </div>
      )}

      {tab === 'profile' && (
        <div className="stack">
          <ProfileCard name={replica.name} profile={replica.profile} />
          <div className="row">
            <Link className="btn" to={`/build/${id}`}>
              Change my answers
            </Link>
            <button className="btn btn-danger" onClick={remove}>
              Delete game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
