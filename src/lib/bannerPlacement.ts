export const BANNER_PLACEMENTS = [
  'transportOverview', 'transportRegions', 'warehouse',
  'portfolioGoals', 'portfolioStats', 'portfolioLedger', 'portfolioAchievements',
  'hqEconomy', 'hqAdvisors', 'hqResearch', 'hqLegacy',
] as const;
export type BannerPlacement = typeof BANNER_PLACEMENTS[number];
export const BANNER_DOCK_HEIGHT = 104;

interface BannerRequest { token: symbol; routeKey: string; placement: BannerPlacement }
interface BannerState { requests: readonly BannerRequest[]; blockers: ReadonlyMap<symbol, string | null> }
let state: BannerState = { requests: [], blockers: new Map() };
const listeners = new Set<() => void>();
function publish(next: BannerState) { state = next; listeners.forEach(listener => listener()); }
export function getBannerState() { return state; }
export function subscribeBannerState(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

export function requestBanner(token: symbol, routeKey: string, placement: BannerPlacement): () => void {
  publish({ ...state, requests: [...state.requests.filter(request => request.token !== token), { token, routeKey, placement }] });
  return () => { publish({ ...state, requests: state.requests.filter(request => request.token !== token) }); };
}
export function blockBanners(token: symbol, routeKey: string | null = null): () => void {
  publish({ ...state, blockers: new Map([...state.blockers, [token, routeKey]]) });
  return () => { const blockers = new Map(state.blockers); blockers.delete(token); publish({ ...state, blockers }); };
}

export function bannersBlockedForRoute(snapshot: BannerState, routeKey: string): boolean {
  return [...snapshot.blockers.values()].some(blockedRoute => blockedRoute === null || blockedRoute === routeKey);
}

export function bannerForRoute(snapshot: BannerState, routeKey: string): BannerPlacement | null {
  return snapshot.requests.find(request => request.routeKey === routeKey)?.placement ?? null;
}
export function bannerFitsScreen(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width >= 344 && height >= 600;
}
