'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { 
  History, 
  Search, 
  Filter, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Phone, 
  User,
  MessageSquare,
  AlertCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function LogsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedLog, setExpandedLog] = useState<string | null>(null);

  const fetchLogs = React.useCallback(async () => {
    let query = supabase
      .from('message_logs')
      .select('*, invoices(description), customers(name)')
      .order('created_at', { ascending: false });

    if (kindFilter !== 'all') query = query.eq('kind', kindFilter);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);

    const { data } = await query;
    setLogs(data || []);
    setLoading(false);
  }, [kindFilter, statusFilter, supabase]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await fetchLogs();
    };
    init();
  }, [fetchLogs]);

  const filteredLogs = logs.filter(log => 
    log.customers?.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    log.phone?.includes(searchTerm) ||
    log.message?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SENT':
        return <span className="bg-emerald-50 text-emerald-600 px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit uppercase tracking-wider"><CheckCircle2 size={10} /> Enviado</span>;
      case 'FAILED':
        return <span className="bg-rose-50 text-rose-600 px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit uppercase tracking-wider"><XCircle size={10} /> Falhou</span>;
      default:
        return <span className="bg-slate-50 text-slate-600 px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit uppercase tracking-wider">{status}</span>;
    }
  };

  const getKindLabel = (kind: string) => {
    switch (kind) {
      case 'before_due': return 'Lembrete de Vencimento';
      case 'before_due_2d': return 'Lembrete (2 dias antes)';
      case 'before_due_1d': return 'Lembrete (1 dia antes)';
      case 'due_today': return 'Vence Hoje';
      case 'after_due': return 'Cobrança de Atraso';
      case 'after_due_1d': return 'Atraso (1 dia)';
      case 'after_due_3d': return 'Atraso (3 dias)';
      case 'after_due_7d': return 'Atraso (7 dias)';
      case 'paid_confirmation': return 'Pagamento Confirmado';
      default: return kind;
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Logs de Envio</h2>
          <p className="text-slate-500 text-sm">Histórico completo de mensagens enviadas.</p>
        </div>
        <button 
          onClick={fetchLogs}
          className="bg-white border border-slate-200 text-slate-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all shadow-sm"
        >
          Atualizar
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[300px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Buscar por cliente, telefone ou mensagem..." 
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Filter size={16} className="text-slate-400" />
              <select 
                className="bg-white border border-slate-200 rounded-xl text-xs px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value)}
              >
                <option value="all">Todos Tipos</option>
                <option value="before_due">Lembrete de Vencimento</option>
                <option value="due_today">Vence Hoje</option>
                <option value="after_due">Cobrança de Atraso</option>
                <option value="paid_confirmation">Pagamento Confirmado</option>
              </select>
            </div>
            <select 
              className="bg-white border border-slate-200 rounded-xl text-xs px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos Status</option>
              <option value="SENT">Enviados</option>
              <option value="FAILED">Falhas</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-[10px] font-black uppercase tracking-widest">
                <th className="px-6 py-4">Data / Hora</th>
                <th className="px-6 py-4">Cliente / Telefone</th>
                <th className="px-6 py-4">Tipo</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400">Carregando logs...</td></tr>
              ) : filteredLogs.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400">Nenhum log encontrado.</td></tr>
              ) : filteredLogs.map((log) => (
                <React.Fragment key={log.id}>
                  <tr className="hover:bg-slate-50/50 transition-all group cursor-pointer" onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-slate-800">{new Date(log.created_at).toLocaleDateString('pt-BR')}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{new Date(log.created_at).toLocaleTimeString('pt-BR')}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-slate-700">{log.customers?.name || 'N/A'}</span>
                        <span className="text-xs text-slate-500 flex items-center gap-1"><Phone size={10} /> {log.phone}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg">
                        {getKindLabel(log.kind)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(log.status)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 text-slate-400 hover:text-indigo-600 transition-all">
                        {expandedLog === log.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>
                    </td>
                  </tr>
                  <AnimatePresence>
                    {expandedLog === log.id && (
                      <tr>
                        <td colSpan={5} className="px-6 py-0 bg-slate-50/50">
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="py-6 overflow-hidden"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div className="space-y-3">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                                  <MessageSquare size={12} /> Mensagem Enviada
                                </h4>
                                <div className="bg-white p-4 rounded-xl border border-slate-200 text-sm text-slate-600 leading-relaxed shadow-sm italic">
                                  &quot;{log.message}&quot;
                                </div>
                              </div>
                              <div className="space-y-3">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                                  <AlertCircle size={12} /> Resposta da API
                                </h4>
                                <pre className="bg-slate-900 text-slate-300 p-4 rounded-xl text-[10px] font-mono overflow-auto max-h-[150px] shadow-lg">
                                  {JSON.stringify(log.response || log.error, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </motion.div>
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
