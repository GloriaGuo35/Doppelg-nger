import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import GuessGame from '../components/GuessGame';
import Leaderboard from '../components/Leaderboard';
import ProfileCard from '../components/ProfileCard';
import { ErrorBox, Loading, Tabs } from '../components/bits';
import { getPlayerName, setPlayerName } from '../lib/identity';
import { store } from '../lib/store';
import { useAsync } from '../lib/useAsync';

/** What a friend sees when they open the share link. */
export default function FriendHub() {
  const { id = '' } = useParams();
  const [name, setName] = useState(getPlayerName());
  const [draft, setDraft] = useState(name);
  const [runId, setRunId] = useState();
  const [tab, setTab] = useState('results');

  const base = useAsync(async () => {
    const [replica, uid, playedRun] = await Promise.all([store.getReplica(id), store.uid(), store.playedRunId(id)]);
    return { replica, uid, playedRun };
  }, [id]);

  if (base.loading) return <Loading />;
  if (base.error) return <ErrorBox error={base.error} />;
  const { replica, uid, playedRun } = base.data;
  if (!replica)
    return (
      <div className="card center">
        This game doesn't exist (or the link is wrong). <Link to="/">Make your own →</Link>
      </div>
    );
  if (replica.status !== 'ready' || !replica.profile)
    return <div className="card center">{replica.name}'s game isn't ready yet. Check back soon!</div>;

  const isOwner = replica.ownerId === uid;
  const myRun = runId ?? playedRun ?? undefined;

  if (isOwner) {
    return (
      <div className="card center">
        <h2>This is your own quiz 😄</h2>
        <p className="muted">Send the link to friends instead.</p>
        <Link className="btn btn-primary" to={`/me/${id}`}>
          Go to my results
        </Link>
      </div>
    );
  }

  if (!name) {
    return (
      <div className="card center name-gate">
        <div className="mirror small" aria-hidden>
          <div className="face face-a" />
          <div className="face face-b" />
        </div>
        <h2>How well do you know {replica.name}?</h2>
        <p className="muted">Guess how {replica.name} answered 5 questions, then see your match percentage, and whether you beat the AI.</p>
        <form
          className="create"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            setPlayerName(draft.trim().slice(0, 40));
            setName(draft.trim().slice(0, 40));
          }}
        >
          <input
            className="input"
            placeholder="Your name"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={40}
            autoFocus
            aria-label="Your name"
          />
          <button className="btn btn-primary" disabled={!draft.trim()}>
            Let's go
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="friend">
      <section className="friend-head">
        <div>
          <p className="eyebrow">How well do you know</p>
          <h1>{replica.name}?</h1>
          <p className="muted">
            Playing as{' '}
            <button className="link-btn" onClick={() => setName('')}>
              {name}
            </button>
          </p>
        </div>
      </section>

      {!myRun ? (
        <GuessGame replica={replica} playerName={name} onDone={setRunId} />
      ) : (
        <>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'results', label: 'Your results' },
              { id: 'profile', label: `${replica.name}'s profile` },
            ]}
          />
          {tab === 'results' ? (
            <Leaderboard replica={replica} highlightRunId={myRun} />
          ) : (
            <ProfileCard name={replica.name} profile={replica.profile} />
          )}
          <div className="card center cta">
            <h3>Now make your own</h3>
            <p className="muted">See how well your friends (and the AI) know you.</p>
            <Link className="btn btn-primary" to="/">
              Create my quiz
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
