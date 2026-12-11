/**
 * What to show a player for a caught error. Network failures surface from
 * fetch as engine strings ("TypeError: Failed to fetch", "Network request
 * failed"), which read as a crash; they get one plain sentence instead. Any
 * other error keeps its own message, which the server writes for players.
 */
export const OFFLINE_MESSAGE = "Can't reach the server. Check your connection and try again.";

// Only the engine strings: messages the app writes itself (e.g. "World connection
// timed out. You can safely retry…") are already meant for players.
const NETWORK = /^(typeerror: )?(failed to fetch|network request failed|fetch failed|load failed)$|networkerror when attempting/i;

export function userMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError' || NETWORK.test(error.message)) return OFFLINE_MESSAGE;
    return error.message || fallback;
  }
  return fallback;
}
