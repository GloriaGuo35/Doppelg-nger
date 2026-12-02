import type { PersonalityProfile } from '../core/types';

export default function ProfileCard({ name, profile }: { name: string; profile: PersonalityProfile }) {
  return (
    <div className="profile">
      <section className="card profile-hero">
        <p className="eyebrow">{name}'s personality profile</p>
        <h2 className="archetype">{profile.archetype}</h2>
        <p className="lead">{profile.summary}</p>
      </section>

      <section className="card">
        <h3>Traits</h3>
        <div className="traits">
          {profile.traits.map((t) => (
            <div key={t.key} className="trait">
              <div className="trait-head">
                <span>{t.label}</span>
                <span className="muted">{t.score}</span>
              </div>
              <div className="trait-bar">
                <div className="trait-fill" style={{ width: `${t.score}%` }} />
              </div>
              <div className="trait-ends">
                <span>{t.low}</span>
                <span>{t.high}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <h3>Humor</h3>
          <p>{profile.humorStyle}</p>
          <h3>Decision-making</h3>
          <p>{profile.decisionStyle}</p>
        </section>
        <section className="card">
          <h3>Voice</h3>
          <p className="muted">{profile.speechStyle.tone}</p>
          <ul className="bullets">
            {profile.speechStyle.quirks.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          {profile.speechStyle.samplePhrases.length > 0 && (
            <>
              <h3>Sounds like</h3>
              {profile.speechStyle.samplePhrases.map((p) => (
                <p key={p} className="quote">
                  “{p}”
                </p>
              ))}
            </>
          )}
        </section>
      </div>

      <div className="grid-3">
        <ChipList title="Values" items={profile.values} />
        <ChipList title="Likes" items={profile.likes} tone="good" />
        <ChipList title="Dislikes" items={profile.dislikes} tone="low" />
      </div>
    </div>
  );
}

function ChipList({ title, items, tone }: { title: string; items: string[]; tone?: string }) {
  return (
    <section className="card">
      <h3>{title}</h3>
      <div className="chips">
        {items.length ? items.map((i) => <span key={i} className={`chip ${tone ? `chip-${tone}` : ''}`}>{i}</span>) : <span className="muted">Nothing yet</span>}
      </div>
    </section>
  );
}
