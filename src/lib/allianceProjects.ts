import { callWorld } from './world';
import type { ObjectiveKind } from '../data/worldObjectives';

export interface AllianceLandmark { name: string; x: number; y: number; level: number; world_id: number; }
export interface AllianceProjectsSnapshot {
  server_now: string;
  role?: 'leader' | 'officer' | 'member';
  project: { level: number; credits: number; supplies: number; credit_goal: number; supply_goal: number;
    completes_at: string | null; completed_at: string | null; daily_credits_left: number; daily_supplies_left: number; eligible: boolean; eligible_at: string } | null;
  ledger: { id: number; credits: number; supplies: number; created_at: string; name: string; code: string | null }[];
  rallies: { id: string; kind: ObjectiveKind; starts_at: string; attending: boolean; attendees: number }[];
  landmark: AllianceLandmark | null;
}
export type AllianceProjectAction = 'contribute' | 'schedule' | 'rsvp';
export const readAllianceProjects = () => callWorld<AllianceProjectsSnapshot>('world_alliance_projects_snapshot');
export const commandAllianceProject = (action: AllianceProjectAction, payload: Record<string, unknown>, requestId: string) =>
  callWorld('world_alliance_project_command', { action_name: action, payload, request_id: requestId });
