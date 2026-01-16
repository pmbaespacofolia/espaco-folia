
import { supabase } from './supabaseClient';
import { User, Registration, SystemConfig, Event } from '../types';
import { DEFAULT_CONFIG } from '../constants';

/*
  API SERVICE
  Refatorado para suportar múltiplos Eventos e Senha Customizada.
*/

export const storage = {
  // --- EVENTOS ---

  // Buscar evento ativo (para o login/usuário comum)
  getActiveEvent: async (): Promise<Event | null> => {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('is_active', true)
      .single();
    
    if (error || !data) return null;
    
    return {
      id: data.id,
      name: data.name,
      year: data.year,
      isActive: data.is_active,
      config: { ...DEFAULT_CONFIG, ...data.config }
    };
  },

  // Buscar todos os eventos (para admin)
  getEvents: async (): Promise<Event[]> => {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('year', { ascending: false });

    if (error || !data) return [];

    return data.map(d => ({
      id: d.id,
      name: d.name,
      year: d.year,
      isActive: d.is_active,
      config: { ...DEFAULT_CONFIG, ...d.config }
    }));
  },

  // Criar novo evento
  createEvent: async (name: string, year: number, initialConfig: SystemConfig) => {
    const { error } = await supabase.from('events').insert({
      name,
      year,
      is_active: false, // Cria inativo por padrão
      config: initialConfig
    });
    if (error) throw error;
  },

  // Ativar evento (e desativar os outros)
  activateEvent: async (eventId: string) => {
    // 1. Desativar todos
    await supabase.from('events').update({ is_active: false }).neq('id', '00000000-0000-0000-0000-000000000000');
    // 2. Ativar o escolhido
    const { error } = await supabase.from('events').update({ is_active: true }).eq('id', eventId);
    if (error) throw error;
  },

  // Atualizar config de um evento específico
  saveEventConfig: async (eventId: string, config: SystemConfig) => {
    const { error } = await supabase
      .from('events')
      .update({ config })
      .eq('id', eventId);
    if (error) throw error;
  },

  // --- USUÁRIOS ---

  login: async (matricula: string, inputPassword: string): Promise<User | null> => {
    // 1. Busca apenas pela matrícula primeiro
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', matricula)
      .single();

    if (error || !data) return null;

    const user = data as User;

    // 2. Lógica de validação de senha
    if (user.custom_password) {
      // Se tem senha customizada definida no banco, a comparação deve ser EXATA
      // (respeitando maiúsculas, minúsculas e caracteres especiais)
      if (inputPassword === user.custom_password) {
        return user;
      }
    } else {
      // Se NÃO tem senha customizada, a senha é o CPF.
      // Neste caso, limpamos o input para remover pontos e traços, 
      // pois o CPF no banco geralmente é numérico ou o usuário digitou formatado.
      const cleanInput = inputPassword.replace(/\D/g, '');
      const cleanUserCpf = user.cpf.replace(/\D/g, '');
      
      if (cleanInput === cleanUserCpf) {
        return user;
      }
    }

    return null;
  },

  updatePassword: async (userId: string, newPassword: string) => {
    const { error } = await supabase
      .from('users')
      .update({ custom_password: newPassword })
      .eq('id', userId);
    
    if (error) throw error;
  },

  getUserById: async (id: string): Promise<User | null> => {
    const { data } = await supabase.from('users').select('*').eq('id', id).single();
    return data as User | null;
  },

  searchUsers: async (query: string): Promise<User[]> => {
    if (!query) return [];
    const { data } = await supabase
      .from('users')
      .select('*')
      .or(`name.ilike.%${query}%,id.ilike.%${query}%`)
      .limit(50);
    return (data as User[]) || [];
  },

  bulkUpsertUsers: async (users: User[]) => {
    const batchSize = 1000;
    for (let i = 0; i < users.length; i += batchSize) {
      const chunk = users.slice(i, i + batchSize);
      const { error } = await supabase.from('users').upsert(chunk);
      if (error) throw error;
    }
  },

  // --- INSCRIÇÕES (Vinculadas ao EventId) ---

  getUserRegistration: async (userId: string, eventId: string): Promise<Registration | null> => {
    const { data } = await supabase
      .from('registrations')
      .select('*')
      .eq('user_id', userId)
      .eq('event_id', eventId) // Vínculo com evento
      .single();
    
    if (!data) return null;

    return {
      userId: data.user_id,
      eventId: data.event_id,
      userName: data.user_name,
      userPosto: data.user_posto,
      userStatus: data.user_status,
      userCorporation: data.user_corporation,
      venue: data.venue,
      day: data.day,
      optInBailinho: data.opt_in_bailinho,
      registrationDate: data.registration_date,
      isWinner: data.is_winner,
      isBailinhoWinner: data.is_bailinho_winner
    };
  },

  getAllRegistrations: async (eventId: string): Promise<Registration[]> => {
    let allData: any[] = [];
    let page = 0;
    const pageSize = 1000;
    
    while(true) {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('event_id', eventId) // Filtra pelo evento
        .range(page * pageSize, (page + 1) * pageSize - 1);
        
      if (error) {
        console.error('Erro ao buscar inscrições:', error);
        break;
      }
      if (!data || data.length === 0) break;
      
      allData = [...allData, ...data];
      if (data.length < pageSize) break; 
      page++;
    }

    return allData.map(data => ({
      userId: data.user_id,
      eventId: data.event_id,
      userName: data.user_name,
      userPosto: data.user_posto,
      userStatus: data.user_status,
      userCorporation: data.user_corporation,
      venue: data.venue,
      day: data.day,
      optInBailinho: data.opt_in_bailinho,
      registrationDate: data.registration_date,
      isWinner: data.is_winner,
      isBailinhoWinner: data.is_bailinho_winner
    }));
  },

  saveRegistration: async (reg: Registration) => {
    const dbPayload = {
      user_id: reg.userId,
      event_id: reg.eventId,
      user_name: reg.userName,
      user_posto: reg.userPosto,
      user_status: reg.userStatus,
      user_corporation: reg.userCorporation,
      venue: reg.venue,
      day: reg.day,
      opt_in_bailinho: reg.optInBailinho,
      registration_date: reg.registrationDate,
      is_winner: reg.isWinner,
      is_bailinho_winner: reg.isBailinhoWinner
    };

    const { error } = await supabase.from('registrations').upsert(dbPayload);
    if (error) throw error;
  },

  deleteRegistration: async (userId: string, eventId: string) => {
    const { error } = await supabase
      .from('registrations')
      .delete()
      .eq('user_id', userId)
      .eq('event_id', eventId);
    if (error) throw error;
  },

  updateWinnersBatch: async (winners: Registration[]) => {
    const batchSize = 500;
    for (let i = 0; i < winners.length; i += batchSize) {
      const chunk = winners.slice(i, i + batchSize).map(reg => ({
        user_id: reg.userId,
        event_id: reg.eventId,
        user_name: reg.userName,
        user_posto: reg.userPosto,
        user_status: reg.userStatus,
        user_corporation: reg.userCorporation,
        venue: reg.venue,
        day: reg.day,
        opt_in_bailinho: reg.optInBailinho,
        registration_date: reg.registrationDate,
        is_winner: reg.isWinner,
        is_bailinho_winner: reg.isBailinhoWinner
      }));
      
      await supabase.from('registrations').upsert(chunk);
    }
  },
};
