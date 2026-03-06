'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Users, 
  FileText, 
  CheckCircle2, 
  Clock, 
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { motion } from 'motion/react';

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalCustomers: 0,
    pendingInvoices: 0,
    paidInvoices: 0,
    totalAmount: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      const [
        { count: customersCount },
        { data: invoices }
      ] = await Promise.all([
        supabase.from('customers').select('*', { count: 'exact', head: true }),
        supabase.from('invoices').select('amount, status')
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
      setLoading(false);
    }

    fetchStats();
  }, []);

  const cards = [
    { name: 'Total Clientes', value: stats.totalCustomers, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { name: 'Faturas Pendentes', value: stats.pendingInvoices, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
    { name: 'Faturas Pagas', value: stats.paidInvoices, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { name: 'Total Recebido', value: stats.totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), icon: TrendingUp, color: 'text-indigo-600', bg: 'bg-indigo-50' },
  ];

  if (loading) return <div className="flex items-center justify-center h-full">Carregando...</div>;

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
                +12%
              </span>
            </div>
            <h3 className="text-slate-500 text-sm font-medium">{card.name}</h3>
            <p className="text-2xl font-bold text-slate-800 mt-1">{card.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-6">Atividade Recente</h3>
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                  <FileText size={20} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800">Nova fatura gerada</p>
                  <p className="text-xs text-slate-500">Cliente: João Silva • R$ 150,00</p>
                </div>
                <span className="text-xs text-slate-400">2h atrás</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-bold text-slate-800 mb-6">Próximos Vencimentos</h3>
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                  <Clock size={20} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800">Vencimento em 2 dias</p>
                  <p className="text-xs text-slate-500">Cliente: Maria Oliveira • R$ 290,00</p>
                </div>
                <span className="text-xs font-medium text-amber-600">Pendente</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
