import { IconName } from '../theme/icons';

export interface AvatarDef {
  id: string;
  label: string;
  title: string;
  icon: IconName;
  color: string;
  bgColor: string;
  borderColor: string;
  // In-game passive flavor — no mechanical effect, just character identity
  flavor: string;
}

export const AVATAR_DEFS: AvatarDef[] = [
  {
    id:          'don',
    label:       'The Don',
    title:       'Crime Patriarch',
    icon:        'avatar1',
    color:       '#F59E0B',
    bgColor:     'rgba(245,158,11,0.12)',
    borderColor: 'rgba(245,158,11,0.35)',
    flavor:      'Commands respect. Every empire begins with one bold move.',
  },
  {
    id:          'wolf',
    label:       'The Wolf',
    title:       'Street Predator',
    icon:        'avatar2',
    color:       '#7C3AED',
    bgColor:     'rgba(124,58,237,0.12)',
    borderColor: 'rgba(124,58,237,0.35)',
    flavor:      'Moves fast, strikes faster. The streets fear the wolf.',
  },
  {
    id:          'enforcer',
    label:       'The Enforcer',
    title:       'Iron Fist',
    icon:        'avatar3',
    color:       '#EF4444',
    bgColor:     'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.35)',
    flavor:      'Brute strength keeps the empire standing.',
  },
  {
    id:          'mogul',
    label:       'The Mogul',
    title:       'Business Titan',
    icon:        'avatar4',
    color:       '#10B981',
    bgColor:     'rgba(16,185,129,0.12)',
    borderColor: 'rgba(16,185,129,0.35)',
    flavor:      'Turns every deal into an opportunity. Profit is the only language.',
  },
  {
    id:          'phantom',
    label:       'The Phantom',
    title:       'Shadow Operator',
    icon:        'avatar5',
    color:       '#8B5CF6',
    bgColor:     'rgba(139,92,246,0.12)',
    borderColor: 'rgba(139,92,246,0.35)',
    flavor:      'Never seen, never caught. The ghost of the underworld.',
  },
  {
    id:          'fixer',
    label:       'The Fixer',
    title:       'Problem Solver',
    icon:        'avatar6',
    color:       '#3B82F6',
    bgColor:     'rgba(59,130,246,0.12)',
    borderColor: 'rgba(59,130,246,0.35)',
    flavor:      'No problem too big, no job too dirty. Name your price.',
  },
  {
    id:          'kingpin',
    label:       'The Kingpin',
    title:       'Underground King',
    icon:        'heat',
    color:       '#F97316',
    bgColor:     'rgba(249,115,22,0.12)',
    borderColor: 'rgba(249,115,22,0.35)',
    flavor:      'Runs the streets and the books. Double-dealing is an art.',
  },
  {
    id:          'mastermind',
    label:       'The Mastermind',
    title:       'Criminal Genius',
    icon:        'iq',
    color:       '#06B6D4',
    bgColor:     'rgba(6,182,212,0.12)',
    borderColor: 'rgba(6,182,212,0.35)',
    flavor:      'Three steps ahead of everyone. Plans within plans.',
  },
];

export function getAvatar(id: string): AvatarDef {
  return AVATAR_DEFS.find(a => a.id === id) ?? AVATAR_DEFS[0];
}
