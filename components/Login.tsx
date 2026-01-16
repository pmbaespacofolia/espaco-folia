
import React, { useState } from 'react';
import { storage } from '../services/storage';
import { User } from '../types';
import { Lock, User as UserIcon, LogIn, ShieldAlert, Loader2 } from 'lucide-react';

interface LoginProps {
  onLogin: (user: User) => void;
  isAdminLogin: boolean;
  toggleAdmin: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin, isAdminLogin, toggleAdmin }) => {
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Limpeza de dados para garantir match com o banco
      const cleanId = id.trim();
      
      // NÃO limpamos mais a senha aqui com regex, pois se for senha customizada (admin),
      // ela pode conter letras e símbolos. A validação de CPF (apenas números)
      // será feita no storage.ts se necessário.
      const inputPwd = password;

      console.log(`Tentando login com ID: "${cleanId}"`); 

      const user = await storage.login(cleanId, inputPwd);

      if (user) {
        if (isAdminLogin && user.role !== 'ADMIN') {
          setError('Acesso negado. Usuário não é administrador.');
          setIsLoading(false);
          return;
        }
        // REMOVIDO: Bloqueio que impedia Admin de usar login comum.
        // Agora, se um admin logar na tela comum, ele entra normalmente.
        // O App.tsx cuidará de mostrar o dashboard correto ou permitir a troca de visão.
        
        onLogin(user);
      } else {
        setError('Credenciais inválidas. Verifique Matrícula e Senha/CPF.');
      }
    } catch (err) {
      console.error(err);
      setError('Erro de conexão com o servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
      <div className={`p-6 text-center ${isAdminLogin ? 'bg-red-700' : 'bg-[#002d62]'} text-white`}>
        {isAdminLogin ? (
          <ShieldAlert size={48} className="mx-auto mb-2 text-red-200" />
        ) : (
          <Lock size={48} className="mx-auto mb-2 text-blue-200" />
        )}
        <h2 className="text-2xl font-bold">
          {isAdminLogin ? 'Painel Administrativo' : 'Portal do Policial'}
        </h2>
        <p className="text-sm opacity-80">
          {isAdminLogin ? 'Acesso restrito para gestão do sistema' : 'Faça login para realizar seu cadastro'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-8 space-y-6">
        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm border border-red-200 font-medium">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Matrícula (sem "." e sem dígito)</label>
          <div className="relative">
            <UserIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              placeholder={isAdminLogin ? "Ex: 30535704" : "30123456"}
              value={id}
              onChange={(e) => setId(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            {isAdminLogin ? 'Senha' : 'CPF (Senha)'}
          </label>
          <div className="relative">
            <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              placeholder={isAdminLogin ? "Sua senha segura" : "12345678900"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {!isAdminLogin && (
             <p className="text-xs text-slate-500 mt-2 italic">A senha padrão é o seu CPF.</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-lg text-white font-bold transition-all shadow-md active:scale-95 disabled:bg-slate-400 ${
            isAdminLogin ? 'bg-red-600 hover:bg-red-700' : 'bg-[#002d62] hover:bg-blue-800'
          }`}
        >
          {isLoading ? <Loader2 className="animate-spin" size={20} /> : <LogIn size={20} />}
          {isLoading ? 'Verificando...' : 'Entrar no Sistema'}
        </button>

        <div className="pt-4 border-t border-slate-100 flex justify-center">
          <button
            type="button"
            onClick={toggleAdmin}
            className="text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 transition-colors"
          >
            {isAdminLogin ? 'Voltar para Login de Usuário' : 'Acesso Administrador'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Login;
