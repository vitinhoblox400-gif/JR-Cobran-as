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
  ChevronUp,
  Loader2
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
    try {
      const res = await fetch('/api/logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(data || []);
      } else {
        console.error('[Logs Page] Failed to fetch logs from API');
      }
    } catch (err) {
      console.error('[Logs Page] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await fetchLogs();
    };
    init();
  }, [fetchLogs]);

  const filteredLogs = logs.filter(log => {
    // 1. Kind filter
    if (kindFilter !== 'all' && log.kind !== kindFilter) return false;
    
    // 2. Status filter
    if (statusFilter !== 'all' && log.status !== statusFilter) return false;

    // 3. Search query
    const searchLow = searchTerm.toLowerCase();
    const matchesCustomer = log.customers?.name?.toLowerCase().includes(searchLow) || false;
    const matchesPhone = log.phone?.includes(searchTerm) || false;
    const matchesMessage = log.message?.toLowerCase().includes(searchLow) || false;

    return matchesCustomer || matchesPhone || matchesMessage;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SENT':
        return <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1.5 w-fit uppercase tracking-widest border border-emerald-500/20"><CheckCircle2 size={10} /> Enviado</span>;
      case 'FAILED':
        return <span className="bg-destructive/10 text-destructive px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1.5 w-fit uppercase tracking-widest border border-destructive/20"><XCircle size={10} /> Falhou</span>;
      default:
        return <span className="bg-muted text-muted-foreground px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1.5 w-fit uppercase tracking-widest border border-border">{status}</span>;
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <History className="text-primary" size={32} />
            Logs de Envio
          </h2>
          <p className="text-muted-foreground text-sm font-medium mt-1">Histórico completo de mensagens enviadas.</p>
        </div>
        <button 
          onClick={fetchLogs}
          disabled={loading}
          className="bg-card border border-border text-foreground px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-muted transition-all shadow-lg shadow-black/5 flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <History size={16} />}
          Atualizar
        </button>
      </div>

      <div className="bg-card rounded-[2.5rem] border border-border shadow-2xl overflow-hidden">
        <div className="p-6 border-b border-border bg-muted/30 flex flex-col lg:flex-row lg:items-center gap-6">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
            <input 
              type="text" 
              placeholder="Buscar por cliente, telefone ou mensagem..." 
              className="w-full pl-12 pr-4 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="flex items-center gap-3 bg-background border border-border rounded-2xl px-4 py-2">
              <Filter size={16} className="text-muted-foreground" />
              <select 
                className="bg-transparent border-none rounded-xl text-xs font-black uppercase tracking-widest focus:outline-none focus:ring-0 cursor-pointer"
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
            <div className="flex items-center gap-3 bg-background border border-border rounded-2xl px-4 py-2">
              <Filter size={16} className="text-muted-foreground" />
              <select 
                className="bg-transparent border-none rounded-xl text-xs font-black uppercase tracking-widest focus:outline-none focus:ring-0 cursor-pointer"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Todos Status</option>
                <option value="SENT">Enviados</option>
                <option value="FAILED">Falhas</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em] border-b border-border">
                <th className="px-8 py-5">Data / Hora</th>
                <th className="px-8 py-5">Cliente / Telefone</th>
                <th className="px-8 py-5">Tipo</th>
                <th className="px-8 py-5">Status</th>
                <th className="px-8 py-5 text-right">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-8 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="animate-spin text-primary" size={32} />
                      <p className="text-muted-foreground font-black uppercase tracking-widest text-xs">Carregando logs...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <AlertCircle className="text-muted-foreground" size={32} />
                      <p className="text-muted-foreground font-black uppercase tracking-widest text-xs">Nenhum log encontrado.</p>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.map((log) => (
                <React.Fragment key={log.id}>
                  <tr 
                    className="hover:bg-muted/30 transition-all group cursor-pointer" 
                    onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                  >
                    <td className="px-8 py-5">
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-foreground">{new Date(log.created_at).toLocaleDateString('pt-BR')}</span>
                        <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{new Date(log.created_at).toLocaleTimeString('pt-BR')}</span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-foreground group-hover:text-primary transition-colors">{log.customers?.name || 'N/A'}</span>
                        <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest flex items-center gap-1.5 mt-0.5"><Phone size={10} className="text-primary" /> {log.phone}</span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <span className="text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-3 py-1 rounded-lg">
                        {getKindLabel(log.kind)}
                      </span>
                    </td>
                    <td className="px-8 py-5">
                      {getStatusBadge(log.status)}
                    </td>
                    <td className="px-8 py-5 text-right">
                      <button className={`p-2 rounded-xl transition-all ${expandedLog === log.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                        {expandedLog === log.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>
                    </td>
                  </tr>
                  <AnimatePresence>
                    {expandedLog === log.id && (
                      <tr>
                        <td colSpan={5} className="px-0 py-0 bg-muted/20">
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-8 border-b border-border">
                              <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                  <MessageSquare size={14} className="text-primary" /> Mensagem Enviada
                                </h4>
                                <div className="bg-background p-6 rounded-2xl border border-border text-sm text-foreground leading-relaxed shadow-inner italic font-medium">
                                  &quot;{log.message}&quot;
                                </div>
                              </div>
                              <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                  <AlertCircle size={14} className="text-amber-500" /> Detalhes da Cobrança / API
                                </h4>
                                {log.kind === 'paid_confirmation' && log.invoices && (
                                  <div className="flex flex-col gap-2 bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl mb-4">
                                    <div className="flex items-center justify-between text-sm">
                                      <span className="font-bold text-emerald-700">Pagamento Confirmado</span>
                                      <span className="font-black text-emerald-600 tabular-nums">
                                        {Number(log.invoices.amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                      </span>
                                    </div>
                                    <div className="text-xs text-emerald-600/80 uppercase font-black tracking-widest">
                                      Via: {log.invoices.payment_method === 'pix' ? 'PIX' : 'Dinheiro'}
                                    </div>
                                    {log.invoices.payment_proof_url && (
                                      <a 
                                        href={log.invoices.payment_proof_url} 
                                        target="_blank" 
                                        rel="noreferrer"
                                        className="mt-2 inline-flex items-center justify-center gap-2 bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-emerald-600 transition-all w-fit"
                                      >
                                        Ver Comprovante PIX
                                      </a>
                                    )}
                                  </div>
                                )}
                                <pre className="bg-slate-950 text-slate-300 p-6 rounded-2xl text-[10px] font-mono overflow-auto max-h-[250px] shadow-2xl custom-scrollbar border border-white/5">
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
