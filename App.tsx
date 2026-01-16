
import React, { useState, useEffect } from 'react';
import { User, Event } from './types';
import { storage } from './services/storage';
import Login from './components/Login';
import UserDashboard from './components/UserDashboard';
import AdminDashboard from './components/AdminDashboard';
import { Loader2, UserCircle, LayoutDashboard, ShieldCheck } from 'lucide-react';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdminMode, setIsAdminMode] = useState(false);
  
  // Estado para controlar erro na logo
  const [logoError, setLogoError] = useState(false);
  
  // Estado para permitir que o Admin veja a tela de usuário para se inscrever
  const [adminViewAsUser, setAdminViewAsUser] = useState(false);
  
  // Estado para o evento ativo
  const [activeEvent, setActiveEvent] = useState<Event | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    // Carregar o evento ATIVO ao iniciar
    const loadSystem = async () => {
      try {
        const evt = await storage.getActiveEvent();
        if (evt) {
          setActiveEvent(evt);
        } else {
          console.warn("Nenhum evento ativo encontrado. O Admin deve criar/ativar um.");
        }
      } catch (e) {
        console.error("Falha ao carregar sistema", e);
      } finally {
        setIsInitializing(false);
      }
    };
    loadSystem();
  }, []);

  const handleLogout = () => {
    setCurrentUser(null);
    setIsAdminMode(false);
    setAdminViewAsUser(false);
  };

  const renderContent = () => {
    if (isInitializing) {
      return (
        <div className="flex flex-col items-center justify-center h-[60vh] text-slate-400">
           <Loader2 size={48} className="animate-spin mb-4" />
           <p>Conectando ao sistema...</p>
        </div>
      );
    }

    // Se não houver evento ativo, apenas Admin pode logar para configurar
    if (!activeEvent && !isAdminMode && !currentUser) {
       return (
         <div className="max-w-md mx-auto mt-12 bg-white p-8 rounded-2xl shadow-lg text-center">
            <h2 className="text-xl font-bold text-slate-800 mb-2">Sistema em Manutenção</h2>
            <p className="text-slate-500 mb-6">Nenhum evento está ativo no momento. Por favor, aguarde.</p>
            <button onClick={() => setIsAdminMode(true)} className="text-blue-600 underline text-sm">Acesso Administrativo</button>
         </div>
       )
    }

    if (!currentUser) {
      return (
        <Login 
          onLogin={(user) => setCurrentUser(user)} 
          isAdminLogin={isAdminMode} 
          toggleAdmin={() => setIsAdminMode(!isAdminMode)}
        />
      );
    }

    // Se o usuário é ADMIN e NÃO escolheu ver como usuário, mostra o dashboard admin
    if (currentUser.role === 'ADMIN' && !adminViewAsUser) {
      return (
        <AdminDashboard 
          user={currentUser} 
          onLogout={handleLogout} 
          // Se não tiver evento ativo, passamos um dummy para inicializar, 
          // mas o admin vai criar um novo na aba Eventos
          initialEvent={activeEvent || { id: '', name: 'Sem Evento Ativo', year: 0, isActive: false, config: {} as any }}
        />
      );
    }

    // Usuário comum (ou Admin vendo como usuário) precisa obrigatoriamente de um evento ativo
    if (!activeEvent) return <div className="text-center p-8 text-slate-500">Erro: Nenhum evento ativo para inscrição.</div>;

    return (
      <UserDashboard 
        user={currentUser} 
        onLogout={handleLogout} 
        activeEvent={activeEvent}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-[#002d62] text-white py-4 px-6 shadow-md">
        <div className="container mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          
          <div className="flex items-center gap-3">
            {!logoError ? (
              <img 
                src="/folia.png" 
                alt="Logo Folia" 
                className="h-12 w-auto object-contain" 
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  setLogoError(true);
                }}
              />
            ) : (
              <div className="h-12 w-12 flex items-center justify-center bg-white/10 rounded-lg border border-white/10">
                <ShieldCheck className="text-yellow-400" size={32} />
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold tracking-tight">PMBA - {activeEvent ? activeEvent.year : 'Portal'}</h1>
              <p className="text-xs text-blue-100 uppercase font-semibold">{activeEvent ? activeEvent.name : 'Sistema de Gestão'}</p>
            </div>
          </div>

          {currentUser && (
            <div className="flex items-center gap-4">
              {/* Botão Especial para Admin alternar visão */}
              {currentUser.role === 'ADMIN' && (
                <button
                  onClick={() => setAdminViewAsUser(!adminViewAsUser)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all shadow-lg ${
                    adminViewAsUser 
                      ? 'bg-yellow-500 text-yellow-900 hover:bg-yellow-400' 
                      : 'bg-white text-blue-900 hover:bg-blue-50'
                  }`}
                >
                  {adminViewAsUser ? (
                    <>
                      <LayoutDashboard size={16} />
                      Voltar para Gestão
                    </>
                  ) : (
                    <>
                      <UserCircle size={16} />
                      Fazer Minha Inscrição
                    </>
                  )}
                </button>
              )}

              <div className="text-right border-l border-blue-800 pl-4">
                <p className="text-sm font-medium">{currentUser.name}</p>
                <button 
                  onClick={handleLogout}
                  className="text-xs text-yellow-400 hover:text-yellow-300 font-bold underline transition-colors"
                >
                  Sair
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 container mx-auto p-4 md:p-8">
        {renderContent()}
      </main>

      <footer className="bg-slate-100 border-t py-4 text-center text-slate-500 text-xs">
        <p>&copy; {activeEvent ? activeEvent.year : new Date().getFullYear()} Polícia Militar da Bahia - Todos os direitos reservados.</p>
      </footer>
    </div>
  );
};

export default App;
