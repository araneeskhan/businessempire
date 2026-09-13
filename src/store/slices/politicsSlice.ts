import type { StateCreator } from 'zustand';
import {
  CANDIDATE_PAIRS, LEGISLATIVE_BILLS, ELECTION_CYCLE_MS,
  PAC_WAIVERS, SCANDAL_COOLDOWN_MS, EXPOSURE_TICK_RATE,
  type CandidateDef, type LegislativeBillDef,
} from '../../data/politics';
import type { GameState } from '../types';
import { fireMoment } from '../../utils/fireMoment';

export interface ActiveElection {
  candidateA: CandidateDef;
  candidateB: CandidateDef;
  endsAt: number;
  playerDonationsA: number;
  playerDonationsB: number;
}

export interface EnactedBill {
  billId: string;
  expiresAt: number;
}

export interface ElectionResult {
  winnerId: string;
  winnerName: string;
  billTitle: string;
  backedByPlayer: boolean;
  timestamp: number;
}

export interface PoliticsSlice {
  activeElection: ActiveElection;
  enactedBills: EnactedBill[];
  lastElectionResult: ElectionResult | null;
  
  politicalCapital: number;
  exposure: number;
  activeWaivers: string[];
  ownedWaivers: string[];
  scandalCooldownEnd: number | null;
  politicalFaction: 'reform' | 'establishment' | null;

  donateToCandidate: (candidateId: string, amount: number) => boolean;
  tickPolitics: () => void;
  getActiveBillBuffs: () => {
    taxCutPct: number;
    defensePayoutMultiplier: number;
    transportDiscount: number;
    suspicionReduction: number;
  };
  
  unlockWaiver: (id: string) => boolean;
  toggleWaiver: (id: string) => void;
  setPoliticalFaction: (faction: 'reform' | 'establishment') => void;
  triggerScandal: () => void;
}

function generateNewElection(endsAt?: number): ActiveElection {
  const pair = CANDIDATE_PAIRS[Math.floor(Math.random() * CANDIDATE_PAIRS.length)];
  return {
    candidateA: pair[0],
    candidateB: pair[1],
    endsAt: endsAt ?? (Date.now() + ELECTION_CYCLE_MS),
    playerDonationsA: 0,
    playerDonationsB: 0,
  };
}

export const createPoliticsSlice: StateCreator<GameState, [], [], PoliticsSlice> = (set, get) => ({
  activeElection: generateNewElection(),
  enactedBills: [],
  lastElectionResult: null,
  
  politicalCapital: 0,
  exposure: 0,
  activeWaivers: [],
  ownedWaivers: [],
  scandalCooldownEnd: null,
  politicalFaction: null,

  donateToCandidate: (candidateId: string, amount: number) => {
    const s = get();
    const cloutPerks = s.getCloutPerks ? s.getCloutPerks() : { pacDonationDiscountPct: 0, takeoverDiscountPct: 0 };
    const cost = Math.max(1, Math.floor(amount * (1 - (cloutPerks.pacDonationDiscountPct || 0))));
    if (amount <= 0 || s.money.lt(cost)) return false;
    const el = s.activeElection;
    if (!el || Date.now() >= el.endsAt) return false;

    const isA = el.candidateA.id === candidateId;
    const isB = el.candidateB.id === candidateId;
    if (!isA && !isB) return false;

    set(state => ({
      money: state.money.subtract(cost),
      activeElection: {
        ...state.activeElection,
        playerDonationsA: isA ? state.activeElection.playerDonationsA + amount : state.activeElection.playerDonationsA,
        playerDonationsB: isB ? state.activeElection.playerDonationsB + amount : state.activeElection.playerDonationsB,
      },
    }));

    s._logTx?.('political_donation', `Campaign contribution to ${isA ? el.candidateA.name : el.candidateB.name}`, -cost);
    return true;
  },

  tickPolitics: () => {
    const s = get();
    const now = Date.now();
    
    // --- Political Capital & Exposure Tick ---
    let newCap = (s.politicalCapital || 0) + 150; // Base generation (5/sec = 150 per 30s)
    let newWaivers = s.activeWaivers || [];
    let newExposure = s.exposure || 0;
    
    if (newWaivers.length > 0) {
      let totalUpkeepHr = 0;
      for (const wId of newWaivers) {
        const w = PAC_WAIVERS.find(x => x.id === wId);
        if (w) totalUpkeepHr += w.upkeepCap;
      }
      const upkeepPer30s = totalUpkeepHr / 120;
      newCap -= upkeepPer30s;
      
      if (newCap <= 0) {
        newCap = 0;
        newWaivers = []; // Suspend all
      }
    }
    
    // Exposure
    const hasSec = newWaivers.includes('sec_shield');
    const hasAudit = newWaivers.includes('audit_exemption');
    if (hasSec && hasAudit) {
      newExposure = Math.min(100, newExposure + (EXPOSURE_TICK_RATE / 120));
    } else {
      newExposure = Math.max(0, newExposure - (10 / 120));
    }
    
    if (newExposure >= 100) {
      set({ exposure: 100 });
      get().triggerScandal();
      return; // Stop here, triggerScandal clears waivers
    }
    
    set({ politicalCapital: newCap, activeWaivers: newWaivers, exposure: newExposure });
    
    // --- Election Tick ---
    let el = s.activeElection;
    let bills = s.enactedBills || [];

    // Filter out expired bills
    const activeBills = bills.filter(b => b.expiresAt > now);
    let billsChanged = activeBills.length !== bills.length;

    // Resolve election if ended
    if (el && now >= el.endsAt) {
      const donA = el.playerDonationsA || 0;
      const donB = el.playerDonationsB || 0;

      // Base 50% probability, shifted by donations
      let probA = 0.5;
      if (donA > 0 || donB > 0) {
        const total = donA + donB;
        probA = 0.5 + (donA / total - 0.5) * 0.7; // Max shift ±35%
      }

      const roll = Math.random();
      const aWon = roll < probA;
      const winner = aWon ? el.candidateA : el.candidateB;
      const playerBacked = (aWon && donA > donB) || (!aWon && donB > donA);
      const billDef = LEGISLATIVE_BILLS[winner.promisedBillId];

      const result: ElectionResult = {
        winnerId: winner.id,
        winnerName: winner.name,
        billTitle: billDef?.title ?? 'Special Resolution',
        backedByPlayer: playerBacked,
        timestamp: now,
      };

      // Enact winner's bill
      let updatedBills = [...activeBills];
      if (billDef) {
        updatedBills = [
          ...updatedBills.filter(b => b.billId !== billDef.id),
          { billId: billDef.id, expiresAt: now + billDef.durationMs },
        ];
      }

      // Adjust Gov Trust slightly
      const trustChange = playerBacked ? 5 : (donA > 0 || donB > 0 ? -3 : 0);
      const newTrust = Math.max(0, Math.min(100, (s.govTrust || 50) + trustChange));

      set({
        activeElection: generateNewElection(now + ELECTION_CYCLE_MS),
        enactedBills: updatedBills,
        lastElectionResult: result,
        govTrust: newTrust,
      });
      return;
    }

    if (billsChanged) {
      set({ enactedBills: activeBills });
    }
  },

  getActiveBillBuffs: () => {
    const s = get();
    const now = Date.now();
    const bills = s.enactedBills || [];
    let taxCutPct = 0;
    let defensePayoutMultiplier = 1;
    let transportDiscount = 0;
    let suspicionReduction = 0;

    for (const b of bills) {
      if (b.expiresAt <= now) continue;
      const def = LEGISLATIVE_BILLS[b.billId];
      if (!def) continue;

      if (def.taxCutPct) taxCutPct = Math.max(taxCutPct, def.taxCutPct);
      if (def.defensePayoutMultiplier) defensePayoutMultiplier = Math.max(defensePayoutMultiplier, def.defensePayoutMultiplier);
      if (def.transportRouteDiscount) transportDiscount = Math.max(transportDiscount, def.transportRouteDiscount);
      if (def.suspicionReductionPct) suspicionReduction = Math.max(suspicionReduction, def.suspicionReductionPct);
    }

    return { taxCutPct, defensePayoutMultiplier, transportDiscount, suspicionReduction };
  },

  unlockWaiver: (id: string) => {
    const s = get();
    if ((s.ownedWaivers || []).includes(id)) return false;
    const def = PAC_WAIVERS.find(w => w.id === id);
    if (!def) return false;
    if (s.money.lt(def.unlockCost)) return false;
    
    set({
      money: s.money.subtract(def.unlockCost),
      ownedWaivers: [...(s.ownedWaivers || []), id]
    });
    s._logTx?.('lobbying', `Unlocked Waiver: ${def.title}`, -def.unlockCost);
    return true;
  },

  toggleWaiver: (id: string) => {
    const s = get();
    if (s.scandalCooldownEnd && Date.now() < s.scandalCooldownEnd) return;
    
    const active = (s.activeWaivers || []).includes(id);
    if (active) {
      set({ activeWaivers: (s.activeWaivers || []).filter(w => w !== id) });
    } else {
      const waiver = PAC_WAIVERS.find(w => w.id === id);
      if (waiver && waiver.faction !== 'neutral' && s.politicalFaction !== null && s.politicalFaction !== waiver.faction) {
        return; // Wrong faction
      }
      if ((s.politicalCapital || 0) <= 0) return; // Need capital to start
      
      set({ activeWaivers: [...(s.activeWaivers || []), id] });
    }
  },
  
  setPoliticalFaction: (faction: 'reform' | 'establishment') => {
    const s = get();
    if (s.politicalFaction === faction) return;
    
    set({
      politicalFaction: faction,
      politicalCapital: Math.max(0, (s.politicalCapital || 0) - 500),
      activeWaivers: (s.activeWaivers || []).filter(wId => {
        const w = PAC_WAIVERS.find(x => x.id === wId);
        return !w || w.faction === 'neutral' || w.faction === faction;
      })
    });
  },
  
  triggerScandal: () => {
    set(s => ({
      activeWaivers: [],
      scandalCooldownEnd: Date.now() + SCANDAL_COOLDOWN_MS,
      exposure: 0,
      heat: 100, // Heat spikes on scandal
    }));
    fireMoment({ variant: 'error', title: 'Scandal Exposé!', subtitle: 'All waivers suspended for 2 hours.' });
  },
});
