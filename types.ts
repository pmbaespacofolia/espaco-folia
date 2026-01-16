
export type Venue = 'ONDINA' | 'AFLITOS' | 'BAILINHO';
export type UserStatus = 'Ativo' | 'Inativo';
export type Corporation = 'PM' | 'BM';

export interface User {
  id: string; // Matricula
  name: string;
  cpf: string;
  role: 'USER' | 'ADMIN';
  status: UserStatus;
  corporation: Corporation;
  posto: string; // Posto ou Graduação
  custom_password?: string | null; // Nova senha definida pelo usuário
}

export interface Event {
  id: string;
  name: string;
  year: number;
  isActive: boolean;
  config: SystemConfig;
}

export interface Registration {
  userId: string;
  eventId: string; // Novo campo
  userName: string;
  userPosto: string;
  userStatus: UserStatus;
  userCorporation: Corporation;
  venue: 'ONDINA' | 'AFLITOS';
  day: string;
  optInBailinho: boolean;
  registrationDate: string;
  isWinner: boolean;
  isBailinhoWinner: boolean;
}

export interface CapacityQuota {
  PM_Ativo: number;
  PM_Inativo: number;
  BM_Ativo: number;
  BM_Inativo: number;
}

// Estrutura para um ponto do gráfico
export interface ChartDataPoint {
  day: string;
  ONDINA: number;
  AFLITOS: number;
}

// Estrutura atualizada para os dados cacheados
export interface StatsCache {
  lastUpdated: string;
  bailinhoCount: number; // Novo campo
  charts: {
    all: ChartDataPoint[];
    pm: ChartDataPoint[];
    bm: ChartDataPoint[];
  };
  rankChart: {
    [dayKey: string]: { name: string; value: number }[]; 
  };
}

export interface SystemConfig {
  deadline: string;
  capacities: {
    [key: string]: CapacityQuota; // key: "VENUE_DAY" e.g. "ONDINA_12/02"
  };
  bailinhoTotal: number;
  cachedStats?: StatsCache;
}

export interface VenueOption {
  id: 'ONDINA' | 'AFLITOS';
  name: string;
  days: string[];
}