export interface ClubKitSpec {
  name: string;
  primary: string;
  secondary: string;
  collar: string;
  pattern: 'solid' | 'stripes' | 'hoops';
  gkPrimary: string;
  gkSecondary: string;
}

/**
 * 2026/27 Premier League club kit colourways keyed strictly by canonical
 * public.teams.id (never by TLA — Man City and Man Utd share 'MAN').
 */
export const CLUB_KITS: Record<number, ClubKitSpec> = {
  57: {
    name: 'Arsenal',
    primary: '#DB0007',
    secondary: '#FFFFFF',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#F59E0B',
    gkSecondary: '#1E293B',
  },
  58: {
    name: 'Aston Villa',
    primary: '#670E36',
    secondary: '#95BFE5',
    collar: '#95BFE5',
    pattern: 'solid',
    gkPrimary: '#10B981',
    gkSecondary: '#064E3B',
  },
  1044: {
    name: 'Bournemouth',
    primary: '#DA291C',
    secondary: '#111827',
    collar: '#111827',
    pattern: 'stripes',
    gkPrimary: '#38BDF8',
    gkSecondary: '#0C4A6E',
  },
  402: {
    name: 'Brentford',
    primary: '#E30613',
    secondary: '#FFFFFF',
    collar: '#111827',
    pattern: 'stripes',
    gkPrimary: '#84CC16',
    gkSecondary: '#1E293B',
  },
  397: {
    name: 'Brighton',
    primary: '#0057B8',
    secondary: '#FFFFFF',
    collar: '#FFFFFF',
    pattern: 'stripes',
    gkPrimary: '#FACC15',
    gkSecondary: '#1E293B',
  },
  61: {
    name: 'Chelsea',
    primary: '#034694',
    secondary: '#034694',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#FB923C',
    gkSecondary: '#1E293B',
  },
  1076: {
    name: 'Coventry City',
    primary: '#38BDF8',
    secondary: '#0284C7',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#A855F7',
    gkSecondary: '#1E1B4B',
  },
  354: {
    name: 'Crystal Palace',
    primary: '#1B458F',
    secondary: '#C4122E',
    collar: '#FFFFFF',
    pattern: 'stripes',
    gkPrimary: '#14B8A6',
    gkSecondary: '#134E4A',
  },
  62: {
    name: 'Everton',
    primary: '#003399',
    secondary: '#003399',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#22C55E',
    gkSecondary: '#052E16',
  },
  63: {
    name: 'Fulham',
    primary: '#F8FAFC',
    secondary: '#111827',
    collar: '#111827',
    pattern: 'solid',
    gkPrimary: '#06B6D4',
    gkSecondary: '#164E63',
  },
  322: {
    name: 'Hull City',
    primary: '#F59E0B',
    secondary: '#111827',
    collar: '#111827',
    pattern: 'stripes',
    gkPrimary: '#6366F1',
    gkSecondary: '#1E1B4B',
  },
  349: {
    name: 'Ipswich Town',
    primary: '#0044A9',
    secondary: '#0044A9',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#EC4899',
    gkSecondary: '#500724',
  },
  341: {
    name: 'Leeds United',
    primary: '#F8FAFC',
    secondary: '#E2E8F0',
    collar: '#1D4ED8',
    pattern: 'solid',
    gkPrimary: '#F97316',
    gkSecondary: '#1E293B',
  },
  64: {
    name: 'Liverpool',
    primary: '#C8102E',
    secondary: '#C8102E',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#10B981',
    gkSecondary: '#064E3B',
  },
  65: {
    name: 'Man City',
    primary: '#6CABDD',
    secondary: '#6CABDD',
    collar: '#1C2C5B',
    pattern: 'solid',
    gkPrimary: '#FACC15',
    gkSecondary: '#1E293B',
  },
  66: {
    name: 'Man Utd',
    primary: '#DA291C',
    secondary: '#DA291C',
    collar: '#111827',
    pattern: 'solid',
    gkPrimary: '#22C55E',
    gkSecondary: '#14532D',
  },
  67: {
    name: 'Newcastle',
    primary: '#111827',
    secondary: '#FFFFFF',
    collar: '#FFFFFF',
    pattern: 'stripes',
    gkPrimary: '#38BDF8',
    gkSecondary: '#0C4A6E',
  },
  351: {
    name: "Nott'm Forest",
    primary: '#DD0000',
    secondary: '#DD0000',
    collar: '#FFFFFF',
    pattern: 'solid',
    gkPrimary: '#8B5CF6',
    gkSecondary: '#2E1065',
  },
  71: {
    name: 'Sunderland',
    primary: '#EB172B',
    secondary: '#FFFFFF',
    collar: '#111827',
    pattern: 'stripes',
    gkPrimary: '#0EA5E9',
    gkSecondary: '#082F49',
  },
  73: {
    name: 'Spurs',
    primary: '#F8FAFC',
    secondary: '#132257',
    collar: '#132257',
    pattern: 'solid',
    gkPrimary: '#EAB308',
    gkSecondary: '#1E293B',
  },
};

export const FALLBACK_KIT: ClubKitSpec = {
  name: 'Premier League Club',
  primary: '#334155',
  secondary: '#94A3B8',
  collar: '#FFFFFF',
  pattern: 'solid',
  gkPrimary: '#10B981',
  gkSecondary: '#064E3B',
};

export function getClubKit(teamId: number): ClubKitSpec {
  return CLUB_KITS[teamId] ?? FALLBACK_KIT;
}
