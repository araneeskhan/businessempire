import { callWorld } from './world';
import type { ObjectiveKind } from '../data/worldObjectives';
export interface WorldObjective { id: string; kind: ObjectiveKind; title: string; required_power: number; reward: number; support_power: number; ends_at: string; enlisted: boolean; }
export interface AllianceSnapshot {
  version: number; server_now: string;
  alliance: { id: string; name: string; role: 'leader' | 'officer' | 'member' } | null;
  members: { code: string; name: string; role: string }[];
  messages: { id: number; body: string; sender: string; sender_code: string | null; created_at: string }[];
  invites: { id: string; name: string }[]; objectives: WorldObjective[];
}
export type AllianceAction = 'create' | 'invite' | 'join' | 'leave' | 'role' | 'message' | 'report' | 'kick' | 'objective' | 'supply';
export const readWorldOperations = () => callWorld<AllianceSnapshot>('world_operations_snapshot');
export const commandWorldOperations = (action: AllianceAction, payload: Record<string, unknown>, id: string) =>
  callWorld<{ job_id?: string }>('world_operations_command', { action_name: action, payload, request_id: id });
