
import React, { useState, useEffect } from 'react';
import { User, Registration, SystemConfig, Corporation, UserStatus, CapacityQuota, Event } from '../types';
import { storage } from '../services/storage';
import { VENUES, WEEKDAYS_MAP, DEFAULT_CONFIG } from '../constants';
import { Settings, Users, Trophy, Download, Save, RefreshCw, MapPin, Building2, Baby, Wand2, Database, Search, Trash2, Upload, FileUp, Loader2, CalendarPlus, CheckCircle, Power, LockKeyhole, FileDown, XCircle, Hourglass } from 'lucide-react';
import Modal from './Modal';
import StatsDashboard from './StatsDashboard'; // NOVO IMPORT
import { generateDailyListPDF, generateBailinhoListPDF } from '../services/pdfGenerator';
import Papa from 'papaparse';

interface AdminDashboardProps {
  user: User;
  onLogout: () => void;
  // O App passa o evento ativo, mas o Admin pode trocar o evento que está VISUALIZANDO
  initialEvent: Event; 
}

// Interface para controlar as etapas do sorteio
interface DrawStep {
  id: string;
  label: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ user, initialEvent }) => {
  const [activeTab, setActiveTab] = useState<'config' | 'lottery' | 'stats' | 'users' | 'database' | 'events'>('lottery');
  
  // Estado para controlar qual evento está sendo GERENCIADO no momento
  const [currentEvent, setCurrentEvent] = useState<Event>(initialEvent);
  const [availableEvents, setAvailableEvents] = useState<Event[]>([]);

  const [activeCorp, setActiveCorp] = useState<Corporation>('PM');
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  
  // Config local para edição (vinculada ao currentEvent)
  const [localConfig, setLocalConfig] = useState<SystemConfig>(initialEvent.config);
  
  const [isDrawing, setIsDrawing] = useState(false);
  const [isLoadingRegs, setIsLoadingRegs] = useState(false);

  // --- NOVOS STATES PARA PROGRESSO DO SORTEIO ---
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [drawSteps, setDrawSteps] = useState<DrawStep[]>([]);
  // ---------------------------------------------
  
  // States Gestão Usuários
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedUserReg, setSelectedUserReg] = useState<Registration | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // States Upload
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // States Criação de Evento
  const [newEventName, setNewEventName] = useState('');
  const [newEventYear, setNewEventYear] = useState(new Date().getFullYear() + 1);

  // States Troca de Senha
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const [modalData, setModalData] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'confirm' | 'info' | 'success' | 'error';
    onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '', type: 'info' });

  // Checa se o Admin precisa trocar a senha no primeiro acesso
  useEffect(() => {
    // Se não tiver custom_password definido, força a troca
    if (!user.custom_password) {
      setShowPasswordModal(true);
    }
  }, [user]);

  // Carregar eventos disponíveis
  const loadEvents = async () => {
    const events = await storage.getEvents();
    setAvailableEvents(events);
  };

  const fetchRegistrations = async () => {
    setIsLoadingRegs(true);
    const regs = await storage.getAllRegistrations(currentEvent.id);
    setRegistrations(regs);
    setIsLoadingRegs(false);
  };

  useEffect(() => {
    if (activeTab === 'events') loadEvents();
    if (activeTab === 'lottery') fetchRegistrations(); // Removido 'stats' daqui pois o componente agora cuida dos seus dados se necessario
  }, [activeTab, currentEvent.id]);

  // Quando muda o evento gerenciado, atualiza a config local
  useEffect(() => {
    setLocalConfig(currentEvent.config);
  }, [currentEvent]);

  const closeModals = () => setModalData(prev => ({ ...prev, isOpen: false }));

  // --- Lógica de Eventos ---
  const handleCreateEvent = async () => {
    if (!newEventName) return;
    try {
      await storage.createEvent(newEventName, newEventYear, DEFAULT_CONFIG);
      setNewEventName('');
      await loadEvents();
      setModalData({ isOpen: true, title: 'Evento Criado', message: 'O novo evento foi criado com sucesso.', type: 'success' });
    } catch (e) {
      alert("Erro ao criar evento.");
    }
  };

  const handleActivateEvent = async (e: Event) => {
    setModalData({
      isOpen: true,
      title: 'Ativar Evento',
      message: `Deseja tornar "${e.name}" o evento ATIVO? Isso mudará o que os usuários veem no login.`,
      type: 'confirm',
      onConfirm: async () => {
        await storage.activateEvent(e.id);
        await loadEvents();
        // Se ativou o que estamos vendo, atualiza o status visual
        if (currentEvent.id === e.id) setCurrentEvent({ ...currentEvent, isActive: true });
      }
    });
  };

  // --- Auxiliar para atualizar status de uma etapa ---
  const updateStepStatus = (id: string, status: 'processing' | 'completed' | 'error') => {
    setDrawSteps(prev => prev.map(s => s.id === id ? { ...s, status } : s));
  };

  // --- Lógica de Sorteio (Refatorada para Steps) ---
  const executeDraw = async (corp: Corporation, specificVenueId?: string, specificDay?: string) => {
    // Se for sorteio específico, mantemos a lógica rápida sem modal complexo
    // Se for Geral, usamos o modal de progresso.
    const isGeneralDraw = !specificVenueId && !specificDay;

    if (isGeneralDraw) {
      // 1. Montar os Steps
      const steps: DrawStep[] = [
        { id: 'fetch', label: 'Carregando Inscrições...', status: 'pending' },
        { id: 'reset', label: `Resetando sorteio anterior (${corp})`, status: 'pending' }
      ];

      VENUES.forEach(v => {
        v.days.forEach(d => {
           steps.push({ id: `${v.id}_${d}`, label: `${v.name} - ${d}`, status: 'pending' });
        });
      });

      steps.push({ id: 'save', label: 'Salvando Resultados no Banco de Dados', status: 'pending' });

      setDrawSteps(steps);
      setShowProgressModal(true);
      setIsDrawing(true);
    } else {
      setIsDrawing(true); // Loading simples
    }
    
    try {
      // --- STEP 1: FETCH ---
      if (isGeneralDraw) updateStepStatus('fetch', 'processing');
      let currentRegs = await storage.getAllRegistrations(currentEvent.id);
      if (isGeneralDraw) updateStepStatus('fetch', 'completed');
      
      // --- STEP 2: RESET ---
      if (isGeneralDraw) updateStepStatus('reset', 'processing');
      
      currentRegs = currentRegs.map(r => {
        if (r.userCorporation === corp) {
           // Se for sorteio geral, reseta tudo daquela corporação
           if (!specificVenueId && !specificDay) return { ...r, isWinner: false };
           // Se for específico, reseta só aquele dia/local
           if (r.venue === specificVenueId && r.day === specificDay) return { ...r, isWinner: false };
        }
        return r;
      });
      
      // Pequeno delay visual
      if (isGeneralDraw) {
        await new Promise(r => setTimeout(r, 500));
        updateStepStatus('reset', 'completed');
      }

      const statuses: UserStatus[] = ['Ativo', 'Inativo'];

      // --- LOOP DE SORTEIO ---
      // Se for geral, iteramos e atualizamos a UI a cada passo
      
      // Vamos criar um array de "tarefas" para iterar
      const tasks = [];
      VENUES.forEach(venue => {
        if (specificVenueId && venue.id !== specificVenueId) return;
        venue.days.forEach(day => {
          if (specificDay && day !== specificDay) return;
          tasks.push({ venue, day });
        });
      });

      for (const task of tasks) {
        const { venue, day } = task;
        const stepId = `${venue.id}_${day}`;
        
        if (isGeneralDraw) updateStepStatus(stepId, 'processing');

        // Simula processamento visual para o usuário ver a barra andando
        if (isGeneralDraw) await new Promise(r => setTimeout(r, 400));

        const key = `${venue.id}_${day}`;
        const quotas = localConfig.capacities[key];

        statuses.forEach(status => {
          const quotaKey = `${corp}_${status}` as keyof typeof quotas;
          const quota = quotas ? (quotas[quotaKey] as number) : 0;
          
          const candidates = currentRegs.filter(r => 
            r.venue === venue.id && 
            r.day === day && 
            r.userCorporation === corp &&
            r.userStatus === status
          );
          
          const shuffled = [...candidates].sort(() => 0.5 - Math.random());
          const winners = shuffled.slice(0, quota);
          
          winners.forEach(w => {
            const idx = currentRegs.findIndex(r => r.userId === w.userId);
            if (idx !== -1) currentRegs[idx].isWinner = true;
          });
        });

        if (isGeneralDraw) updateStepStatus(stepId, 'completed');
      }

      // --- STEP FINAL: SAVE ---
      if (isGeneralDraw) updateStepStatus('save', 'processing');
      await storage.updateWinnersBatch(currentRegs);
      setRegistrations(currentRegs); // Atualiza estado local
      if (isGeneralDraw) updateStepStatus('save', 'completed');
      
      // Fechar modal de progresso após 1s se for geral
      if (isGeneralDraw) {
         await new Promise(r => setTimeout(r, 1000));
         setShowProgressModal(false);
         setModalData({ isOpen: true, title: 'Sorteio Finalizado', message: 'Todo o processo foi concluído com sucesso.', type: 'success' });
      } else {
         const msg = `Sorteio realizado para ${specificDay}.`;
         setModalData({ isOpen: true, title: 'Sorteio Concluído', message: msg, type: 'success' });
      }

    } catch (error) {
      console.error(error);
      alert("Erro no sorteio.");
      if (isGeneralDraw) setShowProgressModal(false);
    } finally {
      setIsDrawing(false);
    }
  };

  const handleGeneralDraw = (corp: Corporation) => {
    setModalData({
      isOpen: true,
      title: 'Sorteio Geral',
      message: `ATENÇÃO: Isso realizará o sorteio para TODOS os dias e locais da ${corp}, apagando ganhadores anteriores do evento ${currentEvent.name}. O processo pode levar alguns segundos. Continuar?`,
      type: 'confirm',
      onConfirm: () => executeDraw(corp)
    });
  };

  const executeBailinhoDraw = async () => {
    // Define os steps do Bailinho
    const steps: DrawStep[] = [
      { id: 'fetch', label: 'Carregando Inscrições...', status: 'pending' },
      { id: 'reset', label: 'Resetando ganhadores anteriores', status: 'pending' },
      { id: 'process', label: 'Sorteando candidatos', status: 'pending' },
      { id: 'save', label: 'Salvando Resultado', status: 'pending' }
    ];

    setDrawSteps(steps);
    setShowProgressModal(true);
    setIsDrawing(true);

    try {
      // 1. Fetch
      updateStepStatus('fetch', 'processing');
      let currentRegs = await storage.getAllRegistrations(currentEvent.id);
      updateStepStatus('fetch', 'completed');

      // 2. Reset
      updateStepStatus('reset', 'processing');
      currentRegs = currentRegs.map(r => ({ ...r, isBailinhoWinner: false }));
      await new Promise(r => setTimeout(r, 500)); // Delay visual
      updateStepStatus('reset', 'completed');
      
      // 3. Process
      updateStepStatus('process', 'processing');
      await new Promise(r => setTimeout(r, 500)); // Delay visual para "suspense"

      const candidates = currentRegs.filter(r => r.optInBailinho);
      const shuffled = [...candidates].sort(() => 0.5 - Math.random());
      const winners = shuffled.slice(0, localConfig.bailinhoTotal);
      
      winners.forEach(w => {
         const idx = currentRegs.findIndex(r => r.userId === w.userId);
         if (idx !== -1) currentRegs[idx].isBailinhoWinner = true;
      });
      updateStepStatus('process', 'completed');

      // 4. Save
      updateStepStatus('save', 'processing');
      await storage.updateWinnersBatch(currentRegs);
      setRegistrations(currentRegs);
      updateStepStatus('save', 'completed');
      
      // Finalizar
      await new Promise(r => setTimeout(r, 1000));
      setShowProgressModal(false);
      setModalData({ isOpen: true, title: 'Bailinho Finalizado', message: 'Sorteio do Bailinho concluído com sucesso.', type: 'success' });

    } catch (e) {
      console.error(e);
      alert("Erro no sorteio do Bailinho.");
      setShowProgressModal(false);
    } finally {
      setIsDrawing(false);
    }
  };

  // --- Gestão de Usuários ---
  const handleSearchUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearching(true);
    setSelectedUserReg(null);
    const results = await storage.searchUsers(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  };

  const handleCheckUserRegistration = async (userId: string) => {
    setIsSearching(true);
    // Busca inscrição DO EVENTO ATUALMENTE SELECIONADO
    const reg = await storage.getUserRegistration(userId, currentEvent.id);
    setSelectedUserReg(reg);
    if (!reg) alert(`Usuário não possui inscrição em ${currentEvent.name}.`);
    setIsSearching(false);
  };

  const handleResetRegistration = (userId: string) => {
    setModalData({
      isOpen: true,
      title: 'Excluir Inscrição',
      message: 'Tem certeza que deseja apagar a inscrição deste usuário neste evento? Esta ação não pode ser desfeita.',
      type: 'confirm',
      onConfirm: async () => {
        try {
          await storage.deleteRegistration(userId, currentEvent.id);
          setSelectedUserReg(null);
          // Pequeno delay para garantir que o modal anterior fechou e o usuário perceba a ação
          setTimeout(() => {
             setModalData({ isOpen: true, title: 'Sucesso', message: 'Inscrição removida com sucesso.', type: 'success' });
          }, 300);
        } catch (e) {
          console.error(e);
          setModalData({ isOpen: true, title: 'Erro', message: 'Não foi possível apagar a inscrição.', type: 'error' });
        }
      }
    });
  };

  // --- Salvar Nova Senha ---
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    
    if (newPassword.length < 6) {
      setPasswordError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas não coincidem.');
      return;
    }

    setIsSavingPassword(true);
    try {
      await storage.updatePassword(user.id, newPassword);
      // Atualiza visualmente para fechar o modal (em um app real, atualizaríamos o contexto global)
      user.custom_password = newPassword; 
      setShowPasswordModal(false);
      setModalData({ isOpen: true, title: 'Senha Atualizada', message: 'Sua senha de administrador foi definida com sucesso.', type: 'success' });
    } catch (error) {
      setPasswordError('Erro ao salvar senha. Tente novamente.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  // --- Download Modelo CSV ---
  const handleDownloadTemplate = () => {
    // Cabeçalho e exemplos (id, name, cpf, role, status, corporation, posto)
    const csvContent = 
      "id,name,cpf,role,status,corporation,posto\n" +
      "304567891,MARIA SILVA,12345678900,USER,Ativo,PM,SD PM\n" +
      "101234567,JOAO SANTOS,98765432100,USER,Inativo,PM,SGT PM\n" +
      "207890123,CARLOS SOUZA,45678912300,USER,Ativo,BM,CB BM";

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "modelo_importacao_usuarios.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Upload CSV (Usuários são globais, não dependem do evento) ---
  const handleFileUpload = () => {
    if (!uploadFile) return;
    setIsUploading(true);
    Papa.parse(uploadFile, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const users: User[] = results.data.map((row: any) => {
            // Sanitização solicitada: Remover pontos e traços
            const cleanId = row.id ? String(row.id).replace(/[.-]/g, '').trim() : '';
            const cleanCpf = row.cpf ? String(row.cpf).replace(/[.-]/g, '').trim() : '';

            return {
              id: cleanId,
              name: row.name ? row.name.toUpperCase() : '',
              cpf: cleanCpf,
              role: row.role || 'USER',
              status: row.status || 'Ativo',
              corporation: row.corporation || 'PM',
              posto: row.posto
            };
          }).filter((u: User) => u.id && u.name); // Filtra linhas vazias ou inválidas

          await storage.bulkUpsertUsers(users);
          setModalData({ isOpen: true, title: 'Sucesso', message: 'Usuários importados com sucesso. IDs e CPFs foram higienizados.', type: 'success' });
        } catch (error) {
          console.error(error);
          alert('Erro no CSV: Verifique se as colunas correspondem ao modelo.');
        } finally {
          setIsUploading(false);
        }
      }
    });
  };

  const updateCapacity = (key: string, field: keyof CapacityQuota, val: string) => {
    const n = parseInt(val) || 0;
    const current = localConfig.capacities[key] || { PM_Ativo: 0, PM_Inativo: 0, BM_Ativo: 0, BM_Inativo: 0 };
    setLocalConfig({
      ...localConfig,
      capacities: { ...localConfig.capacities, [key]: { ...current, [field]: n } }
    });
  };

  const handleSaveConfig = async () => {
    await storage.saveEventConfig(currentEvent.id, localConfig);
    // Atualiza o objeto currentEvent local
    setCurrentEvent({ ...currentEvent, config: localConfig });
    setModalData({ isOpen: true, title: 'Salvo', message: `Configurações de ${currentEvent.name} atualizadas.`, type: 'success' });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 relative">
      <Modal 
        isOpen={modalData.isOpen}
        onClose={closeModals}
        onConfirm={modalData.onConfirm}
        title={modalData.title}
        message={modalData.message}
        type={modalData.type}
      />

      {/* --- MODAL DE PROGRESSO DO SORTEIO --- */}
      {showProgressModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-md">
           <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden p-0 animate-in zoom-in-95 flex flex-col max-h-[90vh]">
              <div className="bg-[#002d62] p-6 text-white text-center">
                 <Wand2 className="mx-auto mb-2 animate-pulse text-yellow-400" size={40} />
                 <h3 className="text-xl font-black uppercase">Processando Sorteio</h3>
                 <p className="text-sm opacity-80">Por favor, não feche a janela.</p>
              </div>
              <div className="p-6 overflow-y-auto flex-1 space-y-3">
                 {drawSteps.map(step => (
                    <div key={step.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                       <span className={`text-sm font-bold ${step.status === 'pending' ? 'text-slate-400' : 'text-slate-800'}`}>
                         {step.label}
                       </span>
                       <div>
                          {step.status === 'pending' && <Hourglass className="text-slate-300" size={18} />}
                          {step.status === 'processing' && <Loader2 className="animate-spin text-blue-600" size={18} />}
                          {step.status === 'completed' && <CheckCircle className="text-green-600 animate-in zoom-in" size={18} />}
                          {step.status === 'error' && <XCircle className="text-red-600" size={18} />}
                       </div>
                    </div>
                 ))}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-200 text-center">
                 <p className="text-xs text-slate-400 font-bold uppercase">Aguarde a finalização...</p>
              </div>
           </div>
        </div>
      )}

      {/* --- MODAL DE TROCA DE SENHA OBRIGATÓRIA --- */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-md">
           <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden p-8 animate-in zoom-in-95">
              <div className="text-center mb-6">
                <div className="bg-red-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <LockKeyhole className="text-red-600" size={32} />
                </div>
                <h3 className="text-2xl font-black text-slate-800 uppercase">Primeiro Acesso</h3>
                <p className="text-slate-500 mt-2">Por segurança, você deve definir uma senha pessoal para o perfil de <strong>Administrador</strong>.</p>
              </div>

              <form onSubmit={handleSavePassword} className="space-y-4">
                <div>
                   <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nova Senha</label>
                   <input 
                     type="password" 
                     className="w-full p-3 border rounded-xl focus:ring-2 focus:ring-red-500 outline-none" 
                     value={newPassword}
                     onChange={e => setNewPassword(e.target.value)}
                     placeholder="Mínimo 6 caracteres"
                     required
                   />
                </div>
                <div>
                   <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Confirmar Senha</label>
                   <input 
                     type="password" 
                     className="w-full p-3 border rounded-xl focus:ring-2 focus:ring-red-500 outline-none" 
                     value={confirmPassword}
                     onChange={e => setConfirmPassword(e.target.value)}
                     placeholder="Repita a senha"
                     required
                   />
                </div>
                
                {passwordError && (
                  <div className="p-3 bg-red-50 text-red-600 text-sm font-bold rounded-lg border border-red-200">
                    {passwordError}
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={isSavingPassword}
                  className="w-full py-4 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl shadow-lg mt-4 flex justify-center"
                >
                  {isSavingPassword ? <Loader2 className="animate-spin" /> : 'DEFINIR SENHA E ACESSAR'}
                </button>
              </form>
           </div>
        </div>
      )}

      <aside className="lg:col-span-1 space-y-2">
        <div className="bg-slate-800 text-white p-4 rounded-xl mb-4 shadow-lg">
          <p className="text-[10px] font-bold opacity-50 uppercase tracking-widest">Gerenciando Evento</p>
          <h2 className="text-xl font-bold truncate">{currentEvent.name}</h2>
          <div className="flex items-center gap-2 mt-2">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${currentEvent.isActive ? 'bg-green-500 text-white' : 'bg-slate-600 text-slate-300'}`}>
              {currentEvent.isActive ? 'Evento Ativo (Online)' : 'Rascunho / Histórico'}
            </span>
          </div>
        </div>

        <button onClick={() => setActiveTab('lottery')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all ${activeTab === 'lottery' ? 'bg-[#002d62] text-white shadow-lg' : 'bg-white hover:bg-slate-100'}`}><Trophy size={20} /> Realizar Sorteio</button>
        <button onClick={() => setActiveTab('stats')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all ${activeTab === 'stats' ? 'bg-[#002d62] text-white' : 'bg-white hover:bg-slate-100'}`}><Users size={20} /> Estatísticas</button>
        <button onClick={() => setActiveTab('config')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all ${activeTab === 'config' ? 'bg-[#002d62] text-white' : 'bg-white hover:bg-slate-100'}`}><Settings size={20} /> Vagas e Prazos</button>
        
        <div className="pt-4 border-t border-slate-200 mt-4">
          <p className="px-4 text-xs font-bold text-slate-400 uppercase mb-2">Administração Avançada</p>
          <button onClick={() => setActiveTab('events')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all mb-2 ${activeTab === 'events' ? 'bg-[#002d62] text-white' : 'bg-white hover:bg-slate-100'}`}><CalendarPlus size={20} /> Gerenciar Eventos</button>
          <button onClick={() => setActiveTab('users')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all mb-2 ${activeTab === 'users' ? 'bg-[#002d62] text-white' : 'bg-white hover:bg-slate-100'}`}><Search size={20} /> Buscar Usuários</button>
          <button onClick={() => setActiveTab('database')} className={`w-full flex items-center gap-3 p-4 rounded-xl font-bold transition-all ${activeTab === 'database' ? 'bg-[#002d62] text-white' : 'bg-white hover:bg-slate-100'}`}><Database size={20} /> Base de Dados</button>
        </div>
      </aside>

      <div className="lg:col-span-3">
        {/* --- ABA EVENTOS --- */}
        {activeTab === 'events' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
               <h3 className="text-xl font-black text-slate-800 mb-4 flex items-center gap-2"><CalendarPlus className="text-blue-600" /> Criar Novo Evento</h3>
               <div className="flex gap-4 items-end">
                 <div className="flex-1">
                   <label className="text-xs font-bold text-slate-500 uppercase">Nome do Evento</label>
                   <input type="text" className="w-full p-2 border rounded-lg" placeholder="Ex: Espaço Folia 2027" value={newEventName} onChange={e => setNewEventName(e.target.value)} />
                 </div>
                 <div className="w-32">
                   <label className="text-xs font-bold text-slate-500 uppercase">Ano</label>
                   <input type="number" className="w-full p-2 border rounded-lg" value={newEventYear} onChange={e => setNewEventYear(parseInt(e.target.value))} />
                 </div>
                 <button onClick={handleCreateEvent} className="bg-green-600 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-green-700">Criar</button>
               </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
              <h3 className="text-xl font-black text-slate-800 mb-4">Eventos Existentes</h3>
              <div className="space-y-3">
                {availableEvents.map(ev => (
                  <div key={ev.id} className={`flex items-center justify-between p-4 rounded-xl border ${currentEvent.id === ev.id ? 'bg-blue-50 border-blue-300' : 'bg-slate-50 border-slate-200'}`}>
                    <div>
                      <h4 className="font-bold text-lg">{ev.name}</h4>
                      <p className="text-xs text-slate-500">Ano: {ev.year} | ID: {ev.id.substring(0,8)}...</p>
                    </div>
                    <div className="flex items-center gap-2">
                       {ev.isActive ? (
                         <span className="flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold"><CheckCircle size={12} /> ATIVO NO APP</span>
                       ) : (
                         <button onClick={() => handleActivateEvent(ev)} className="px-3 py-1 bg-slate-200 text-slate-600 hover:bg-slate-300 rounded-full text-xs font-bold flex items-center gap-1"><Power size={12} /> Ativar</button>
                       )}
                       
                       <button 
                         onClick={() => { setCurrentEvent(ev); setActiveTab('lottery'); }}
                         className="px-4 py-2 bg-[#002d62] text-white rounded-lg font-bold text-sm hover:bg-blue-800"
                       >
                         Gerenciar
                       </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* --- ABA ESTATÍSTICAS (NOVO COMPONENTE) --- */}
        {activeTab === 'stats' && (
          <StatsDashboard 
            currentEvent={currentEvent} 
            onStatsUpdated={(updatedEvent) => setCurrentEvent(updatedEvent)} 
          />
        )}

        {/* --- ABA SORTEIO --- */}
        {activeTab === 'lottery' && (
          <div className="space-y-6">
            {isLoadingRegs ? (
               <div className="p-12 text-center bg-white rounded-2xl"><Loader2 className="animate-spin mx-auto text-blue-600" size={48} /></div>
            ) : (
            <>
            {/* Header da Aba */}
            <div className="flex justify-between items-end pb-2 border-b border-slate-200">
               <div>
                 <p className="text-xs font-bold text-slate-400 uppercase">Contexto</p>
                 <h2 className="text-2xl font-black text-[#002d62]">{currentEvent.name}</h2>
               </div>
               <div className="text-right">
                 <p className="text-xs font-bold text-slate-400 uppercase">Inscritos Totais</p>
                 <p className="text-xl font-black">{registrations.length}</p>
               </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200 space-y-6">
              <div className="flex items-center gap-3 border-b pb-4">
                <Baby className="text-pink-600" size={32} />
                <div>
                  <h3 className="text-xl font-black text-slate-800 uppercase">Sorteio Bailinho</h3>
                </div>
              </div>
              <div className="flex items-center gap-4 bg-pink-50 p-4 rounded-xl border border-pink-100">
                <div className="flex-1">
                   <p className="text-sm font-bold text-pink-900">Vagas: {localConfig.bailinhoTotal}</p>
                   <p className="text-[11px] text-pink-700">Contemplados: {registrations.filter(r => r.isBailinhoWinner).length}</p>
                </div>
                {/* Botões do Bailinho */}
                <button 
                  onClick={() => setModalData({ isOpen: true, title: 'Bailinho', message: 'Sortear Bailinho Infantil? Os dados antigos serão apagados.', type: 'confirm', onConfirm: executeBailinhoDraw })} 
                  disabled={isDrawing} 
                  className="bg-pink-600 text-white px-4 py-2 rounded font-bold hover:bg-pink-700 flex items-center gap-2"
                >
                  <Trophy size={16} /> SORTEAR
                </button>
                <button 
                  onClick={() => generateBailinhoListPDF(registrations)} 
                  disabled={registrations.filter(r => r.isBailinhoWinner).length === 0}
                  className={`p-2 border rounded transition-all ${
                     registrations.filter(r => r.isBailinhoWinner).length > 0 
                     ? 'bg-white text-pink-600 border-pink-200 hover:bg-pink-50'
                     : 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'
                  }`}
                  title={registrations.filter(r => r.isBailinhoWinner).length > 0 ? "Baixar PDF Bailinho" : "Realize o sorteio primeiro"}
                >
                  <Download size={20} />
                </button>
              </div>
            </div>

            {/* Selector Corp */}
            <div className="bg-white p-2 rounded-2xl shadow-sm border border-slate-200 flex gap-1">
              <button onClick={() => setActiveCorp('PM')} className={`flex-1 py-3 rounded-xl font-black text-sm ${activeCorp === 'PM' ? 'bg-[#002d62] text-white' : 'text-slate-400'}`}>GESTÃO PMBA</button>
              <button onClick={() => setActiveCorp('BM')} className={`flex-1 py-3 rounded-xl font-black text-sm ${activeCorp === 'BM' ? 'bg-red-700 text-white' : 'text-slate-400'}`}>GESTÃO CBMBA</button>
            </div>

            {/* Painel Principal */}
            <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200 space-y-6">
              <div className="flex justify-between items-center border-b pb-6">
                <h3 className="text-2xl font-black text-slate-800 uppercase">Sorteio {activeCorp}</h3>
                <button onClick={() => handleGeneralDraw(activeCorp)} disabled={isDrawing} className={`px-6 py-3 rounded-xl font-black text-white shadow-xl ${activeCorp === 'PM' ? 'bg-blue-600' : 'bg-red-600'}`}>SORTEIO GERAL</button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {VENUES.map(venue => (
                  <div key={venue.id} className="space-y-4">
                    <h4 className="font-black text-xs text-slate-400 uppercase flex items-center gap-2"><MapPin size={14} /> {venue.name}</h4>
                    <div className="space-y-3">
                      {venue.days.map(day => {
                        const key = `${venue.id}_${day}`;
                        const winners = registrations.filter(r => r.venue === venue.id && r.day === day && r.userCorporation === activeCorp && r.isWinner);
                        const quota = localConfig.capacities[key] || { PM_Ativo: 0, PM_Inativo: 0, BM_Ativo: 0, BM_Inativo: 0 };
                        const hasWinners = winners.length > 0;

                        return (
                          <div key={day} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
                            <div className="space-y-1">
                              <span className="font-black text-slate-800">{day}</span>
                              <div className="flex flex-col gap-1 text-[10px] font-bold">
                                <span className="text-blue-600">ATIVOS: {winners.filter(w => w.userStatus === 'Ativo').length} / {quota[`${activeCorp}_Ativo` as keyof CapacityQuota]}</span>
                                <span className="text-orange-600">INATIVOS: {winners.filter(w => w.userStatus === 'Inativo').length} / {quota[`${activeCorp}_Inativo` as keyof CapacityQuota]}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                                {/* Botão de Sorteio Individual */}
                                <button 
                                  onClick={() => setModalData({
                                    isOpen: true, 
                                    title: 'Sorteio Específico', 
                                    message: `Deseja realizar o sorteio APENAS para ${venue.name} no dia ${day}?`,
                                    type: 'confirm',
                                    onConfirm: () => executeDraw(activeCorp, venue.id, day)
                                  })}
                                  disabled={isDrawing}
                                  className="p-2 bg-blue-50 text-blue-600 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50"
                                  title="Sortear apenas este dia"
                                >
                                  <Trophy size={16} />
                                </button>

                                {/* Botão de Download Condicional */}
                                <button 
                                  onClick={() => generateDailyListPDF(activeCorp, venue.id, day, registrations, currentEvent.name, currentEvent.year)} 
                                  disabled={!hasWinners}
                                  className={`p-2 border rounded transition-all ${
                                    hasWinners 
                                    ? 'bg-white text-green-600 border-green-200 hover:bg-green-50 hover:shadow' 
                                    : 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'
                                  }`}
                                  title={hasWinners ? "Baixar Lista PDF" : "Realize o sorteio primeiro para baixar"}
                                >
                                  <Download size={16} />
                                </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </>
            )}
          </div>
        )}

        {/* --- ABA CONFIG --- */}
        {activeTab === 'config' && (
           <div className="space-y-8 bg-white p-8 rounded-2xl shadow-lg border border-slate-200">
             <div className="flex justify-between items-center border-b pb-6">
              <div>
                <h3 className="text-2xl font-black text-slate-800">CONFIGURAÇÃO: {currentEvent.name}</h3>
                <p className="text-sm text-slate-500">Defina vagas e prazos para este evento específico.</p>
              </div>
              <button onClick={handleSaveConfig} className="bg-green-600 hover:bg-green-700 text-white px-8 py-3 rounded-xl font-black shadow-lg"><Save size={20} /> SALVAR</button>
            </div>
            <div className="bg-pink-50 p-6 rounded-2xl border border-pink-200">
               <label className="text-[10px] font-black text-pink-700 uppercase">Vagas Bailinho</label>
               <input type="number" value={localConfig.bailinhoTotal} onChange={(e) => setLocalConfig({...localConfig, bailinhoTotal: parseInt(e.target.value) || 0})} className="w-full p-2 mt-2 border border-pink-300 rounded-lg" />
            </div>
            {/* ... (Resto do UI de Capacidades identico ao anterior, usando localConfig) ... */}
            <div className="space-y-6">
              {VENUES.map(v => (
                <div key={v.id}>
                  <h5 className="font-black text-slate-700 mb-2">{v.name}</h5>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {v.days.map(day => {
                       const key = `${v.id}_${day}`;
                       const q = localConfig.capacities[key] || { PM_Ativo: 0, PM_Inativo: 0, BM_Ativo: 0, BM_Inativo: 0 };
                       return (
                         <div key={day} className="p-4 bg-slate-50 border rounded-xl">
                            <p className="font-bold text-xs mb-2">{day}</p>
                            <div className="grid grid-cols-2 gap-2">
                               <div><label className="text-[8px] font-bold">PM ATIVOS</label><input type="number" className="w-full text-xs p-1 border rounded" value={q.PM_Ativo} onChange={e => updateCapacity(key, 'PM_Ativo', e.target.value)} /></div>
                               <div><label className="text-[8px] font-bold">PM INATIVOS</label><input type="number" className="w-full text-xs p-1 border rounded" value={q.PM_Inativo} onChange={e => updateCapacity(key, 'PM_Inativo', e.target.value)} /></div>
                               <div><label className="text-[8px] font-bold">BM ATIVOS</label><input type="number" className="w-full text-xs p-1 border rounded" value={q.BM_Ativo} onChange={e => updateCapacity(key, 'BM_Ativo', e.target.value)} /></div>
                               <div><label className="text-[8px] font-bold">BM INATIVOS</label><input type="number" className="w-full text-xs p-1 border rounded" value={q.BM_Inativo} onChange={e => updateCapacity(key, 'BM_Inativo', e.target.value)} /></div>
                            </div>
                         </div>
                       )
                    })}
                  </div>
                </div>
              ))}
            </div>
           </div>
        )}

        {/* --- Outras abas (Users, Stats, Database) mantêm-se similares, apenas usando currentEvent.id nas chamadas --- */}
        {activeTab === 'users' && (
           <div className="bg-white p-8 rounded-2xl shadow-lg border border-slate-200 space-y-6">
             <h3 className="text-xl font-bold">Buscar Usuário em {currentEvent.name}</h3>
             <form onSubmit={handleSearchUsers} className="flex gap-2">
               <input type="text" placeholder="Nome ou Matrícula..." className="flex-1 p-3 border rounded-xl" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
               <button type="submit" disabled={isSearching} className="bg-blue-600 text-white px-6 rounded-xl font-bold">Buscar</button>
             </form>
             <div className="space-y-4">
                {searchResults.map(u => (
                  <div key={u.id} className="p-4 border rounded-xl flex justify-between bg-slate-50">
                    <div><p className="font-bold">{u.name}</p><p className="text-xs">{u.id}</p></div>
                    <button onClick={() => handleCheckUserRegistration(u.id)} className="text-blue-600 font-bold text-sm">Ver Inscrição</button>
                  </div>
                ))}
             </div>
             {selectedUserReg && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl mt-4">
                  <p className="font-bold text-blue-900">Inscrição encontrada: {selectedUserReg.venue} - {selectedUserReg.day}</p>
                  <button onClick={() => handleResetRegistration(selectedUserReg.userId)} className="mt-2 text-red-600 font-bold text-sm flex items-center gap-1"><Trash2 size={16}/> Apagar</button>
                </div>
             )}
           </div>
        )}

        {activeTab === 'database' && (
          <div className="bg-white p-8 rounded-2xl shadow-lg border border-slate-200">
             <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">Base de Dados de Usuários</h3>
                <button 
                  onClick={handleDownloadTemplate}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-700 text-sm font-bold hover:bg-slate-200 transition-all"
                >
                   <FileDown size={16} /> Baixar Modelo CSV
                </button>
             </div>
             
             <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 mb-6">
                <p className="text-sm text-blue-800">
                   <strong>Instruções:</strong> Utilize o modelo acima para formatar sua planilha. 
                   A base de dados é unificada para todos os eventos. 
                   A coluna <strong>CPF</strong> será utilizada como senha no primeiro acesso se o usuário não tiver senha customizada.
                </p>
             </div>

             <label className="block text-sm font-bold text-slate-500 uppercase mb-2">Selecione o arquivo preenchido</label>
             <input type="file" accept=".csv" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} className="mb-4 block w-full text-sm text-slate-500 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer bg-slate-50 rounded-xl border border-slate-200"/>
             
             <button onClick={handleFileUpload} disabled={!uploadFile || isUploading} className="bg-green-600 text-white px-6 py-4 rounded-xl font-bold w-full shadow-lg hover:bg-green-700 disabled:bg-slate-300 disabled:text-slate-500 transition-all flex justify-center">
                {isUploading ? <Loader2 className="animate-spin" /> : 'IMPORTAR USUÁRIOS'}
             </button>
          </div>
        )}

      </div>
    </div>
  );
};

export default AdminDashboard;
