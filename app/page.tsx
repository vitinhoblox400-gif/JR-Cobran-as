'use client';

import React, { useState, useEffect } from 'react';
import { 
  Users, 
  FileText, 
  Settings, 
  History, 
  Plus, 
  CheckCircle, 
  AlertCircle, 
  Send,
  Loader2,
  Phone,
  Calendar,
  DollarSign,
  Edit2,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Types ---
type Customer = {
  id: string;
  name: string;
  phone: string;
  timezone: string;
  opt_in: boolean;
};

type Invoice = {
  id: string;
  customer_id: string;
  description: string;
  amount: number;
  due_date: string;
  status: 'pending' | 'paid' | 'cancelled';
  customers?: { name: string };
};

type Template = {
  id: string;
  key: string;
  text: string;
  is_active: boolean;
  updated_at: string;
};

type Log = {
  id: string;
  invoice_id: string;
  customer_id: string;
  kind: string;
  phone: string;
  message: string;
  status: string;
  response: any;
  created_at: string;
  invoices?: { description: string };
};

export default function JRCobrancasDashboard() {
  const [activeTab, setActiveTab] = useState<'customers' | 'invoices' | 'templates' | 'logs'>('invoices');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string, type: 'customer' | 'invoice', name: string } | null>(null);
  const [isCronModalOpen, setIsCronModalOpen] = useState(false);
  const [cronResult, setCronResult] = useState<any>(null);
  const [modalType, setModalType] = useState<'customer' | 'invoice' | null>(null);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isCronRunning, setIsCronRunning] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  // --- Stats ---
  const stats = {
    totalOpen: invoices.filter(i => i.status === 'pending').reduce((acc, i) => acc + Number(i.amount), 0),
    totalPaid: invoices.filter(i => i.status === 'paid').reduce((acc, i) => acc + Number(i.amount), 0),
    customerCount: customers.length,
    pendingMessages: invoices.filter(i => i.status === 'pending').length * 3 // Estimate
  };

  // --- Fetch Data ---
  const fetchData = async () => {
    setLoading(true);
    try {
      const [custRes, invRes, tempRes, logRes] = await Promise.all([
        fetch('/api/customers'),
        fetch('/api/invoices'),
        fetch('/api/templates'),
        fetch('/api/logs')
      ]);
      
      if (custRes.ok) setCustomers(await custRes.json());
      if (invRes.ok) setInvoices(await invRes.json());
      if (tempRes.ok) setTemplates(await tempRes.json());
      if (logRes.ok) setLogs(await logRes.json());
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- Actions ---
  const handleMarkAsPaid = async (id: string) => {
    if (!confirm('Confirmar pagamento e enviar mensagem?')) return;
    try {
      const res = await fetch(`/api/invoices/${id}/pay`, { method: 'POST' });
      const result = await res.json();
      if (res.ok) {
        showToast('Pagamento confirmado e mensagem enviada!');
        fetchData();
      } else {
        showToast(result.error || 'Erro ao processar pagamento', 'error');
      }
    } catch (err) {
      showToast('Erro ao processar pagamento', 'error');
    }
  };

  const handleRunCron = async () => {
    setIsCronRunning(true);
    setIsCronModalOpen(true);
    setCronResult(null);
    try {
      const res = await fetch('/api/cron/check-overdue');
      let data;
      try {
        data = await res.json();
      } catch (e) {
        data = { error: 'Resposta inesperada do servidor' };
      }
      setCronResult(data);
      if (res.ok) {
        fetchData();
      } else {
        showToast(data.error || 'Erro ao rodar cron', 'error');
      }
    } catch (err) {
      console.error('Cron error:', err);
      showToast('Erro ao rodar cron', 'error');
    } finally {
      setIsCronRunning(false);
    }
  };

  const handleDeleteCustomer = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    setItemToDelete({ id, type: 'customer', name });
    setIsDeleteModalOpen(true);
  };

  const handleDeleteInvoice = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    setItemToDelete({ id, type: 'invoice', name });
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setIsSaving(true);
    try {
      const endpoint = itemToDelete.type === 'customer' ? `/api/customers` : `/api/invoices`;
      const res = await fetch(`${endpoint}/${itemToDelete.id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast(`${itemToDelete.type === 'customer' ? 'Cliente' : 'Fatura'} excluído com sucesso!`);
        fetchData();
        setIsDeleteModalOpen(false);
        setItemToDelete(null);
      } else {
        const data = await res.json();
        showToast(data.error || 'Erro ao excluir', 'error');
      }
    } catch (err) {
      showToast('Erro ao excluir', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateTemplate = async (template: Template, newText: string) => {
    try {
      const res = await fetch('/api/templates', {
        method: 'PATCH',
        body: JSON.stringify({ id: template.id, text: newText }),
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        showToast('Template atualizado com sucesso!');
        fetchData();
      } else {
        const data = await res.json();
        showToast(data.error || 'Erro ao atualizar template', 'error');
      }
    } catch (err) {
      showToast('Erro ao atualizar template', 'error');
    }
  };

  // --- Render Helpers ---
  const TabButton = ({ id, icon: Icon, label }: { id: any, icon: any, label: string }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center gap-3 px-8 py-4 rounded-3xl transition-all duration-300 font-bold text-sm tracking-tight ${
        activeTab === id 
          ? 'bg-white text-blue-700 shadow-lg shadow-blue-100/50 scale-105' 
          : 'text-slate-400 hover:text-slate-600 hover:bg-white/50'
      }`}
    >
      <Icon size={20} className={activeTab === id ? 'text-blue-600' : 'text-slate-300'} />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-blue-100">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative group cursor-pointer">
              <div className="text-4xl font-black italic tracking-tighter flex items-baseline transition-transform group-hover:scale-105">
                <span className="text-blue-700">J</span>
                <span className="text-orange-500 -ml-1">R</span>
              </div>
              <div className="absolute -top-1 -right-4 w-10 h-10 border-t-2 border-r-2 border-orange-400/30 rounded-tr-full transition-all group-hover:border-orange-400"></div>
            </div>
            <div className="h-10 w-px bg-slate-200 mx-2"></div>
            <div className="flex flex-col">
              <h1 className="text-sm font-black uppercase tracking-[0.2em] text-slate-800 leading-none">Cobranças</h1>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Intelligent System</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <button 
              onClick={() => window.location.href = '/admin/template'}
              className="hidden md:flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-all text-sm font-semibold shadow-sm active:scale-95"
            >
              <Settings size={16} />
              Templates
            </button>
            <button 
              onClick={handleRunCron}
              className="hidden md:flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-all text-sm font-semibold shadow-lg shadow-slate-200 active:scale-95"
            >
              <Calendar size={16} />
              Processar Fila
            </button>
            <button 
              onClick={() => { setModalType('customer'); setEditingItem(null); setIsModalOpen(true); }}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all text-sm font-semibold shadow-lg shadow-blue-200 active:scale-95"
            >
              <Plus size={18} />
              Novo Cliente
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {[
            { label: 'Total em Aberto', value: `R$ ${stats.totalOpen.toFixed(2)}`, icon: DollarSign, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Total Recebido', value: `R$ ${stats.totalPaid.toFixed(2)}`, icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-50' },
            { label: 'Clientes Ativos', value: stats.customerCount, icon: Users, color: 'text-slate-600', bg: 'bg-slate-50' },
            { label: 'Lembretes Pendentes', value: stats.pendingMessages, icon: Send, color: 'text-orange-600', bg: 'bg-orange-50' },
          ].map((stat, i) => (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              key={stat.label} 
              className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-all group"
            >
              <div className="flex justify-between items-start mb-4">
                <div className={`p-3 ${stat.bg} ${stat.color} rounded-2xl transition-transform group-hover:scale-110`}>
                  <stat.icon size={24} />
                </div>
              </div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{stat.label}</p>
              <h3 className="text-2xl font-black text-slate-800 tracking-tight">{stat.value}</h3>
            </motion.div>
          ))}
        </div>

        {/* Content Area */}
        <div className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-200 overflow-hidden">
          <nav className="flex border-b border-slate-100 p-2 bg-slate-50/50">
            <TabButton id="invoices" icon={FileText} label="Faturas" />
            <TabButton id="customers" icon={Users} label="Clientes" />
            <TabButton id="templates" icon={Settings} label="Configurações" />
            <TabButton id="logs" icon={History} label="Logs" />
          </nav>

          <div className="p-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 className="animate-spin text-blue-600" size={40} />
                <p className="text-slate-400 animate-pulse">Carregando dados...</p>
              </div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  {activeTab === 'invoices' && (
                    <div className="space-y-4">
                      <div className="flex justify-between items-center mb-4">
                        <h2 className="text-lg font-semibold">Faturas em Aberto</h2>
                        <button 
                          onClick={() => { setModalType('invoice'); setEditingItem(null); setIsModalOpen(true); }}
                          className="text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center gap-1"
                        >
                          <Plus size={14} /> Adicionar Fatura
                        </button>
                      </div>
                      <div className="grid gap-4">
                        {invoices.length === 0 ? (
                          <EmptyState message="Nenhuma fatura encontrada." />
                        ) : (
                          invoices.map(inv => (
                            <motion.div 
                              layout
                              key={inv.id} 
                              className="flex items-center justify-between p-6 bg-white border border-slate-100 rounded-3xl hover:border-blue-200 transition-all shadow-sm hover:shadow-md group"
                            >
                              <div className="flex items-center gap-5">
                                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                                  {inv.status === 'paid' ? <CheckCircle size={24} /> : <DollarSign size={24} />}
                                </div>
                                <div>
                                  <h3 className="font-bold text-slate-800 text-lg leading-tight mb-1">{inv.description}</h3>
                                  <div className="flex items-center gap-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                    <span className="flex items-center gap-1"><Users size={12} /> {inv.customers?.name}</span>
                                    <span className="w-1 h-1 bg-slate-200 rounded-full"></span>
                                    <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(inv.due_date).toLocaleDateString('pt-BR')}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-8">
                                <div className="flex flex-col items-end gap-1">
                                  <p className="text-xl font-black text-slate-900 tracking-tight">R$ {Number(inv.amount).toFixed(2)}</p>
                                  <span className={`text-[10px] uppercase tracking-[0.15em] font-black px-3 py-1 rounded-lg inline-block ${
                                    inv.status === 'paid' ? 'bg-blue-100 text-blue-700' : 
                                    inv.status === 'cancelled' ? 'bg-rose-100 text-rose-700' : 
                                    'bg-orange-100 text-orange-700'
                                  }`}>
                                    {inv.status === 'pending' ? 'PENDENTE' : 
                                     inv.status === 'paid' ? 'LIQUIDADA' : 'CANCELADA'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); setModalType('invoice'); setEditingItem(inv); setIsModalOpen(true); }}
                                    className="p-3 bg-slate-50 text-slate-400 rounded-2xl hover:bg-white hover:text-blue-600 hover:shadow-md transition-all active:scale-90"
                                    title="Editar fatura"
                                  >
                                    <Edit2 size={18} />
                                  </button>
                                  <button 
                                    onClick={(e) => handleDeleteInvoice(e, inv.id, inv.description)}
                                    className="p-3 bg-slate-50 text-slate-400 rounded-2xl hover:bg-white hover:text-rose-600 hover:shadow-md transition-all active:scale-90"
                                    title="Excluir fatura"
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                  {inv.status === 'pending' && (
                                    <button 
                                      onClick={(e) => { e.stopPropagation(); handleMarkAsPaid(inv.id); }}
                                      className="p-3 bg-slate-900 text-white rounded-2xl hover:bg-emerald-600 transition-all shadow-lg shadow-slate-200 active:scale-90"
                                      title="Marcar como paga"
                                    >
                                      <CheckCircle size={18} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === 'customers' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {customers.map(c => (
                        <motion.div 
                          layout
                          key={c.id} 
                          className="p-6 bg-white border border-slate-100 rounded-[2rem] shadow-sm hover:shadow-xl transition-all group"
                        >
                          <div className="flex justify-between items-start mb-6">
                            <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                              <Users size={28} />
                            </div>
                            <div className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${c.opt_in ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>
                              {c.opt_in ? 'WhatsApp Ativo' : 'Sem Autorização'}
                            </div>
                          </div>
                          <h3 className="text-xl font-black text-slate-800 mb-1 tracking-tight">{c.name}</h3>
                          <p className="text-slate-400 text-sm font-semibold flex items-center gap-2 mb-6">
                            <Phone size={14} className="text-blue-500" /> {c.phone}
                          </p>
                          <div className="pt-5 border-t border-slate-50 flex justify-between items-center">
                            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">{c.timezone}</span>
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={(e) => { e.stopPropagation(); setModalType('customer'); setEditingItem(c); setIsModalOpen(true); }}
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Editar"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button 
                                onClick={(e) => handleDeleteCustomer(e, c.id, c.name)}
                                className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Excluir"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'templates' && (
                    <div className="space-y-8">
                      <div className="bg-blue-50/50 border border-blue-100 p-6 rounded-[2rem] flex gap-4 text-blue-800">
                        <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center shrink-0">
                          <AlertCircle className="text-blue-600" size={24} />
                        </div>
                        <div className="text-sm">
                          <p className="font-black uppercase tracking-widest text-xs mb-2">Configuração de Mensagens</p>
                          <p className="text-blue-700/80 leading-relaxed">As mensagens são enviadas via <strong>Evolution API</strong>. Personalize seus textos usando as variáveis: <code>{"{{nome}}"}</code>, <code>{"{{valor}}"}</code>, <code>{"{{descricao}}"}</code>, <code>{"{{data_venc}}"}</code> e <code>{"{{dias}}"}</code>.</p>
                        </div>
                      </div>
                      <div className="grid gap-8">
                        {templates.map(t => (
                          <div key={t.id} className="p-8 bg-slate-50/50 rounded-[2.5rem] border border-slate-100 hover:border-blue-200 transition-all group">
                            <div className="flex justify-between items-center mb-6">
                              <div className="flex items-center gap-4">
                                <span className="px-4 py-1.5 bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest rounded-full">{t.key}</span>
                                <h3 className="font-black text-slate-800 tracking-tight text-lg">
                                  Template de Mensagem
                                </h3>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t.is_active ? 'Ativo' : 'Inativo'}</span>
                                <div className={`w-12 h-6 rounded-full relative transition-all cursor-pointer ${t.is_active ? 'bg-blue-600' : 'bg-slate-300'}`}>
                                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${t.is_active ? 'right-1' : 'left-1'}`} />
                                </div>
                              </div>
                            </div>
                            <div className="space-y-4">
                              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Corpo da Mensagem</label>
                              <div className="relative">
                                <textarea 
                                  id={`template-${t.id}`}
                                  defaultValue={t.text}
                                  rows={4}
                                  className="w-full px-6 py-4 bg-white border border-slate-200 rounded-3xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none text-sm leading-relaxed text-slate-600 resize-none shadow-sm"
                                />
                                <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button 
                                    onClick={() => {
                                      const textarea = document.getElementById(`template-${t.id}`) as HTMLTextAreaElement;
                                      handleUpdateTemplate(t, textarea.value);
                                    }}
                                    className="px-4 py-2 bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-blue-600 transition-all"
                                  >
                                    Salvar Alteração
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'logs' && (
                    <div className="overflow-hidden rounded-3xl border border-slate-100">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/50">
                            <th className="py-5 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Data / Hora</th>
                            <th className="py-5 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Evento</th>
                            <th className="py-5 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Fatura</th>
                            <th className="py-5 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                            <th className="py-5 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {logs.map(log => (
                            <tr key={log.id} className="hover:bg-slate-50/30 transition-all group">
                              <td className="py-5 px-6 text-sm font-semibold text-slate-500">
                                {new Date(log.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                              </td>
                              <td className="py-5 px-6">
                                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-[10px] font-black rounded-full uppercase tracking-widest">{log.kind}</span>
                              </td>
                              <td className="py-5 px-6 text-sm font-bold text-slate-800">{log.invoices?.description}</td>
                              <td className="py-5 px-6">
                                <div className="flex items-center gap-2">
                                  <div className={`w-2 h-2 rounded-full ${
                                    log.status === 'SENT' ? 'bg-emerald-500 animate-pulse' : 
                                    log.status === 'DRAFT' ? 'bg-blue-500' : 'bg-rose-500'
                                  }`} />
                                  <span className={`text-[10px] font-black uppercase tracking-widest ${
                                    log.status === 'SENT' ? 'text-emerald-700' : 
                                    log.status === 'DRAFT' ? 'text-blue-700' : 'text-rose-700'
                                  }`}>
                                    {log.status}
                                  </span>
                                </div>
                              </td>
                              <td className="py-5 px-6 text-right">
                                <button 
                                  onClick={() => alert(JSON.stringify(log.response, null, 2))}
                                  className="px-4 py-2 bg-white border border-slate-200 text-slate-400 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all shadow-sm"
                                >
                                  Ver Payload
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </div>
      </main>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={`fixed bottom-8 left-1/2 -translate-x-1/2 px-8 py-4 rounded-3xl shadow-2xl z-[100] flex items-center gap-3 font-bold text-sm tracking-tight ${
              toast.type === 'success' ? 'bg-slate-900 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle size={20} className="text-emerald-400" /> : <AlertCircle size={20} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {isDeleteModalOpen && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden"
            >
              <div className="p-8 text-center">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto mb-6">
                  <Trash2 size={40} />
                </div>
                <h2 className="text-2xl font-black text-slate-800 tracking-tight mb-2">Confirmar Exclusão</h2>
                <p className="text-slate-500 text-sm leading-relaxed mb-8">
                  Tem certeza que deseja excluir <strong>{itemToDelete?.name}</strong>? 
                  {itemToDelete?.type === 'customer' && " Todas as faturas relacionadas também serão removidas."}
                  Esta ação não pode ser desfeita.
                </p>
                <div className="flex flex-col gap-3">
                  <button 
                    onClick={confirmDelete}
                    disabled={isSaving}
                    className="w-full py-4 bg-rose-600 text-white font-black uppercase tracking-widest rounded-2xl hover:bg-rose-700 transition-all shadow-xl shadow-rose-200 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSaving ? <Loader2 className="animate-spin" size={20} /> : "Sim, Excluir Agora"}
                  </button>
                  <button 
                    onClick={() => { setIsDeleteModalOpen(false); setItemToDelete(null); }}
                    disabled={isSaving}
                    className="w-full py-4 bg-slate-100 text-slate-600 font-black uppercase tracking-widest rounded-2xl hover:bg-slate-200 transition-all active:scale-[0.98]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {isCronModalOpen && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-slate-200">
                    <Calendar size={24} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-800 tracking-tight">Processamento de Fila</h2>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Automação Evolution API</p>
                  </div>
                </div>
                {!isCronRunning && (
                  <button 
                    onClick={() => setIsCronModalOpen(false)} 
                    className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-all active:scale-90"
                  >
                    <Plus className="rotate-45" size={24} />
                  </button>
                )}
              </div>
              <div className="p-8">
                {isCronRunning ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-6">
                    <div className="relative">
                      <div className="w-20 h-20 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Send className="text-blue-600 animate-pulse" size={24} />
                      </div>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-black text-slate-800 tracking-tight mb-1">Enviando Mensagens...</p>
                      <p className="text-sm text-slate-400 font-medium">Isso pode levar alguns segundos.</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {cronResult ? (
                      <div className="space-y-6">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="p-6 bg-emerald-50 rounded-3xl border border-emerald-100">
                            <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1">Processados</p>
                            <p className="text-3xl font-black text-emerald-700">{cronResult.processed || 0}</p>
                          </div>
                          <div className="p-6 bg-blue-50 rounded-3xl border border-blue-100">
                            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-1">Total Faturas</p>
                            <p className="text-3xl font-black text-blue-700">{invoices.length}</p>
                          </div>
                        </div>
                        <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100">
                          <p className="text-sm text-slate-600 font-medium leading-relaxed">
                            O processamento foi concluído com sucesso. As mensagens foram enviadas para a Evolution API e registradas nos logs do sistema.
                          </p>
                        </div>
                        <button 
                          onClick={() => setIsCronModalOpen(false)}
                          className="w-full py-4 bg-slate-900 text-white font-black uppercase tracking-widest rounded-2xl hover:bg-slate-800 transition-all shadow-xl active:scale-[0.98]"
                        >
                          Fechar Relatório
                        </button>
                      </div>
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-slate-500 font-medium">Erro ao carregar resultado do processamento.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
                  {modalType === 'customer' ? <Users size={24} /> : <FileText size={24} />}
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-800 tracking-tight">
                    {editingItem ? 'Editar' : 'Novo'} {modalType === 'customer' ? 'Cliente' : 'Fatura'}
                  </h2>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    {editingItem ? 'Atualize os dados abaixo' : 'Preencha os dados abaixo'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-all active:scale-90"
              >
                <Plus className="rotate-45" size={24} />
              </button>
            </div>
            <form className="p-8 space-y-6" onSubmit={async (e) => {
              e.preventDefault();
              if (isSaving) return;
              
              setIsSaving(true);
              const form = e.currentTarget;
              const formData = new FormData(form);
              const data: any = Object.fromEntries(formData.entries());
              
              // Correctly handle checkbox for opt_in
              if (modalType === 'customer') {
                data.opt_in = formData.get('opt_in') === 'on';
                // Ensure timezone is sent if required by DB
                if (!data.timezone) data.timezone = 'America/Sao_Paulo';
              }

              const endpoint = modalType === 'customer' ? '/api/customers' : '/api/invoices';
              const url = editingItem ? `${endpoint}/${editingItem.id}` : endpoint;
              const method = editingItem ? 'PUT' : 'POST';

              try {
                console.log(`${editingItem ? 'Updating' : 'Saving'} ${modalType}...`, data);
                const res = await fetch(url, {
                  method,
                  body: JSON.stringify(data),
                  headers: { 'Content-Type': 'application/json' }
                });
                
                const result = await res.json();
                
                if (res.ok) {
                  showToast(`${modalType === 'customer' ? 'Cliente' : 'Fatura'} ${editingItem ? 'atualizado' : 'salvo'} com sucesso!`);
                  setIsModalOpen(false);
                  setEditingItem(null);
                  fetchData();
                  form.reset();
                } else {
                  showToast(result.error || 'Erro ao salvar', 'error');
                }
              } catch (err) {
                console.error('Save error:', err);
                showToast('Erro de conexão ao salvar', 'error');
              } finally {
                setIsSaving(false);
              }
            }}>
              {modalType === 'customer' ? (
                <div className="space-y-5">
                  <div className="group">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Nome Completo</label>
                    <input 
                      name="name" 
                      required 
                      defaultValue={editingItem?.name}
                      placeholder="Ex: João Silva"
                      className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-300" 
                    />
                  </div>
                  <div className="group">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">WhatsApp</label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                      <input 
                        name="phone" 
                        defaultValue={editingItem?.phone}
                        placeholder="5511999999999" 
                        required 
                        className="w-full pl-12 pr-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-300" 
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2 ml-1">Formato: Código do país + DDD + Número (apenas dígitos)</p>
                  </div>
                  <div className="flex items-center gap-3 p-4 bg-blue-50/50 rounded-2xl border border-blue-100">
                    <div className="relative flex items-center">
                      <input 
                        type="checkbox" 
                        name="opt_in" 
                        defaultChecked={editingItem ? editingItem.opt_in : true} 
                        id="opt_in" 
                        className="peer w-6 h-6 border-2 border-slate-300 rounded-lg checked:bg-blue-600 checked:border-blue-600 transition-all appearance-none cursor-pointer" 
                      />
                      <CheckCircle className="absolute left-1 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" size={16} />
                    </div>
                    <label htmlFor="opt_in" className="text-sm font-semibold text-slate-700 cursor-pointer select-none">Cliente autorizou contato via WhatsApp?</label>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="group">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Cliente</label>
                    <select 
                      name="customer_id" 
                      required 
                      defaultValue={editingItem?.customer_id}
                      className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer"
                    >
                      <option value="">Selecione um cliente...</option>
                      {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="group">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Descrição da Fatura</label>
                    <input 
                      name="description" 
                      required 
                      defaultValue={editingItem?.description}
                      placeholder="Ex: Mensalidade Março" 
                      className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-300" 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-5">
                    <div className="group">
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Valor (R$)</label>
                      <input 
                        name="amount" 
                        type="number" 
                        step="0.01" 
                        required 
                        defaultValue={editingItem?.amount}
                        placeholder="0,00" 
                        className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-300" 
                      />
                    </div>
                    <div className="group">
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Vencimento</label>
                      <input 
                        name="due_date" 
                        type="date" 
                        required 
                        defaultValue={editingItem?.due_date}
                        className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all" 
                      />
                    </div>
                  </div>
                  {editingItem && (
                    <div className="group">
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 group-focus-within:text-blue-600 transition-colors">Status</label>
                      <select 
                        name="status" 
                        required 
                        defaultValue={editingItem?.status}
                        className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer"
                      >
                        <option value="open">Pendente</option>
                        <option value="paid">Liquidada</option>
                        <option value="cancelled">Cancelada</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
              <button 
                type="submit" 
                disabled={isSaving}
                className="w-full py-4 bg-blue-600 text-white font-black uppercase tracking-widest rounded-2xl hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all shadow-xl shadow-blue-200 flex items-center justify-center gap-3 active:scale-[0.98]"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} />
                    Salvar Registro
                  </>
                )}
              </button>
            </form>
          </motion.div>
        </div>
      )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-slate-50/50 rounded-[2rem] border-2 border-dashed border-slate-200">
      <div className="w-20 h-20 bg-white rounded-3xl shadow-sm flex items-center justify-center mb-6">
        <AlertCircle size={40} className="text-slate-200" />
      </div>
      <p className="font-bold text-slate-400 tracking-tight">{message}</p>
      <p className="text-xs text-slate-300 mt-1">Tente adicionar um novo registro para começar.</p>
    </div>
  );
}
