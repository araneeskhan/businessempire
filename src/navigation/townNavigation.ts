/** Keep the dashboard's internal page from leaking into the next visit. */
export function resetTownOnBlur(navigation: { addListener: (event: 'blur', callback: () => void) => () => void; setParams: (params: {view:'town'}) => void }) {
  return navigation.addListener('blur', () => navigation.setParams({ view: 'town' }));
}

export function isDirectTownEntry(active: string, townEntry?: string): boolean {
  return !!townEntry && active === townEntry;
}
