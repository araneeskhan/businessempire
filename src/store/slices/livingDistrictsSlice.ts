import type { StateCreator } from 'zustand';
import { PROPERTY_CATALOG, getPropertyBaseGrossPerSecond } from '../../data/properties';
import {
  LIVING_DISTRICTS, DISTRICT_PROJECTS, DISTRICT_METRICS, DISTRICT_INCIDENTS, advanceDistrict,
  clampMetric, districtForProperty, districtOwnedCount, districtPressure, newDistrictState,
  type DistrictId, type DistrictMetric, type DistrictProjectId, type DistrictReport, type DistrictResponse, type DistrictState,
} from '../../data/livingDistricts';
import type { GameState } from '../types';
import { controlBenefits } from '../../data/controlNetwork';
import { WORLD_VENUES } from '../../data/worldVenues';
import { cityPlanTargets } from '../../data/cityLife';

export interface LivingDistrictsSlice {
  livingDistricts: Partial<Record<DistrictId, DistrictState>>;
  districtReports: DistrictReport[];
  lastDistrictTickAt: number;
  startDistrictProject: (districtId: DistrictId, projectId: DistrictProjectId) => boolean;
  resolveDistrictIncident: (districtId: DistrictId, response: DistrictResponse) => boolean;
  tickLivingDistricts: (now?: number) => void;
}

export function districtProjectCost(state: Pick<GameState, 'ownedProperties'>, districtId: DistrictId, projectId: DistrictProjectId): number {
  const project = DISTRICT_PROJECTS.find(p => p.id === projectId);
  const district = LIVING_DISTRICTS.find(d => d.id === districtId);
  if (!project || !district) return Infinity;
  let gross = 0;
  for (const tier of district.tiers) {
    const owned = state.ownedProperties[tier];
    const def = PROPERTY_CATALOG.find(p => p.id === tier);
    if (owned?.count && def) gross += getPropertyBaseGrossPerSecond(def, owned.count, owned.upgradeLevel, owned.hasManager);
  }
  return Math.max(100, Math.ceil(gross * project.costSeconds));
}

export function districtIncidentCost(state: Pick<GameState, 'ownedProperties'>, districtId: DistrictId): number {
  return Math.max(50, Math.ceil(districtProjectCost(state, districtId, 'leasing_drive') * 0.65));
}

export const createLivingDistrictsSlice: StateCreator<GameState, [], [], LivingDistrictsSlice> = (set, get) => ({
  livingDistricts: {},
  districtReports: [],
  lastDistrictTickAt: Date.now(),

  startDistrictProject: (districtId, projectId) => {
    const project = DISTRICT_PROJECTS.find(p => p.id === projectId);
    if (!project || !LIVING_DISTRICTS.some(d => d.id === districtId)) return false;
    const state = get();
    const now = Date.now();
    const current = state.livingDistricts[districtId] ?? newDistrictState();
    const cost = districtProjectCost(state, districtId, projectId);
    if (!districtOwnedCount(state.ownedProperties, districtId) || current.activeProject || current.nextProjectAt > now || state.money.lt(cost)) return false;
    set(s => ({
      money: s.money.subtract(cost),
      livingDistricts: {
        ...s.livingDistricts,
        [districtId]: {
          ...current,
          activeProject: { id: projectId, startedAt: now, completesAt: now + project.durationMs },
          nextProjectAt: now + project.durationMs + project.cooldownMs,
        },
      },
    }));
    return true;
  },

  resolveDistrictIncident: (districtId, response) => {
    if (response !== 'fund' && response !== 'triage') return false;
    const state = get();
    const current = state.livingDistricts[districtId];
    const incident = current?.incident;
    const now = Date.now();
    if (!incident || incident.expiresAt <= now || !districtOwnedCount(state.ownedProperties, districtId)) return false;
    const cost = response === 'fund' ? districtIncidentCost(state, districtId) : 0;
    if (state.money.lt(cost)) return false;
    const updated = { ...current, incident: null, nextIncidentAt: now + 15 * 60_000 };
    updated[incident.metric] = clampMetric(updated[incident.metric] + (response === 'fund' ? 12 : 5));
    if (response === 'fund') updated.reputation = clampMetric(updated.reputation + 2);
    else {
      const tradeoff = incident.metric === 'morale' ? 'reputation' : 'morale';
      updated[tradeoff] = clampMetric(updated[tradeoff] - 5);
    }
    const report: DistrictReport = {
      id: `${districtId}-${incident.openedAt}-response`, districtId, at: now,
      title: `${DISTRICT_INCIDENTS[incident.metric].title} addressed`,
      detail: response === 'fund' ? `Funded response: ${incident.metric} +12, trust +2.` : `Lean response: ${incident.metric} +5 with a local trade-off.`,
    };
    set(s => ({
      money: s.money.subtract(cost),
      livingDistricts: { ...s.livingDistricts, [districtId]: updated },
      districtReports: [report, ...s.districtReports].slice(0, 30),
    }));
    return true;
  },

  tickLivingDistricts: (now = Date.now()) => {
    const state = get();
    const elapsed = Math.max(0, now - (state.lastDistrictTickAt || now));
    if (elapsed < 30_000) return;
    const next = { ...state.livingDistricts };
    const reports: DistrictReport[] = [];
    for (const district of LIVING_DISTRICTS) {
      if (!districtOwnedCount(state.ownedProperties, district.id)) continue;
      const current = next[district.id] ?? newDistrictState();
      const target = districtPressure(state.ownedProperties, district.id, state.activeAdCampaigns, now, state.reputation);
      for (const [metric, points] of Object.entries(cityPlanTargets(state.cityLife, district.id)))
        target[metric as DistrictMetric] = clampMetric(target[metric as DistrictMetric] + points!);
      const venue = WORLD_VENUES.find(v => v.district === district.id);
      if (venue) target[venue.metric] = clampMetric(target[venue.metric] + (state.worldVenues[venue.id]?.level ?? 0) * 3);
      if (district.id === 'financial_hub') target.demand = clampMetric(target.demand + controlBenefits(state.controlSites, now).demand);
      const leased = Object.entries(state.tenantLeases).filter(([id, lease]) => districtForProperty(id) === district.id && lease.expiresAt > now && state.ownedProperties[id]?.count);
      if (leased.length) {
        const occupancy = leased.reduce((sum, [, lease]) => sum + lease.occupancy * 100, 0) / leased.length;
        target.occupancy = clampMetric(target.occupancy * 0.7 + occupancy * 0.3);
      }
      const active = current.activeProject;
      const beforeCompletion = active && active.completesAt <= now
        ? Math.max(0, Math.min(elapsed, active.completesAt - (state.lastDistrictTickAt || now)))
        : elapsed;
      const updated = advanceDistrict(current, target, beforeCompletion / 60_000);
      if (active && active.completesAt <= now) {
        const project = DISTRICT_PROJECTS.find(p => p.id === active.id);
        if (project) {
          updated[project.metric] = clampMetric(updated[project.metric] + project.boost);
          reports.push({
            id: `${district.id}-${active.startedAt}`,
            districtId: district.id, at: active.completesAt,
            title: `${project.name} complete`,
            detail: `${project.metric[0].toUpperCase()}${project.metric.slice(1)} +${project.boost} in ${district.name}`,
          });
        }
        updated.activeProject = null;
        const afterCompletion = elapsed - beforeCompletion;
        if (afterCompletion > 0) {
          const settled = advanceDistrict(updated, target, afterCompletion / 60_000);
          for (const metric of DISTRICT_METRICS) updated[metric] = settled[metric];
        }
      }
      if (updated.incident && updated.incident.expiresAt <= now) {
        const metric = updated.incident.metric;
        updated[metric] = clampMetric(updated[metric] - 8);
        reports.push({
          id: `${district.id}-${updated.incident.openedAt}-expired`, districtId: district.id, at: now,
          title: `${DISTRICT_INCIDENTS[metric].title} went unanswered`,
          detail: `${metric[0].toUpperCase()}${metric.slice(1)} -8. The district expects a response next time.`,
        });
        updated.incident = null;
        updated.nextIncidentAt = now + 15 * 60_000;
      } else if (!updated.incident && (updated.nextIncidentAt ?? 0) <= now) {
        const metric = DISTRICT_METRICS.reduce((lowest, item) => updated[item] < updated[lowest] ? item : lowest, DISTRICT_METRICS[0]);
        if (updated[metric] < 50) updated.incident = { metric, openedAt: now, expiresAt: now + 10 * 60_000 };
        else updated.nextIncidentAt = now + 5 * 60_000;
      }
      for (const metric of DISTRICT_METRICS) {
        if (current[metric] >= 40 && updated[metric] < 40) {
          reports.push({
            id: `${district.id}-${metric}-${now}`, districtId: district.id, at: now,
            title: `${district.name}: ${metric} under pressure`,
            detail: `Review conditions, care and local projects to recover ${metric}.`,
          });
        }
      }
      next[district.id] = updated;
    }
    set({ livingDistricts: next, lastDistrictTickAt: now, districtReports: [...reports, ...state.districtReports].slice(0, 30) });
  },
});
