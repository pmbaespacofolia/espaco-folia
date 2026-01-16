
import { VenueOption, User, SystemConfig } from './types';

export const VENUES: VenueOption[] = [
  {
    id: 'ONDINA',
    name: 'Espaço Folia - Ondina',
    days: ['12/02', '13/02', '14/02', '15/02', '16/02', '17/02'],
  },
  {
    id: 'AFLITOS',
    name: 'Espaço Folia - Aflitos',
    days: ['14/02', '15/02', '16/02', '17/02'],
  },
];

export const BAILINHO_DATE = '14/02';

export const WEEKDAYS_MAP: Record<string, string> = {
  '12/02': 'Quinta-Feira',
  '13/02': 'Sexta-Feira',
  '14/02': 'Sábado',
  '15/02': 'Domingo',
  '16/02': 'Segunda-Feira',
  '17/02': 'Terça-Feira',
};

// Hierarquia oficial solicitada
const RANK_PREFIXES = ['CEL', 'TC', 'MAJ', 'CAP', '1º TEN', 'ST', 'SGT', 'CB', 'SD'];
const FIRST_NAMES = ['José', 'Maria', 'João', 'Ana', 'Carlos', 'Paulo', 'Ricardo', 'Lucas', 'Fernando', 'Patrícia', 'Roberto', 'Cláudia', 'Sérgio', 'Adriana', 'Marcos', 'Juliana', 'Pedro', 'Raimundo', 'Antônio'];
const LAST_NAMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Lima', 'Carvalho', 'Ferreira', 'Ribeiro', 'Almeida', 'Costa', 'Gomes', 'Martins', 'Rocha', 'Mendes', 'Barbosa', 'Alves'];

function generateMockUsers(count: number): User[] {
  const users: User[] = [
    { id: 'admin', name: 'Administrador Geral', cpf: 'admin123', role: 'ADMIN', status: 'Ativo', corporation: 'PM', posto: 'MAJ PM' }
  ];

  for (let i = 1; i <= count; i++) {
    const id = (10000 + i).toString();
    const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const lastName1 = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const lastName2 = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const isPM = Math.random() > 0.15; // 85% PM, 15% BM
    const corpLabel = isPM ? 'PM' : 'BM';
    const rankBase = RANK_PREFIXES[Math.floor(Math.random() * RANK_PREFIXES.length)];
    
    users.push({
      id,
      name: `${firstName} ${lastName1} ${lastName2}`,
      cpf: id.repeat(2).substring(0, 11),
      role: 'USER',
      status: Math.random() > 0.2 ? 'Ativo' : 'Inativo',
      corporation: isPM ? 'PM' : 'BM',
      posto: `${rankBase} ${corpLabel}`
    });
  }
  return users;
}

// Aumentado para 1200 para testar performance de listas maiores
export const INITIAL_USERS: User[] = generateMockUsers(1200);

export const DEFAULT_CONFIG: SystemConfig = {
  deadline: '2026-02-10T23:59',
  capacities: {
    'ONDINA_12/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'ONDINA_13/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'ONDINA_14/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'ONDINA_15/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'ONDINA_16/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'ONDINA_17/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'AFLITOS_14/02': { PM_Ativo: 150, PM_Inativo: 20, BM_Ativo: 20, BM_Inativo: 10 },
    'AFLITOS_15/02': { PM_Ativo: 180, PM_Inativo: 30, BM_Ativo: 30, BM_Inativo: 10 },
    'AFLITOS_16/02': { PM_Ativo: 180, PM_Inativo: 30, BM_Ativo: 30, BM_Inativo: 10 },
    'AFLITOS_17/02': { PM_Ativo: 180, PM_Inativo: 30, BM_Ativo: 30, BM_Inativo: 10 },
  },
  bailinhoTotal: 500,
};
