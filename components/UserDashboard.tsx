
import React, { useState, useEffect } from 'react';
import { User, Registration, Event, VenueOption } from '../types';
import { storage } from '../services/storage';
import { VENUES, BAILINHO_DATE, WEEKDAYS_MAP } from '../constants';
import { Calendar, MapPin, CheckCircle, Info, Ticket, ShieldAlert, User as UserIcon, Building2, Medal, Loader2, FileText, ExternalLink, X } from 'lucide-react';

interface UserDashboardProps {
  user: User;
  onLogout: () => void;
  activeEvent: Event; // Agora recebe o evento inteiro
}

const UserDashboard: React.FC<UserDashboardProps> = ({ user, activeEvent }) => {
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<VenueOption | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [optInBailinho, setOptInBailinho] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // States para o Modal de Termos
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const isExpired = new Date() > new Date(activeEvent.config.deadline);

  useEffect(() => {
    const loadReg = async () => {
      setIsLoadingData(true);
      // Busca inscrição específica deste evento
      const reg = await storage.getUserRegistration(user.id, activeEvent.id);
      if (reg) {
        setRegistration(reg);
      }
      setIsLoadingData(false);
    };
    loadReg();
  }, [user.id, activeEvent.id]);

  // Abre o modal em vez de enviar direto
  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue || !selectedDay) return;
    setShowTermsModal(true);
  };

  // Envio real após aceitar os termos
  const handleFinalSubmit = async () => {
    if (!termsAccepted) return;
    
    setIsSubmitting(true);
    const newReg: Registration = {
      userId: user.id,
      eventId: activeEvent.id, // Salva com o ID do evento ativo
      userName: user.name,
      userPosto: user.posto,
      userStatus: user.status,
      userCorporation: user.corporation,
      venue: selectedVenue!.id, // Non-null assertion pois já validamos no handlePreSubmit
      day: selectedDay,
      optInBailinho,
      registrationDate: new Date().toISOString(),
      isWinner: false,
      isBailinhoWinner: false,
    };

    try {
      await storage.saveRegistration(newReg);
      setRegistration(newReg);
      setShowTermsModal(false); // Fecha o modal
    } catch (err) {
      alert("Erro ao salvar inscrição. Tente novamente.");
      console.error(err);
      setIsSubmitting(false); // Só para o loading se der erro, senão o componente desmonta/muda estado
    }
  };

  if (isLoadingData) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="animate-spin text-blue-600" size={48} />
      </div>
    );
  }

  if (registration) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="bg-white p-8 rounded-2xl shadow-lg border border-green-100 text-center">
          <div className="bg-green-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="text-green-600" size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Inscrição Confirmada!</h2>
          <p className="text-slate-600 mb-6 font-medium">{activeEvent.name}</p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
             <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-400 uppercase mb-1">Posto/Graduação</p>
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <Medal size={16} className="text-blue-600" />
                {registration.userPosto}
              </div>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-400 uppercase mb-1">Local Escolhido</p>
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <MapPin size={16} className="text-blue-600" />
                {registration.venue === 'ONDINA' ? 'Espaço Folia - Ondina' : 'Espaço Folia - Aflitos'}
              </div>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-400 uppercase mb-1">Dia Escolhido</p>
              <div className="flex flex-col text-slate-800 font-semibold">
                <div className="flex items-center gap-2">
                   <Calendar size={16} className="text-blue-600" />
                   {registration.day}
                </div>
                <span className="text-xs text-slate-500 ml-6">{WEEKDAYS_MAP[registration.day]}</span>
              </div>
            </div>
            {registration.optInBailinho && (
              <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                <div className="flex items-center gap-2 text-blue-800 font-semibold">
                  <Ticket size={18} className="text-blue-600" />
                  Bailinho Infantil (Sim)
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800 flex items-start gap-3">
            <Info className="shrink-0 mt-0.5" size={18} />
            <p className="text-left leading-relaxed">
              O sorteio será realizado após o encerramento do período de inscrições em 
              <strong> {new Date(activeEvent.config.deadline).toLocaleDateString('pt-BR')}</strong>. 
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isExpired) {
    return (
      <div className="max-w-md mx-auto bg-white p-8 rounded-2xl shadow-lg border border-slate-200 text-center">
        <ShieldAlert size={48} className="mx-auto text-slate-400 mb-4" />
        <h2 className="text-xl font-bold mb-2">Prazo Encerrado</h2>
        <p className="text-slate-500">O período de inscrições para <strong>{activeEvent.name}</strong> finalizou.</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto relative">
      
      {/* MODAL DE TERMOS E CONDIÇÕES */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            
            {/* Header Modal */}
            <div className="bg-blue-600 p-6 flex justify-between items-start">
              <div>
                <h3 className="text-xl font-black text-white flex items-center gap-2">
                  <FileText className="text-blue-200" /> Termos de Uso
                </h3>
                <p className="text-blue-100 text-xs mt-1">Leia com atenção antes de confirmar.</p>
              </div>
              <button 
                onClick={() => setShowTermsModal(false)} 
                className="text-white/70 hover:text-white transition-colors"
                disabled={isSubmitting}
              >
                <X size={24} />
              </button>
            </div>

            {/* Conteúdo Scrollável */}
            <div className="p-6 overflow-y-auto">
              <div className="prose prose-sm text-slate-600">
                <p className="font-bold text-slate-800 mb-4">
                  Prezado(a) {user.posto} {user.name.split(' ')[0]},
                </p>
                <p className="mb-4">
                  Ao confirmar sua inscrição no <strong>{activeEvent.name}</strong>, você declara estar ciente e de acordo com as seguintes condições:
                </p>
                <ul className="list-disc pl-5 space-y-2 mb-6 text-xs text-slate-500 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <li>
                    A inscrição não garante a vaga, estando sujeita ao sorteio conforme a disponibilidade de cotas por posto/graduação.
                  </li>
                  <li>
                    É de responsabilidade do militar acompanhar o resultado do sorteio e, caso contemplado, realizar a retirada da camisa (abadá) nos locais e horários estipulados pela organização.
                  </li>
                  <li>
                    O não comparecimento para a retirada da camisa dentro do prazo acarretará no <strong>cancelamento imediato</strong> da vaga.
                  </li>
                </ul>

                <a 
                  href="https://espaco-folia.vercel.app/#baile" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-4 bg-blue-50 text-blue-800 rounded-xl border border-blue-200 hover:bg-blue-100 transition-colors group mb-6"
                >
                   <div className="bg-white p-2 rounded-lg shadow-sm">
                      <ExternalLink size={20} className="text-blue-600" />
                   </div>
                   <div>
                      <p className="font-bold text-sm">Regulamento Completo</p>
                      <p className="text-xs opacity-70">Clique para ler os Termos e Condições no site oficial.</p>
                   </div>
                </a>
              </div>
            </div>

            {/* Footer Fixo */}
            <div className="p-6 bg-slate-50 border-t border-slate-200">
               <label className="flex items-start gap-3 cursor-pointer mb-6 select-none">
                 <div className="relative flex items-center">
                    <input 
                      type="checkbox" 
                      className="peer h-6 w-6 cursor-pointer appearance-none rounded-md border border-slate-300 transition-all checked:border-blue-600 checked:bg-blue-600 hover:border-blue-400"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                    />
                     <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-checked:opacity-100">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                     </div>
                 </div>
                 <span className="text-sm font-semibold text-slate-700 leading-tight pt-0.5">
                   Li e concordo com as regras de participação e os prazos estabelecidos.
                 </span>
               </label>

               <button
                  onClick={handleFinalSubmit}
                  disabled={!termsAccepted || isSubmitting}
                  className="w-full py-4 bg-green-600 hover:bg-green-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-xl font-bold text-lg shadow-lg transition-all active:scale-95 flex justify-center items-center gap-2"
                >
                  {isSubmitting ? <Loader2 className="animate-spin" /> : <CheckCircle />}
                  {isSubmitting ? 'Processando...' : 'CONFIRMAR INSCRIÇÃO'}
                </button>
            </div>

          </div>
        </div>
      )}

      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-[#002d62]">{user.posto} {user.name.split(' ')[0]}</h2>
          <p className="text-slate-500 font-medium">Inscrição para: <span className="text-blue-600 font-bold">{activeEvent.name}</span></p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-4 py-2 bg-[#002d62] rounded-full border border-blue-900 shadow-sm">
             <Building2 size={16} className="text-yellow-400" />
             <span className="text-xs font-bold text-white uppercase tracking-tight">{user.corporation === 'PM' ? 'PMBA' : 'CBMBA'}</span>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-full border border-slate-200 shadow-sm">
             <UserIcon size={16} className="text-slate-500" />
             <span className="text-xs font-bold text-slate-600 uppercase tracking-tight">Status: <span className={user.status === 'Ativo' ? 'text-green-600' : 'text-orange-600'}>{user.status}</span></span>
          </div>
        </div>
      </div>

      <form onSubmit={handlePreSubmit} className="space-y-8">
        <section>
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-700">
            <MapPin size={20} className="text-blue-600" />
            Passo 1: Selecione o Camarote
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {VENUES.map(v => (
              <button
                key={v.id}
                type="button"
                onClick={() => { setSelectedVenue(v); setSelectedDay(''); }}
                className={`p-6 rounded-2xl border-2 text-left transition-all ${
                  selectedVenue?.id === v.id 
                    ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-100' 
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <h4 className="font-bold text-lg mb-1">{v.name}</h4>
                <p className="text-sm text-slate-500">
                  {v.id === 'ONDINA' ? 'Ondina, percurso Barra-Ondina' : 'Aflitos (Campo Grande), centro'}
                </p>
              </button>
            ))}
          </div>
        </section>

        {selectedVenue && (
          <section className="animate-in fade-in duration-500">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-700">
              <Calendar size={20} className="text-blue-600" />
              Passo 2: Escolha o Dia (Somente 1 dia permitido)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {selectedVenue.days.map(day => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`flex flex-col items-center justify-center py-4 px-4 rounded-xl border-2 transition-all ${
                    selectedDay === day
                      ? 'border-blue-600 bg-blue-600 text-white shadow-lg scale-105'
                      : 'border-slate-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <span className="text-lg font-black">{day}</span>
                  <span className={`text-[10px] uppercase font-bold ${selectedDay === day ? 'text-blue-100' : 'text-slate-400'}`}>
                    {WEEKDAYS_MAP[day]}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-700">
            <Ticket size={20} className="text-pink-600" />
            Passo 3: Opções Adicionais
          </h3>
          <label className="flex items-center gap-4 p-5 bg-white rounded-2xl border-2 border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
            <input 
              type="checkbox" 
              checked={optInBailinho}
              onChange={(e) => setOptInBailinho(e.target.checked)}
              className="w-6 h-6 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <div>
              <p className="font-bold text-slate-800">Desejo concorrer ao Bailinho Infantil</p>
              <p className="text-sm text-slate-500">Sábado, {BAILINHO_DATE} no Espaço Aflitos. (Opcional)</p>
            </div>
          </label>
        </section>

        <div className="pt-6">
          <button
            type="submit"
            disabled={!selectedVenue || !selectedDay}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-2xl font-bold text-xl shadow-xl transition-all active:scale-95 flex justify-center items-center gap-2"
          >
             <span>Prosseguir</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default UserDashboard;
