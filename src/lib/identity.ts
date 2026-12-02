const NAME_KEY = 'doppelganger:name';

/** The name a friend plays under, remembered in this browser. */
export function getPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setPlayerName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

export function shareUrl(replicaId: string): string {
  return `${window.location.origin}/r/${replicaId}`;
}
