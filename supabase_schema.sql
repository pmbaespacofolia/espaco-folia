
-- Habilita a extensão para busca textual (necessário para o índice GIN funcionar corretamente)
create extension if not exists pg_trgm;

-- 1. Tabela de Eventos
create table if not exists events (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  year int not null,
  is_active boolean default false,
  config jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now()
);

-- 2. Tabela de Usuários (Global)
create table if not exists users (
  id text primary key, -- Matrícula
  name text not null,
  cpf text not null,
  role text default 'USER', -- 'USER' ou 'ADMIN'
  status text default 'Ativo', -- 'Ativo' ou 'Inativo'
  corporation text default 'PM', -- 'PM' ou 'BM'
  posto text,
  custom_password text, -- Senha opcional definida pelo usuário
  created_at timestamp with time zone default now()
);

-- 3. Tabela de Inscrições (Vincula Usuário ao Evento)
create table if not exists registrations (
  id uuid default gen_random_uuid() primary key,
  user_id text references users(id),
  event_id uuid references events(id),
  user_name text,
  user_posto text,
  user_status text,
  user_corporation text,
  venue text, -- 'ONDINA' ou 'AFLITOS'
  day text,
  opt_in_bailinho boolean default false,
  registration_date text,
  is_winner boolean default false,
  is_bailinho_winner boolean default false,
  
  -- Garante que um usuário só pode se inscrever uma vez por evento
  unique(user_id, event_id)
);

-- 4. Índices para Performance (AQUI ESTAVA O ERRO "gio")
-- Índice para busca rápida de usuários por nome ou matrícula (usado no Painel Admin)
create index if not exists users_search_idx on users using gin (name gin_trgm_ops, id gin_trgm_ops);

-- Índice para buscar inscrições de um evento rapidamente
create index if not exists registrations_event_idx on registrations (event_id);

-- 5. Row Level Security (Opcional - mas recomendado)
-- Habilita RLS
alter table events enable row level security;
alter table users enable row level security;
alter table registrations enable row level security;

-- Políticas de acesso simples (Permite tudo para fins de demonstração/MVP)
-- Em produção, você deve restringir 'write' apenas para admins ou o próprio usuário
create policy "Acesso público eventos" on events for all using (true);
create policy "Acesso público users" on users for all using (true);
create policy "Acesso público registrations" on registrations for all using (true);

-- 6. Inserir Evento Inicial (Para o sistema não começar vazio)
insert into events (id, name, year, is_active, config)
values (
  '00000000-0000-0000-0000-000000000000', -- ID fixo para facilitar
  'Espaço Folia 2026', 
  2026, 
  true,
  '{
    "deadline": "2026-02-10T23:59",
    "capacities": {
        "ONDINA_12/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "ONDINA_13/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "ONDINA_14/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "ONDINA_15/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "ONDINA_16/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "ONDINA_17/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "AFLITOS_14/02": {"PM_Ativo": 150, "PM_Inativo": 20, "BM_Ativo": 20, "BM_Inativo": 10},
        "AFLITOS_15/02": {"PM_Ativo": 180, "PM_Inativo": 30, "BM_Ativo": 30, "BM_Inativo": 10},
        "AFLITOS_16/02": {"PM_Ativo": 180, "PM_Inativo": 30, "BM_Ativo": 30, "BM_Inativo": 10},
        "AFLITOS_17/02": {"PM_Ativo": 180, "PM_Inativo": 30, "BM_Ativo": 30, "BM_Inativo": 10}
    },
    "bailinhoTotal": 500
  }'::jsonb
)
on conflict (id) do nothing;

-- 7. Inserir Usuário Admin Padrão
insert into users (id, name, cpf, role, status, corporation, posto, custom_password)
values 
('admin', 'ADMINISTRADOR GERAL', 'admin', 'ADMIN', 'Ativo', 'PM', 'MAJ PM', 'admin123')
on conflict (id) do nothing;
