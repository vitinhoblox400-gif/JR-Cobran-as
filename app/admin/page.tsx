'use client';

import React, { useEffect, useState, useMemo } from 'react';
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
  AlertCircle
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
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [upcomingDue, setUpcomingDue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
          { data: upcoming }
        ] = await Promise.all([
          supabase.from('customers').select('*', { count: 'exact', head: true }).eq('account_id', accountId),
          supabase.from('invoices').select('amount, status').eq('account_id', accountId),
          supabase.from('message_logs').select('*, customers(name)').eq('account_id', accountId).order('created_at', { ascending: false }).limit(5),
          supabase.from('invoices').select('*, customers(name)').eq('account_id', accountId).eq('status', 'pending').order('due_date', { ascending: true }).limit(5)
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
      } catch (error) {
        console.error('Error fetching stats:', error);
        setError('Erro ao carregar estatísticas.');
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, [supabase]);

  const cards = [
    { name: 'Total Clientes', value: stats.totalCustomers, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { name: 'Faturas Pendentes', value: stats.pendingInvoices, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
    { name: 'Faturas Pagas', value: stats.paidInvoices, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { name: 'Total Recebido', value: stats.totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), icon: TrendingUp, color: 'text-indigo-600', bg: 'bg-indigo-50' },
  ];

  if (loading) return <div className="flex items-center justify-center h-full">Carregando...</div>;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full space-y-4">
        <div className="bg-rose-50 text-rose-600 p-4 rounded-2xl border border-rose-100 flex items-center gap-3">
          <AlertCircle size={24} />
          <p className="font-medium">{error}</p>
        </div>
        <button 
          onClick={() => window.location.reload()}
          className="text-indigo-600 font-bold hover:underline"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Dashboard</h2>
        <p className="text-slate-500 text-sm">Visão geral do seu sistema de cobranças.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {cards.map((card, idx) => (
          <motion.div
            key={card.name}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.1 }}
            className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm"
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`${card.bg} ${card.color} p-3 rounded-xl`}>
                <card.icon size={24} />
              </div>
              <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full flex items-center gap-1">
                <ArrowUpRight size={12} />
                Ativo
              </span>
            </div>
            <h3 className="text-slate-500 text-sm font-medium">{card.name}</h3>
            <p className="text-2xl font-bold text-slate-800 mt-1">{card.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-6">Mensagens Recentes</h3>
          <div className="space-y-6">
            {recentActivity.length > 0 ? recentActivity.map((log) => (
              <div key={log.id} className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${log.status === 'SENT' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                  <MessageSquare size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{log.customers?.name}</p>
                  <p className="text-xs text-slate-500 truncate">{log.kind} • {log.status}</p>
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  {new Date(log.created_at).toLocaleDateString()}
                </span>
              </div>
            )) : (
              <p className="text-sm text-slate-500 text-center py-4">Nenhuma atividade recente.</p>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-6">Próximos Vencimentos</h3>
          <div className="space-y-6">
            {upcomingDue.length > 0 ? upcomingDue.map((invoice) => (
              <div key={invoice.id} className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                  <Clock size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{invoice.customers?.name}</p>
                  <p className="text-xs text-slate-500 truncate">{invoice.description} • {Number(invoice.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
                </div>
                <span className="text-xs font-medium text-amber-600 whitespace-nowrap">
                  {new Date(invoice.due_date + 'T12:00:00Z').toLocaleDateString()}
                </span>
              </div>
            )) : (
              <p className="text-sm text-slate-500 text-center py-4">Nenhum vencimento próximo.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
