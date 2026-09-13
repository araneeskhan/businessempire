import type { MaterialName } from '../components/ui3d';

export type ExecutiveSpecialty = 'finance' | 'legal' | 'operations' | 'pr';
export type ExecPortraitName = 'fin' | 'leg' | 'ops' | 'pr';

export interface ExecutiveDef {
  id: string;
  name: string;
  title: string;
  specialty: ExecutiveSpecialty;
  portrait: ExecPortraitName;
  baseSalary: number;
  desc: string;
  material: MaterialName;
}

export const C_SUITE_ROSTER: Record<string, ExecutiveDef> = {
  exec_fin: {
    id: 'exec_fin',
    name: 'Arthur Sterling',
    title: 'Chief Financial Officer',
    specialty: 'finance',
    portrait: 'fin',
    baseSalary: 1250000,
    desc: 'Former investment banker with a brutal eye for capital efficiency.',
    material: 'green',
  },
  exec_leg: {
    id: 'exec_leg',
    name: 'Victoria Vance',
    title: 'General Counsel',
    specialty: 'legal',
    portrait: 'leg',
    baseSalary: 1100000,
    desc: 'Master of loopholes, NDAs, and offshore shell restructuring.',
    material: 'teal',
  },
  exec_ops: {
    id: 'exec_ops',
    name: 'Marcus Thorne',
    title: 'VP of Operations',
    specialty: 'operations',
    portrait: 'ops',
    baseSalary: 1000000,
    desc: 'Supply chain veteran who views humans strictly as variable costs.',
    material: 'slate',
  },
  exec_pr: {
    id: 'exec_pr',
    name: 'Chloe Jin',
    title: 'VP of Public Relations',
    specialty: 'pr',
    portrait: 'pr',
    baseSalary: 950000,
    desc: 'A spin doctor capable of turning corporate disasters into philanthropic PR wins.',
    material: 'gold',
  },
};
