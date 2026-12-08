import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { type ActionResult } from '../../data/empireOperations';
import { COMBAT_CLASSES, TROOP_BY_ID } from '../../data/troops';
import { compositionTotal, emptyComposition, NO_MODS, resolveBattle, rngForBattle, type ArmyComposition } from '../../data/combat';
import { admitCasualties } from '../../data/armyTick';
import { researchTargetTotal } from '../../data/militaryResearch';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../../data/transportation';
import { clampMetric, districtOwnedCount, newDistrictState, type DistrictId } from '../../data/livingDistricts';
import { districtProjectCost } from './livingDistrictsSlice';
import { CONTROL_SITES, CONTROL_RIVALS, CONVOY_ROUTES, CONTROL_STOCK_CAP, newControlRival, siteRule, siteQualified, siteWorldWins,
  validControlForce, advanceControlSite, convoyRisk, rivalMoveDelay, type ControlSite, type ControlConvoy, type ControlRival,
  type ControlRivalId, type ControlReport, type ConvoyRoute, type RivalResponse, type ControlIntel } from '../../data/controlNetwork';

export interface ControlNetworkSlice {
  controlSites: Partial<Record<DistrictId, ControlSite>>;
  controlConvoys: ControlConvoy[]; controlRivals: Record<ControlRivalId, ControlRival>;
  controlIntel: ControlIntel | null; controlReports: ControlReport[]; controlSeq: number; lastControlTickAt: number;
  claimControlSite: (districtId: DistrictId, force: ArmyComposition) => ActionResult;
  releaseControlSite: (districtId: DistrictId) => ActionResult;
  dispatchControlConvoy: (districtId: DistrictId, fleetId: string, cargo: number, route: ConvoyRoute, escort: ArmyComposition) => ActionResult;
  scoutControlRival: (rivalId: ControlRivalId) => ActionResult;
  respondControlRival: (rivalId: ControlRivalId, response: RivalResponse) => ActionResult;
  investControlSupport: (districtId: DistrictId) => ActionResult;
  tickControlNetwork: (now?: number, force?: boolean) => void;
}
const ok: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const available = (s: GameState, force: ArmyComposition) => COMBAT_CLASSES.every(id => force[id] <= (s.troops[id] ?? 0));
function transfer(troops: GameState['troops'], force: ArmyComposition, direction: -1 | 1) {
  const next = { ...troops };
  for (const id of COMBAT_CLASSES) next[id] += force[id] * direction;
  return next;
}
const remember = (rival: ControlRival, text: string) => [text, ...rival.memory].slice(0, 6);
export const createControlNetworkSlice: StateCreator<GameState, [], [], ControlNetworkSlice> = (set, get) => ({
  controlSites: {}, controlConvoys: [], controlRivals: Object.fromEntries(CONTROL_RIVALS.map(r => [r.id, newControlRival()])) as Record<ControlRivalId, ControlRival>,
  controlIntel: null, controlReports: [], controlSeq: 0, lastControlTickAt: 0,

  claimControlSite: (districtId, force) => {
    const rule = siteRule(districtId);
    // One online army: an empty force means "hold it with the World army".
    const worldBacked = validControlForce(force) && compositionTotal(force) === 0;
    if (!rule || !validControlForce(force) || (!worldBacked && compositionTotal(force) < rule.minTroops)) return fail('Assign the minimum combat garrison');
    if (worldBacked && (get().worldArmy?.troops ?? 0) < rule.minTroops) return fail(`Your army needs at least ${rule.minTroops} troops`);
    get().tickArmy(); get().tickControlNetwork(Date.now(), true);
    const s = get(), now = Date.now();
    if (s.controlSites[districtId]) return fail('This site is already controlled');
    if (!districtOwnedCount(s.ownedProperties, districtId)) return fail('Acquire a property in this district first');
    if (!siteQualified(districtId, s.armyCampaignWins ?? {}, s.worldArmy?.wins ?? 0)) return fail(`Win ${siteWorldWins(districtId)} World battles first`);
    if (!available(s, force)) return fail('These troops are not available at home');
    const cost = districtProjectCost(s, districtId, 'local_partnership');
    if (s.money.lt(cost) || s.influence < 10 || s.supplies < 30) return fail('Control requires the charter fee, 10 influence and 30 supplies');
    const rival = s.controlRivals[rule.rivalId], seq = s.controlSeq + 1;
    set({ money: s.money.subtract(cost), influence: s.influence - 10, supplies: s.supplies - 30,
      troops: transfer(s.troops, force, -1), controlSeq: seq,
      controlSites: { ...s.controlSites, [districtId]: { districtId, stock: 30, support: 65,
        garrison: { ...force }, claimedAt: now, settledAt: now, ...(worldBacked ? { worldBacked: true } : {}) } },
      controlRivals: { ...s.controlRivals, [rule.rivalId]: { ...rival, grudge: clampMetric(rival.grudge + 15),
        nextMoveAt: Math.max(rival.nextMoveAt, now + 10 * 60_000), memory: remember(rival, `You established ${rule.name}.`) } },
      controlReports: [{ id: `control-${seq}`, at: now, title: `${rule.name} secured`,
        detail: worldBacked ? `Held by your army. 30 supplies stocked. ${rule.benefit} while supported and supplied.`
          : `${compositionTotal(force)} troops assigned. 30 supplies stocked. ${rule.benefit} while supported and supplied.`, outcome: 'success' as const }, ...s.controlReports].slice(0, 40) });
    get()._logTx('expense', `${rule.name} charter`, -cost); return ok;
  },

  releaseControlSite: districtId => {
    get().tickArmy(); get().tickControlNetwork(Date.now(), true);
    const s = get(), site = s.controlSites[districtId];
    if (!site) return fail('This site is not controlled');
    const sites = { ...s.controlSites }; delete sites[districtId];
    const rivals = { ...s.controlRivals };
    for (const rule of CONTROL_RIVALS) {
      const rival = rivals[rule.id];
      if (rival.pressure?.districtId === districtId) rivals[rule.id] = { ...rival, pressure: null };
    }
    const seq = s.controlSeq + 1;
    set({ controlSites: sites, controlRivals: rivals, troops: transfer(s.troops, site.garrison, 1),
      supplies: Math.min(s.suppliesCap(), s.supplies + site.stock), controlSeq: seq,
      controlReports: [{ id: `control-${seq}`, at: Date.now(), title: 'Site relinquished',
        detail: `${siteRule(districtId)?.name}: garrison returned. Remaining stock returned up to your supply capacity. Incoming cargo will return home.`, outcome: 'info' as const }, ...s.controlReports].slice(0, 40) });
    return ok;
  },

  dispatchControlConvoy: (districtId, fleetId, cargo, route, escort) => {
    if (!siteRule(districtId) || !Object.prototype.hasOwnProperty.call(CONVOY_ROUTES, route)
      || !Number.isSafeInteger(cargo) || cargo < 10 || cargo > 100 || !validControlForce(escort, 200)) return fail('Invalid convoy order');
    get().tickArmy(); get().tickControlNetwork(Date.now(), true);
    const s = get(), now = Date.now(), rule = siteRule(districtId)!, site = s.controlSites[districtId];
    const fleet = FLEET_CATALOG.find(f => f.id === fleetId), owned = s.ownedFleets[fleetId];
    if (!site || !fleet || !owned?.count || s.seizedFleets.includes(fleetId)) return fail('Choose a controlled site and available fleet');
    if (s.deliveryJobs.some(j => j.fleet === fleetId) || s.venueBookings.some(b => b.fleet === fleetId) || s.fleetUpgradeJobs[fleetId]
      || s.controlConvoys.filter(c => c.fleetId === fleetId).length >= owned.count || s.controlConvoys.length >= 3) return fail('This fleet or convoy slot is already assigned');
    if (!s.activeRoutes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === 'all' || r.fleetCategory === fleet.category); })) return fail('Activate a matching transport route first');
    if (!available(s, escort)) return fail('Escort troops must be available at home');
    if (site.stock + s.controlConvoys.filter(c => c.districtId === districtId).reduce((n, c) => n + c.cargo, 0) + cargo > CONTROL_STOCK_CAP) return fail('Reduce cargo: the depot holds at most 200 supplies, including incoming cargo');
    const path = CONVOY_ROUTES[route], fuel = path.fuel + Math.ceil(cargo * 0.2);
    const kit = Math.ceil(COMBAT_CLASSES.reduce((n, id) => n + escort[id] * TROOP_BY_ID[id].upkeepSuppliesPerSec * path.seconds, 0));
    if (s.supplies < cargo + kit || s.fuelReserve < fuel) return fail('Not enough supplies for cargo and escort rations, or not enough fuel');
    const seq = s.controlSeq + 1, id = `convoy-${seq}`, rival = s.controlRivals[rule.rivalId];
    const risk = convoyRisk(route, rival, now, owned.level);
    const job: ControlConvoy = { id, districtId, fleetId, route, cargo, fuel, startedAt: now,
      arrivesAt: now + path.seconds * 1000, risk, ambushed: rngForBattle(`${id}:${districtId}:${now}`)() < risk,
      escort: { ...escort }, mods: { ...s.ownSideMods(false) }, commanders: [...s.activeHeroIds] };
    set({ supplies: s.supplies - cargo - kit, fuelReserve: s.fuelReserve - fuel,
      troops: transfer(s.troops, escort, -1), controlConvoys: [...s.controlConvoys, job], controlSeq: seq });
    return ok;
  },

  investControlSupport: districtId => {
    get().tickControlNetwork(Date.now(), true);
    const s = get(), site = s.controlSites[districtId], district = s.livingDistricts[districtId] ?? newDistrictState();
    if (!site) return fail('Secure the site first');
    if (site.support >= 85) return fail('Local support is already strong');
    const cost = districtProjectCost(s, districtId, 'workforce_program');
    if (s.money.lt(cost) || s.influence < 5) return fail('Not enough cash or influence for the community agreement');
    set({ money: s.money.subtract(cost), influence: s.influence - 5,
      controlSites: { ...s.controlSites, [districtId]: { ...site, support: clampMetric(site.support + 10) } },
      livingDistricts: { ...s.livingDistricts, [districtId]: { ...district,
        morale: clampMetric(district.morale + 5), reputation: clampMetric(district.reputation + 5) } } });
    get()._logTx('expense', 'Site community agreement', -cost); return ok;
  },

  scoutControlRival: rivalId => {
    if (!CONTROL_RIVALS.some(r => r.id === rivalId)) return fail('Unknown organization');
    get().tickArmy(); get().tickControlNetwork(Date.now(), true);
    const s = get(), now = Date.now();
    if (s.controlIntel) return fail('Your intelligence team is already assigned');
    if (s.controlRivals[rivalId].intelUntil > now) return fail('The current dossier is still fresh');
    // One online army: a home Operative goes if there is one; otherwise the World army's scouts do the job.
    const homeSpy = (s.troops.spy ?? 0) >= 1;
    if ((!homeSpy && (s.worldArmy?.troops ?? 0) < 1) || s.supplies < 5) return fail('You need an army and 5 supplies');
    set({ troops: homeSpy ? { ...s.troops, spy: s.troops.spy - 1 } : s.troops, supplies: s.supplies - 5,
      controlIntel: { rivalId, startedAt: now, returnsAt: now + 60_000 } }); return ok;
  },

  respondControlRival: (rivalId, response) => {
    if (!CONTROL_RIVALS.some(r => r.id === rivalId) || !['patrol', 'negotiate', 'concede'].includes(response)) return fail('Invalid response');
    get().tickControlNetwork(Date.now(), true);
    const s = get(), now = Date.now(), rival = s.controlRivals[rivalId], p = rival.pressure;
    if (!p || p.deadlineAt <= now) return fail('This response window has closed');
    const site = s.controlSites[p.districtId];
    if (!site) return fail('This site is no longer controlled');
    if (response === 'patrol' && (site.stock < 20 || s.influence < 5)) return fail('A patrol requires 20 local supplies and 5 influence');
    if (response === 'negotiate' && s.influence < 15) return fail('A 15-minute truce requires 15 influence');
    const next = { ...rival, pressure: null, nextMoveAt: now + rivalMoveDelay(rival),
      grudge: clampMetric(rival.grudge + (response === 'patrol' ? 8 : -10)),
      respect: clampMetric(rival.respect + (response === 'patrol' ? 10 : response === 'concede' ? -5 : 3)),
      truceUntil: response === 'negotiate' ? now + 15 * 60_000 : rival.truceUntil,
      memory: remember(rival, `${response === 'patrol' ? 'Your patrol repelled our pressure' : response === 'negotiate' ? 'We agreed to a temporary truce' : 'You conceded access'} at ${siteRule(p.districtId)?.name}.`) };
    next.nextMoveAt = now + rivalMoveDelay(next);
    const seq = s.controlSeq + 1;
    set({ influence: s.influence - (response === 'patrol' ? 5 : response === 'negotiate' ? 15 : 0),
      controlSeq: seq, controlRivals: { ...s.controlRivals, [rivalId]: next },
      controlSites: { ...s.controlSites, [p.districtId]: { ...site,
        stock: Math.max(0, site.stock - (response === 'patrol' ? 20 : response === 'concede' ? 15 : 0)),
        support: clampMetric(site.support + (response === 'patrol' ? 4 : response === 'concede' ? -5 : 2)) } },
      controlReports: [{ id: `control-${seq}`, at: now, title: `${CONTROL_RIVALS.find(r => r.id === rivalId)!.name}: ${response}`,
        detail: response === 'negotiate' ? 'A 15-minute truce reduces route risk and prevents new pressure.'
          : response === 'patrol' ? 'Pressure repelled. Respect rose, but the organization remembers the confrontation.' : 'Access conceded. Local supplies and support decreased; hostility eased.',
        outcome: (response === 'concede' ? 'warning' : 'success') as ControlReport['outcome'] }, ...s.controlReports].slice(0, 40) });
    return ok;
  },

  tickControlNetwork: (now = Date.now(), force = false) => {
    const original = get();
    if (!Number.isFinite(now) || now < original.lastControlTickAt) return;
    const due = original.controlConvoys.some(c => c.arrivesAt <= now) || !!original.controlIntel && original.controlIntel.returnsAt <= now
      || Object.values(original.controlRivals).some(r => r.pressure && r.pressure.deadlineAt <= now);
    if (!force && !due && now - original.lastControlTickAt < 30_000) return;
    if (!Object.keys(original.controlSites).length && !original.controlConvoys.length && !original.controlIntel) return;
    // Settle the home army before any reserved force rejoins it.
    original.tickArmy();
    const s = get(), sites = { ...s.controlSites }, rivals = { ...s.controlRivals };
    let troops = { ...s.troops }, hospital = { ...s.hospital }, supplies = s.supplies, seq = s.controlSeq;
    let intel = s.controlIntel, lost = 0, won = 0, defeated = 0;
    const reports: ControlReport[] = [], battles = [...s.battleReports], heroXp = { ...s.heroXp };
    const report = (at: number, title: string, detail: string, outcome: ControlReport['outcome']) => {
      reports.push({ id: `control-${++seq}`, at, title, detail, outcome });
    };
    const settleSite = (id: DistrictId, at: number) => {
      if (sites[id]) sites[id] = advanceControlSite(sites[id]!, s.livingDistricts[id], at);
    };
    const convoys = s.controlConvoys.filter(c => c.arrivesAt > now);
    const events = [
      ...s.controlConvoys.filter(c => c.arrivesAt <= now).map(c => ({ at: c.arrivesAt, convoy: c, rivalId: null })),
      ...CONTROL_RIVALS.filter(r => rivals[r.id].pressure && rivals[r.id].pressure!.deadlineAt <= now)
        .map(r => ({ at: rivals[r.id].pressure!.deadlineAt, convoy: null, rivalId: r.id })),
    ].sort((a, b) => a.at - b.at);
    for (const event of events) {
      if (event.rivalId) {
        const rival = rivals[event.rivalId], pressure = rival.pressure!;
        settleSite(pressure.districtId, pressure.deadlineAt);
        const site = sites[pressure.districtId];
        if (site) {
          sites[pressure.districtId] = { ...site, stock: Math.max(0, site.stock - 20), support: clampMetric(site.support - 5) };
          report(pressure.deadlineAt, `${CONTROL_RIVALS.find(r => r.id === event.rivalId)!.name}: pressure went unanswered`,
            'Up to 20 local supplies lost; support -5. No properties or garrison troops were removed.', 'warning');
        }
        rivals[event.rivalId] = { ...rival, pressure: null, nextMoveAt: now + rivalMoveDelay(rival),
          memory: remember(rival, 'Our pressure went unanswered.') };
        continue;
      }
      const c = event.convoy!;
      settleSite(c.districtId, c.arrivesAt);
      let delivered = c.cargo, survivors = c.escort, casualties = 0;
      if (c.ambushed && compositionTotal(c.escort) > 0) {
        const tier = CONTROL_SITES.findIndex(r => r.districtId === c.districtId) + 1;
        const enemy = { ...emptyComposition(), infantry: tier * 8, raider: tier * 3 };
        const battle = resolveBattle(c.escort, c.mods, enemy, NO_MODS, rngForBattle(`${c.id}:escort`));
        survivors = battle.attackerSurvivors; casualties = compositionTotal(battle.attackerLosses);
        const admission = admitCasualties({ losses: battle.attackerLosses, hospitalLevel: s.hospitalLevel,
          freeBeds: Math.max(0, s.hospitalCapacity() - compositionTotal(hospital) - s.activeHealing.reduce((n, b) => n + b.count, 0)),
          triageBonus: researchTargetTotal(s.militaryResearchLevels, 'survival'),
          evacChance: researchTargetTotal(s.militaryResearchLevels, 'evacChance') }, rngForBattle(`${c.id}:medical`));
        for (const id of COMBAT_CLASSES) hospital[id] += admission.wounded[id];
        const victory = battle.outcome === 'attacker_win';
        won += Number(victory); defeated += Number(!victory);
        delivered = victory ? c.cargo : Math.floor(c.cargo * 0.65);
        if (victory) for (const id of c.commanders) if (s.ownedHeroes[id]) heroXp[id] = (heroXp[id] ?? 0) + 10;
        battles.unshift({ id: `${c.id}-battle`, kind: 'attack', t: c.arrivesAt, read: false,
          targetName: `${siteRule(c.districtId)?.name} convoy`, victory, amount: 0,
          ownLosses: battle.attackerLosses, enemyLosses: battle.defenderLosses,
          ownSurvivors: survivors, enemySurvivors: battle.defenderSurvivors,
          wounded: compositionTotal(admission.wounded), bledOut: admission.bledOut,
          summary: victory ? 'Escort repelled the interception; cargo protected.' : 'Escort overwhelmed; part of the cargo was lost.',
          events: battle.rounds.flatMap(r => r.events), briefing: { stance: 'balanced', commanders: c.commanders,
            supplies: c.cargo, ownMods: c.mods, enemyMods: NO_MODS, rounds: battle.rounds } });
        lost += casualties;
      } else if (c.ambushed) delivered = Math.floor(c.cargo * 0.65);
      troops = transfer(troops, survivors, 1);
      const site = sites[c.districtId];
      if (site) sites[c.districtId] = { ...site, stock: Math.min(CONTROL_STOCK_CAP, site.stock + delivered) };
      else supplies = Math.min(s.suppliesCap(), supplies + delivered);
      report(c.arrivesAt, c.ambushed ? 'Convoy encountered interception' : 'Supply convoy arrived',
        `${delivered}/${c.cargo} supplies ${site ? 'delivered' : 'returned home'}. ${c.cargo - delivered} lost; ${casualties} escort casualties. ${c.fuel} fuel used.`, delivered === c.cargo ? 'success' : 'warning');
    }
    if (intel && intel.returnsAt <= now) {
      const rival = rivals[intel.rivalId];
      rivals[intel.rivalId] = { ...rival, intelUntil: intel.returnsAt + 15 * 60_000 };
      troops.spy += 1;
      report(intel.returnsAt, 'Organization dossier ready', `${CONTROL_RIVALS.find(r => r.id === intel!.rivalId)?.name}: route risk reduced for 15 minutes. The Operative returned.`, 'success');
      intel = null;
    }
    for (const rule of CONTROL_RIVALS) {
      let rival = { ...rivals[rule.id] };
      if (!rival.pressure && rival.truceUntil <= now && rival.nextMoveAt <= now) {
        const target = CONTROL_SITES.filter(site => site.rivalId === rule.id && sites[site.districtId])
          .sort((a, b) => sites[a.districtId]!.support - sites[b.districtId]!.support)[0];
        if (target) {
          rival = { ...rival, pressure: { districtId: target.districtId, openedAt: now, deadlineAt: now + 5 * 60_000 },
            nextMoveAt: now + rivalMoveDelay(rival) };
          report(now, `${rule.name}: new pressure`, `${target.name}. ${rule.warning} You have five minutes to patrol, negotiate or concede.`, 'warning');
        }
      }
      if (rival.pressure && !sites[rival.pressure.districtId]) rival.pressure = null;
      rivals[rule.id] = rival;
    }
    for (const rule of CONTROL_SITES) {
      settleSite(rule.districtId, now);
      const before = s.controlSites[rule.districtId], after = sites[rule.districtId];
      if (before && after && before.stock > 0 && after.stock <= 0) report(now, `${rule.name}: stock depleted`, 'Site benefits paused. The garrison remains safe; send a convoy or recall it.', 'warning');
    }
    set({ controlSites: sites, controlRivals: rivals, controlConvoys: convoys, controlIntel: intel,
      controlReports: [...reports.reverse(), ...s.controlReports].sort((a, b) => b.at - a.at).slice(0, 40),
      controlSeq: seq, lastControlTickAt: now, troops, hospital, supplies, heroXp,
      troopsLostTotal: s.troopsLostTotal + lost, battleReports: battles.sort((a, b) => b.t - a.t).slice(0, 30),
      totalBattlesWon: s.totalBattlesWon + won, totalBattlesLost: s.totalBattlesLost + defeated });
  },
});
