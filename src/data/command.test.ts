import { buildCommandBoard, needsAttention, type CommandSnapshot } from './command';

const NOW = 1_000_000;
const base: CommandSnapshot = {
  now: NOW,
  researchActive: false, researchEndsAt: 0, researchDoneCount: 0,
  milResearchActive: false, milResearchEndsAt: 0,
  trainingBusy: 0, trainingSlots: 0, woundedCount: 0, hospitalCapacity: 0, armyUnlocked: false,
  contractsActive: 0, contractSlots: 3, venturesActive: 0, ventureSlots: 3, operationsActive: 0,
  fleetCount: 0, routesActive: 0,
  crimeUnlocked: false, crimeEnergy: 0, crimeMaxEnergy: 100, bustUntil: 0, trainingCrimeActive: false,
  taxBill: 0, taxDueAt: 0, auditActive: false,
  propertyCount: 0, propertiesWithoutManager: 0,
};
const snap = (o: Partial<CommandSnapshot> = {}): CommandSnapshot => ({ ...base, ...o });
const ids = (s: CommandSnapshot) => buildCommandBoard(s).map(r => r.id);
const row = (s: CommandSnapshot, id: string) => buildCommandBoard(s).find(r => r.id === id)!;

describe('idle detection', () => {
  // The whole reason this board exists: idle capacity is invisible otherwise.
  it('flags an empty research lab as idle, not ok', () => {
    expect(row(snap(), 'research').state).toBe('idle');
  });

  it('flags a lab with a running project as active', () => {
    const r = row(snap({ researchActive: true, researchEndsAt: NOW + 600_000 }), 'research');
    expect(r.state).toBe('active');
    expect(r.status).toMatch(/10m/);
  });

  it('flags idle fleet when vehicles exist but no route runs', () => {
    const r = row(snap({ fleetCount: 12, routesActive: 0 }), 'routes');
    expect(r.state).toBe('idle');
    expect(r.status).toMatch(/12 vehicles idle/);
  });

  it('hides transport entirely before any vehicle is owned', () => {
    expect(ids(snap())).not.toContain('routes');
  });

  it('flags full crime energy as idle — it is capped and wasting', () => {
    expect(row(snap({ crimeUnlocked: true, crimeEnergy: 100, crimeMaxEnergy: 100 }), 'crime').state)
      .toBe('idle');
    expect(row(snap({ crimeUnlocked: true, crimeEnergy: 40, crimeMaxEnergy: 100 }), 'crime').state)
      .toBe('active');
  });
});

describe('gating', () => {
  it('hides every army row until the army is unlocked', () => {
    const locked = ids(snap({ woundedCount: 5, hospitalCapacity: 10 }));
    expect(locked).not.toContain('barracks');
    expect(locked).not.toContain('milresearch');
    expect(locked).not.toContain('hospital');
  });

  it('shows army rows once unlocked', () => {
    const open = ids(snap({ armyUnlocked: true, trainingSlots: 2 }));
    expect(open).toContain('barracks');
    expect(open).toContain('milresearch');
  });

  it('hides crime rows until crime is unlocked', () => {
    expect(ids(snap())).not.toContain('crime');
    expect(ids(snap({ crimeUnlocked: true }))).toContain('crime');
  });
});

describe('urgency', () => {
  it('calls a full hospital bad — further casualties are lost outright', () => {
    expect(row(snap({ armyUnlocked: true, woundedCount: 10, hospitalCapacity: 10 }), 'hospital').state)
      .toBe('bad');
    expect(row(snap({ armyUnlocked: true, woundedCount: 3, hospitalCapacity: 10 }), 'hospital').state)
      .toBe('warn');
  });

  it('escalates an overdue tax bill above a pending one', () => {
    expect(row(snap({ taxBill: 500, taxDueAt: NOW + 60_000 }), 'tax').state).toBe('warn');
    expect(row(snap({ taxBill: 500, taxDueAt: NOW - 1 }), 'tax').state).toBe('bad');
  });

  it('replaces the tax row with the audit once one is running', () => {
    const s = snap({ taxBill: 500, auditActive: true });
    expect(ids(s)).toContain('audit');
    expect(ids(s)).not.toContain('tax');
  });

  it('shows being busted instead of energy', () => {
    const s = snap({ crimeUnlocked: true, bustUntil: NOW + 300_000 });
    expect(row(s, 'crime').state).toBe('bad');
    expect(row(s, 'crime').status).toMatch(/5m/);
  });

  it('surfaces unmanaged properties, the cheapest untaken upgrade', () => {
    expect(ids(snap())).not.toContain('managers');
    expect(row(snap({ propertyCount: 10, propertiesWithoutManager: 4 }), 'managers').state).toBe('warn');
  });
});

describe('needsAttention', () => {
  it('drops healthy rows and sorts most urgent first', () => {
    const rows = buildCommandBoard(snap({
      armyUnlocked: true, trainingSlots: 2, trainingBusy: 2,
      researchActive: true, researchEndsAt: NOW + 1000,
      woundedCount: 10, hospitalCapacity: 10,
      propertyCount: 5, propertiesWithoutManager: 2,
    }));
    const out = needsAttention(rows);
    expect(out.every(r => r.state !== 'active')).toBe(true);
    expect(out[0].state).toBe('bad');
    const rank = { bad: 0, warn: 1, idle: 2 } as Record<string, number>;
    for (let i = 1; i < out.length; i++) {
      expect(rank[out[i].state]).toBeGreaterThanOrEqual(rank[out[i - 1].state]);
    }
  });

  it('is empty when everything is running', () => {
    const rows = buildCommandBoard(snap({
      researchActive: true, researchEndsAt: NOW + 1000,
      contractsActive: 3, contractSlots: 3,
      venturesActive: 3, ventureSlots: 3,
      operationsActive: 1,
    }));
    expect(needsAttention(rows)).toEqual([]);
  });
});

describe('robustness', () => {
  it('every row names where to act', () => {
    const rows = buildCommandBoard(snap({
      armyUnlocked: true, crimeUnlocked: true, fleetCount: 5,
      trainingSlots: 2, woundedCount: 1, hospitalCapacity: 4,
      taxBill: 100, propertyCount: 3, propertiesWithoutManager: 1,
    }));
    for (const r of rows) {
      expect(r.hint.length).toBeGreaterThan(0);
      expect(r.status.length).toBeGreaterThan(0);
    }
  });

  it('keeps every fill inside 0..1 for garbage input', () => {
    const rows = buildCommandBoard(snap({
      armyUnlocked: true, trainingBusy: 99, trainingSlots: 2,
      crimeUnlocked: true, crimeEnergy: 1e9, crimeMaxEnergy: 100,
      woundedCount: 1e9, hospitalCapacity: 1,
    }));
    for (const r of rows) {
      if (r.fill != null) {
        expect(r.fill).toBeGreaterThanOrEqual(0);
        expect(r.fill).toBeLessThanOrEqual(1);
      }
    }
  });

  it('survives an empty snapshot without throwing', () => {
    expect(() => buildCommandBoard({} as CommandSnapshot)).not.toThrow();
  });
});
