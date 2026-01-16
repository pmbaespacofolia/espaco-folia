
import React, { useState, useMemo } from 'react';
import { Event, StatsCache, VenueOption, ChartDataPoint } from '../types';
import { storage } from '../services/storage';
import { VENUES } from '../constants';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell 
} from 'recharts';
import { RefreshCw, CheckCircle, Loader2, Calendar, TrendingUp, PieChart as PieIcon, Info, Baby, Shield, Flame } from 'lucide-react';

interface StatsDashboardProps {
  currentEvent: Event;
  onStatsUpdated: (updatedEvent: Event) => void; 
}

interface ProcessStep {
  id: string;
  label: string;
  status: 'pending' | 'processing' | 'completed';
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658', '#d0ed57'];

const StatsDashboard: React.FC<StatsDashboardProps> = ({ currentEvent, onStatsUpdated }) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [steps, setSteps] = useState<ProcessStep[]>([]);
  
  // Filtros de visualização
  const [selectedDay, setSelectedDay] = useState<string>(VENUES[0].days[0]);
  const [activeTab, setActiveTab] = useState<'all' | 'pm' | 'bm'>('all');

  const stats: StatsCache | undefined = currentEvent.config.cachedStats;

  // Verifica se os dados estatísticos são válidos e compatíveis com a nova estrutura
  const hasValidStats = useMemo(() => {
    return !!(stats && stats.charts && stats.charts.all);
  }, [stats]);

  const handleUpdateStats = async () => {
    setIsProcessing(true);
    setShowModal(true);
    
    const initialSteps: ProcessStep[] = [
      { id: 'fetch', label: 'Carregando banco de dados...', status: 'pending' },
    ];
    
    VENUES.forEach(v => {
      v.days.forEach(d => {
        initialSteps.push({ id: `${v.id}_${d}`, label: `Processando ${v.name} - ${d}`, status: 'pending' });
      });
    });

    initialSteps.push({ id: 'bailinho', label: 'Contabilizando Bailinho', status: 'pending' });
    initialSteps.push({ id: 'save', label: 'Salvando Estatísticas', status: 'pending' });
    setSteps(initialSteps);

    try {
      updateStepStatus('fetch', 'processing');
      const allRegs = await storage.getAllRegistrations(currentEvent.id);
      updateStepStatus('fetch', 'completed');

      // Inicializa mapas temporários
      const mapAll: Record<string, ChartDataPoint> = {};
      const mapPM: Record<string, ChartDataPoint> = {};
      const mapBM: Record<string, ChartDataPoint> = {};
      const rankDataMap: Record<string, Record<string, number>> = {};
      let bailinhoCounter = 0;

      // Cria chaves vazias
      VENUES.forEach(v => {
        v.days.forEach(d => {
           const baseObj = { day: d, ONDINA: 0, AFLITOS: 0 };
           if (!mapAll[d]) mapAll[d] = { ...baseObj };
           if (!mapPM[d]) mapPM[d] = { ...baseObj };
           if (!mapBM[d]) mapBM[d] = { ...baseObj };
           if (!rankDataMap[d]) rankDataMap[d] = {};
        });
      });

      // Loop principal
      for (const v of VENUES) {
        for (const d of v.days) {
          const stepId = `${v.id}_${d}`;
          updateStepStatus(stepId, 'processing');
          await new Promise(resolve => setTimeout(resolve, 150)); // Pequeno delay visual

          const regs = allRegs.filter(r => r.venue === v.id && r.day === d);
          
          // Preencher totais e separar por corp
          if (mapAll[d]) mapAll[d][v.id as 'ONDINA' | 'AFLITOS'] = regs.length;

          regs.forEach(r => {
             // Chart Corp
             if (r.userCorporation === 'PM' && mapPM[d]) mapPM[d][v.id as 'ONDINA' | 'AFLITOS']++;
             if (r.userCorporation === 'BM' && mapBM[d]) mapBM[d][v.id as 'ONDINA' | 'AFLITOS']++;

             // Rank Chart
             const posto = r.userPosto.split(' ')[0];
             if (!rankDataMap[d][posto]) rankDataMap[d][posto] = 0;
             rankDataMap[d][posto]++;
          });

          updateStepStatus(stepId, 'completed');
        }
      }

      // Contagem Bailinho
      updateStepStatus('bailinho', 'processing');
      bailinhoCounter = allRegs.filter(r => r.optInBailinho).length;
      await new Promise(resolve => setTimeout(resolve, 300));
      updateStepStatus('bailinho', 'completed');

      // Formatação Final (Ordenar por data)
      const sortFn = (a: ChartDataPoint, b: ChartDataPoint) => {
        const [d1, m1] = a.day.split('/').map(Number);
        const [d2, m2] = b.day.split('/').map(Number);
        return (m1 * 31 + d1) - (m2 * 31 + d2);
      };

      const rankChart: StatsCache['rankChart'] = {};
      Object.keys(rankDataMap).forEach(day => {
        rankChart[day] = Object.entries(rankDataMap[day])
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value);
      });

      const newStats: StatsCache = {
        lastUpdated: new Date().toISOString(),
        bailinhoCount: bailinhoCounter,
        charts: {
          all: Object.values(mapAll).sort(sortFn),
          pm: Object.values(mapPM).sort(sortFn),
          bm: Object.values(mapBM).sort(sortFn),
        },
        rankChart
      };

      updateStepStatus('save', 'processing');
      const newConfig = { ...currentEvent.config, cachedStats: newStats };
      await storage.saveEventConfig(currentEvent.id, newConfig);
      onStatsUpdated({ ...currentEvent, config: newConfig });
      updateStepStatus('save', 'completed');
      
      setTimeout(() => {
        setShowModal(false);
        setIsProcessing(false);
      }, 1000);

    } catch (error) {
      console.error(error);
      alert('Erro ao calcular estatísticas.');
      setIsProcessing(false);
      setShowModal(false);
    }
  };

  const updateStepStatus = (id: string, status: ProcessStep['status']) => {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, status } : s));
  };

  const availableDays = useMemo(() => {
    if (!hasValidStats || !stats) return [];
    // Usa o chart 'all' como referência de dias
    return stats.charts.all.map(g => g.day);
  }, [stats, hasValidStats]);

  // Define qual dataset usar no gráfico de barras
  const currentBarData = useMemo(() => {
     if (!hasValidStats || !stats) return [];
     return stats.charts[activeTab];
  }, [stats, activeTab, hasValidStats]);

  return (
    <div className="space-y-6">
      
      <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
            <TrendingUp className="text-blue-600" />
            Painel Estatístico
          </h2>
          <p className="text-sm text-slate-500">
            {stats 
              ? `Última atualização: ${new Date(stats.lastUpdated).toLocaleString('pt-BR')}`
              : 'Nenhum dado calculado ainda.'}
          </p>
        </div>
        
        <button 
          onClick={handleUpdateStats}
          disabled={isProcessing}
          className="flex items-center gap-2 bg-[#002d62] text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-800 transition-all shadow-lg active:scale-95 disabled:opacity-50"
        >
          {isProcessing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {hasValidStats ? 'Atualizar Dados' : 'Gerar Estatísticas'}
        </button>
      </div>

      {hasValidStats && stats ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* CARD BAILINHO */}
          <div className="lg:col-span-4 bg-pink-50 border border-pink-200 p-6 rounded-2xl flex items-center justify-between shadow-sm">
             <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-pink-100 rounded-full flex items-center justify-center text-pink-600">
                  <Baby size={32} />
                </div>
                <div>
                   <p className="text-pink-900 font-bold uppercase text-xs">Total de Interessados</p>
                   <h3 className="text-3xl font-black text-pink-700">Bailinho Infantil</h3>
                </div>
             </div>
             <div className="text-right">
                <span className="text-5xl font-black text-pink-600 tracking-tighter">{stats.bailinhoCount || 0}</span>
                <p className="text-xs text-pink-400 font-bold uppercase">Inscrições</p>
             </div>
          </div>

          {/* GRÁFICO DE BARRAS */}
          <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200 col-span-1 lg:col-span-4">
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
               <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2">
                <Calendar size={20} className="text-slate-400" />
                Inscritos por Dia e Local
              </h3>
              
              {/* Tabs para o Gráfico */}
              <div className="flex bg-slate-100 p-1 rounded-xl">
                 <button 
                   onClick={() => setActiveTab('all')}
                   className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'all' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                 >
                   Geral
                 </button>
                 <button 
                   onClick={() => setActiveTab('pm')}
                   className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'pm' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                 >
                   <Shield size={14} /> PM
                 </button>
                 <button 
                   onClick={() => setActiveTab('bm')}
                   className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'bm' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                 >
                   <Flame size={14} /> BM
                 </button>
              </div>
            </div>

            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={currentBarData}
                  margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{fill: '#64748b', fontSize: 12}} />
                  <YAxis tick={{fill: '#64748b', fontSize: 12}} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    cursor={{fill: '#f1f5f9'}}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  <Bar dataKey="ONDINA" name="Ondina" fill={activeTab === 'bm' ? '#ef4444' : '#2563eb'} radius={[4, 4, 0, 0]} barSize={50} />
                  <Bar dataKey="AFLITOS" name="Aflitos" fill={activeTab === 'bm' ? '#f97316' : '#f59e0b'} radius={[4, 4, 0, 0]} barSize={50} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* GRÁFICO DE PIZZA */}
          <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200 col-span-1 lg:col-span-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2">
                <PieIcon size={20} className="text-slate-400" />
                Distribuição por Posto/Graduação (Geral)
              </h3>
              
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                <span className="text-xs font-bold text-slate-500 px-2 uppercase">Filtrar Dia:</span>
                <select 
                  value={selectedDay} 
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="bg-white border-slate-200 text-sm font-semibold rounded-md py-1 px-3 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {availableDays.map(day => (
                    <option key={day} value={day}>{day}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="h-[300px] w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.rankChart[selectedDay] || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {(stats.rankChart[selectedDay] || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
                {/* Total no centro */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="text-center">
                    <span className="block text-3xl font-black text-slate-800">
                      {(stats.rankChart[selectedDay] || []).reduce((acc, curr) => acc + curr.value, 0)}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-slate-400">Total</span>
                  </div>
                </div>
              </div>

              {/* Legenda Customizada */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(stats.rankChart[selectedDay] || []).map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-2 p-2 rounded bg-slate-50">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                    <div>
                      <p className="text-xs font-bold text-slate-700">{entry.name}</p>
                      <p className="text-[10px] text-slate-500">{entry.value} inscritos</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      ) : (
        <div className="bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl p-12 text-center">
          <Info className="mx-auto text-slate-400 mb-4" size={48} />
          <h3 className="text-xl font-bold text-slate-600">Sem dados estatísticos</h3>
          <p className="text-slate-400 max-w-md mx-auto mt-2">
            Clique no botão <strong>Gerar Estatísticas</strong> acima para processar os dados atuais e visualizar os gráficos.
          </p>
        </div>
      )}

      {/* --- MODAL DE PROCESSAMENTO --- */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95">
            <div className="bg-[#002d62] p-6 text-white text-center">
               <RefreshCw className={`mx-auto mb-3 ${isProcessing ? 'animate-spin' : ''}`} size={32} />
               <h3 className="text-lg font-bold uppercase">Calculando Dados</h3>
               <p className="text-xs opacity-75">Consolidando informações por dia e posto...</p>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto space-y-3">
               {steps.map(step => (
                 <div key={step.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100">
                   <span className={`text-xs font-bold ${step.status === 'pending' ? 'text-slate-400' : 'text-slate-700'}`}>
                     {step.label}
                   </span>
                   {step.status === 'processing' && <Loader2 className="animate-spin text-blue-600" size={16} />}
                   {step.status === 'completed' && <CheckCircle className="text-green-600 animate-in zoom-in" size={16} />}
                 </div>
               ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StatsDashboard;
