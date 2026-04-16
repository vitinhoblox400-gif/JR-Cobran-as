'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { getAccount } from '@/lib/supabase/account';
import { 
  Users, 
  FileText, 
  CheckCircle2, 
  Clock, 
  TrendingUp,
  ArrowUpRight,
  MessageSquare,
  AlertCircle,
  LayoutDashboard,
  Zap
} from 'lucide-react';
import { motion } from 'motion/react';

export default function Dashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [stats, setStats] = useState({
    totalCustomers: 0,
    pendingInvoices: 0,
    paidInvoices: 0,
    totalAmount: 0,
  });
  const [lastCronRun, setLastCronRun] = useState<string | null>(null);
  const [isRunningCron, setIsRunningCron] = useState(false);
  const isRunningCronRef = React.useRef(false);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [upcomingDue, setUpcomingDue] = useState<any[]>([]);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAiInsight = useCallback(async (invoices: any[]) => {
    if (invoices.length === 0) return;
    
    // Persistent cache to avoid redundant calls across sessions/refreshes
    const cacheKey = `ai_insight_v2_${invoices.length}_${invoices[0].id}`;
    const cachedData = localStorage.getItem(cacheKey);
    
    if (cachedData) {
      try {
        const { text, timestamp } = JSON.parse(cachedData);
        // Cache valid for 1 hour
        if (Date.now() - timestamp < 60 * 60 * 1000) {
          setAiInsight(text);
          return;
        }
      } catch (e) {
        localStorage.removeItem(cacheKey);
      }
    }

    const callApi = async (retries = 2, delay = 2000): Promise<string | null> => {
      try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY || '' });
        
        const prompt = `Analise estas faturas pendentes e dê uma dica curta (máx 150 caracteres) de cobrança ou insight financeiro para o administrador:
        ${invoices.slice(0, 5).map(i => `- ${i.customers?.name || 'Cliente'}: R$ ${i.amount} (Vence: ${i.due_date})`).join('\n')}
        Seja direto, profissional e motivador.`;

        const result = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: prompt
        });
        
        const text = result.text || null;
        if (text) {
          localStorage.setItem(cacheKey, JSON.stringify({ text, timestamp: Date.now() }));
        }
        return text;
      } catch (err: any) {
        const isQuotaError = err?.message?.includes('429') || err?.status === 'RESOURCE_EXHAUSTED';
        const isInternalError = err?.message?.includes('500') || err?.status === 'INTERNAL';
        
        if ((isQuotaError || isInternalError) && retries > 0) {
          console.log(`AI Insight: ${isQuotaError ? 'Quota limit' : 'Internal error'}, retrying in ${delay}ms... (${retries} left)`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return callApi(retries - 1, delay * 2);
        }
        
        throw err;
      }
    };

    try {
      const text = await callApi();
      setAiInsight(text);
    } catch (err: any) {
      // Silent failure for quota errors to avoid console noise
      const isQuotaError = err?.message?.includes('429') || err?.status === 'RESOURCE_EXHAUSTED';
      if (!isQuotaError) {
        console.error('AI Insight error:', err);
      } else {
        console.warn('AI Insight: Quota exhausted. Insight will be hidden.');
      }
      setAiInsight(null);
    }
  }, []);

  const runCron = useCallback(async (manual = false) => {
    if (isRunningCronRef.current) return;
    isRunningCronRef.current = true;
    setIsRunningCron(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(`/cron-run?manual=${manual}`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`
        }
      });
      const data = await response.json();
      console.log('Cron run result:', data);
      if (data.sent > 0) {
        // Refresh activity if messages were sent
        const { accountId } = await getAccount(supabase);
        const { data: recentLogs } = await supabase
          .from('message_logs')
          .select('*, customers(name)')
          .eq('account_id', accountId)
          .order('created_at', { ascending: false })
          .limit(5);
        setRecentActivity(recentLogs || []);
      }
      setLastCronRun(new Date().toISOString());
    } catch (err) {
      console.error('Failed to run cron:', err);
    } finally {
      isRunningCronRef.current = false;
      setIsRunningCron(false);
    }
  }, [supabase]);

  useEffect(() => {
    async function fetchStats() {
      setLoading(true);
      setError(null);
      try {
        const { accountId, error: accError } = await getAccount(supabase);
        
        if (accError || !accountId) {
          setError(accError || 'Não foi possível identificar sua conta.');
          setLoading(false);
          return;
        }

        const [
          { count: customersCount },
          { data: invoices },
          { data: recentLogs },
          { data: upcoming },
          { data: accountData }
        ] = await Promise.all([
          supabase.from('customers').select('*', { count: 'exact', head: true }).eq('account_id', accountId),
          supabase.from('invoices').select('amount, status').eq('account_id', accountId),
          supabase.from('message_logs').select('*, customers(name)').eq('account_id', accountId).order('created_at', { ascending: false }).limit(5),
          supabase.from('invoices').select('*, customers(name)').eq('account_id', accountId).eq('status', 'pending').order('due_date', { ascending: true }).limit(5),
          supabase.from('accounts').select('last_cron_run').eq('id', accountId).single()
        ]);

        const pending = invoices?.filter(i => i.status === 'pending') || [];
        const paid = invoices?.filter(i => i.status === 'paid') || [];
        const total = paid.reduce((acc, curr) => acc + Number(curr.amount), 0);

        setStats({
          totalCustomers: customersCount || 0,
          pendingInvoices: pending.length,
          paidInvoices: paid.length,
          totalAmount: total,
        });
        setRecentActivity(recentLogs || []);
        setUpcomingDue(upcoming || []);
        setLastCronRun(accountData?.last_cron_run || null);

        if (upcoming && upcoming.length > 0) {
          fetchAiInsight(upcoming);
        }

        // Lazy Cron: If not run today, run it now
        const today = new Date().toISOString().split('T')[0];
        const lastRunDate = accountData?.last_cron_run ? new Date(accountData.last_cron_run).toISOString().split('T')[0] : null;
        
        if (lastRunDate !== today) {
          console.log('Triggering lazy cron...');
          runCron(false);
        }
      } catch (error) {
        console.error('Error fetching stats:', error);
        setError('Erro ao carregar estatísticas.');
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, [supabase, fetchAiInsight, runCron]);

  const cards = [
    { name: 'Total Clientes', value: stats.totalCustomers, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { name: 'Faturas Pendentes', value: stats.pendingInvoices, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
    { name: 'Faturas Pagas', value: stats.paidInvoices, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { name: 'Total Recebido', value: stats.totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), icon: TrendingUp, color: 'text-indigo-600', bg: 'bg-indigo-50' },
  ];

  if (loading) return <div className="flex items-center justify-center h-full text-muted-foreground animate-pulse font-bold uppercase tracking-widest text-xs">Carregando Sistema...</div>;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full space-y-4">
        <div className="bg-destructive/10 text-destructive p-6 rounded-2xl border border-destructive/20 flex items-center gap-3">
          <AlertCircle size={24} />
          <p className="font-bold">{error}</p>
        </div>
        <button 
          onClick={() => window.location.reload()}
          className="text-primary font-black uppercase tracking-widest text-xs hover:underline"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="absolute -left-10 -top-10 w-40 h-40 bg-primary/10 blur-[100px] rounded-full"></div>
        <div>
          <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <LayoutDashboard className="text-primary" size={32} />
            Dashboard
          </h2>
          <p className="text-muted-foreground text-sm font-medium mt-1">Visão analítica e tecnológica do seu ecossistema de cobranças.</p>
        </div>
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 bg-card/50 backdrop-blur-md p-2 pl-4 rounded-2xl border border-border"
        >
          <div className="flex flex-col">
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Status de Lembretes</span>
            <span className="text-xs font-bold">
              {isRunningCron ? (
                <span className="text-primary animate-pulse">Processando...</span>
              ) : lastCronRun ? (
                `Última execução: ${new Date(lastCronRun).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              ) : (
                'Aguardando execução'
              )}
            </span>
          </div>
          <button
            onClick={() => runCron(true)}
            disabled={isRunningCron}
            className={`p-3 rounded-xl transition-all duration-300 ${
              isRunningCron 
                ? 'bg-muted text-muted-foreground cursor-not-allowed' 
                : 'bg-primary text-primary-foreground hover:shadow-[0_0_20px_rgba(var(--primary),0.4)] active:scale-95'
            }`}
            title="Executar lembretes agora"
          >
            <Zap size={18} fill={isRunningCron ? 'none' : 'currentColor'} className={isRunningCron ? 'animate-spin' : ''} />
          </button>
        </motion.div>
      </div>

      {aiInsight && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-primary/5 border border-primary/20 p-4 rounded-2xl flex items-center gap-4"
        >
          <div className="bg-primary/10 p-2 rounded-lg text-primary">
            <Zap size={20} />
          </div>
          <div className="flex-1">
            <p className="text-xs font-black uppercase tracking-widest text-primary mb-0.5">Insight da IA</p>
            <p className="text-sm font-medium text-muted-foreground italic">&quot;{aiInsight}&quot;</p>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {cards.map((card, idx) => (
          <motion.div
            key={card.name}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1, duration: 0.5 }}
            whileHover={{ y: -5, transition: { duration: 0.2 } }}
            className="group relative bg-card backdrop-blur-xl p-8 rounded-[2rem] border border-border shadow-2xl overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-foreground/[0.02] to-transparent pointer-events-none"></div>
            <div className="flex items-center justify-between mb-6">
              <div className={`p-4 rounded-2xl bg-primary/10 text-primary border border-primary/20 group-hover:scale-110 transition-transform duration-500`}>
                <card.icon size={28} strokeWidth={2.5} />
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-black text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-lg flex items-center gap-1 uppercase tracking-widest">
                  <ArrowUpRight size={10} strokeWidth={3} />
                  Live
                </span>
              </div>
            </div>
            <h3 className="text-muted-foreground text-xs font-black uppercase tracking-[0.2em]">{card.name}</h3>
            <p className="text-3xl font-black mt-2 tracking-tighter tabular-nums">{card.value}</p>
            
            <div className="mt-4 h-1 w-full bg-muted rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: '70%' }}
                transition={{ delay: 0.5 + idx * 0.1, duration: 1 }}
                className="h-full bg-gradient-to-r from-primary to-purple-600"
              />
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-card backdrop-blur-xl p-6 md:p-10 rounded-[2.5rem] border border-border shadow-2xl relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
            <MessageSquare size={120} strokeWidth={1} />
          </div>
          <div className="flex items-center justify-between mb-10">
            <h3 className="text-xl font-black flex items-center gap-3 tracking-tight">
              <div className="w-2 h-2 bg-primary rounded-full animate-pulse"></div>
              Atividade de Rede
            </h3>
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Últimas 5 Transmissões</span>
          </div>
          <div className="space-y-8">
            {recentActivity.length > 0 ? recentActivity.map((log, idx) => (
              <motion.div 
                key={log.id} 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + idx * 0.1 }}
                className="flex items-center gap-6 group/item"
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border transition-all duration-300 ${
                  log.status === 'SENT' 
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 group-hover/item:bg-emerald-500 group-hover/item:text-primary-foreground' 
                    : 'bg-destructive/10 text-destructive border-destructive/20 group-hover/item:bg-destructive group-hover/item:text-primary-foreground'
                }`}>
                  <Zap size={20} fill="currentColor" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-bold truncate group-hover/item:text-primary transition-colors">{log.customers?.name}</p>
                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">
                      {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/5 px-2 py-0.5 rounded border border-primary/10">{log.kind}</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest ${log.status === 'SENT' ? 'text-emerald-500' : 'text-destructive'}`}>{log.status}</span>
                  </div>
                </div>
              </motion.div>
            )) : (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                <AlertCircle size={40} strokeWidth={1} className="mb-4 opacity-20" />
                <p className="text-sm font-medium italic">Nenhum sinal detectado.</p>
              </div>
            )}
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-card backdrop-blur-xl p-6 md:p-10 rounded-[2.5rem] border border-border shadow-2xl relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
            <Clock size={120} strokeWidth={1} />
          </div>
          <div className="flex items-center justify-between mb-10">
            <h3 className="text-xl font-black flex items-center gap-3 tracking-tight">
              <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse"></div>
              Fila de Processamento
            </h3>
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Vencimentos Próximos</span>
          </div>
          <div className="space-y-8">
            {upcomingDue.length > 0 ? upcomingDue.map((invoice, idx) => (
              <motion.div 
                key={invoice.id} 
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + idx * 0.1 }}
                className="flex items-center gap-6 group/item"
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center group-hover/item:bg-amber-500 group-hover/item:text-primary-foreground transition-all duration-300">
                  <Clock size={20} strokeWidth={2.5} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-bold truncate group-hover/item:text-primary transition-colors">{invoice.customers?.name}</p>
                    <span className="text-sm font-black tabular-nums">
                      {Number(invoice.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest truncate max-w-[150px]">{invoice.description}</p>
                    <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10">
                      Vence {new Date(invoice.due_date + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                    </span>
                  </div>
                </div>
              </motion.div>
            )) : (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                <AlertCircle size={40} strokeWidth={1} className="mb-4 opacity-20" />
                <p className="text-sm font-medium italic">Nenhum vencimento próximo.</p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
