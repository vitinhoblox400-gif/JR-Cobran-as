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
  DollarSign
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
  status: 'open' | 'paid' | 'cancelled';
  customers?: { name: string };
};

type Template = {
  id: string;
  event_type: string;
  template_name: string;
  body_text: string;
  days_offset: number;
  is_active: boolean;
};

type Log = {
  id: string;
  invoice_id: string;
  event_type: string;
  status: string;
  response_payload: any;
  created_at: string;
  invoices?: { description: string };
};

export default function ZapBillingDashboard() {
  const [activeTab, setActiveTab] = useState<'customers' | 'invoices' | 'templates' | 'logs'>('invoices');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'customer' | 'invoice' | null>(null);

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
      if (res.ok) {
        fetchData();
        alert('Pagamento processado!');
      }
    } catch (err) {
      alert('Erro ao processar pagamento');
    }
  };

  const handleRunCron = async () => {
    if (!confirm('Deseja processar os lembretes agora?')) return;
    try {
      const res = await fetch('/api/cron/process-reminders');
      const data = await res.json();
      alert(`Processado! ${data.processed || 0} mensagens enviadas/logadas.`);
      fetchData();
    } catch (err) {
      alert('Erro ao rodar cron');
    }
  };

  // --- Render Helpers ---
  const TabButton = ({ id, icon: Icon, label }: { id: any, icon: any, label: string }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center gap-2 px-6 py-3 border-b-2 transition-all ${
        activeTab === id 
          ? 'border-emerald-500 text-emerald-600 bg-emerald-50/50' 
          : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
      }`}
    >
      <Icon size={18} />
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-200">
              <Send size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">ZapBilling</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={handleRunCron}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-all text-sm font-medium"
            >
              <Calendar size={16} />
              Rodar Cron Manual
            </button>
            <button 
              onClick={() => { setModalType('customer'); setIsModalOpen(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-all text-sm font-medium shadow-md shadow-emerald-100"
            >
              <Plus size={16} />
              Novo Cliente
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Tabs */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-8">
          <nav className="flex border-b border-slate-100">
            <TabButton id="invoices" icon={FileText} label="Faturas" />
            <TabButton id="customers" icon={Users} label="Clientes" />
            <TabButton id="templates" icon={Settings} label="Configurações" />
            <TabButton id="logs" icon={History} label="Logs de Envio" />
          </nav>

          <div className="p-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 className="animate-spin text-emerald-500" size={40} />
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
                          onClick={() => { setModalType('invoice'); setIsModalOpen(true); }}
                          className="text-emerald-600 hover:text-emerald-700 font-medium text-sm flex items-center gap-1"
                        >
                          <Plus size={14} /> Adicionar Fatura
                        </button>
                      </div>
                      <div className="grid gap-4">
                        {invoices.length === 0 ? (
                          <EmptyState message="Nenhuma fatura encontrada." />
                        ) : (
                          invoices.map(inv => (
                            <div key={inv.id} className="flex items-center justify-between p-4 bg-white border border-slate-100 rounded-xl hover:border-emerald-200 transition-all shadow-sm group">
                              <div className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center ${inv.status === 'paid' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                  {inv.status === 'paid' ? <CheckCircle size={20} /> : <DollarSign size={20} />}
                                </div>
                                <div>
                                  <h3 className="font-semibold text-slate-800">{inv.description}</h3>
                                  <p className="text-sm text-slate-500 flex items-center gap-1">
                                    <Users size={12} /> {inv.customers?.name} • <Calendar size={12} /> Vence em {new Date(inv.due_date).toLocaleDateString('pt-BR')}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-6">
                                <div className="text-right">
                                  <p className="text-lg font-bold text-slate-900">R$ {Number(inv.amount).toFixed(2)}</p>
                                  <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full ${inv.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                    {inv.status === 'open' ? 'Em Aberto' : 'Paga'}
                                  </span>
                                </div>
                                {inv.status === 'open' && (
                                  <button 
                                    onClick={() => handleMarkAsPaid(inv.id)}
                                    className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-500 hover:text-white transition-all opacity-0 group-hover:opacity-100"
                                    title="Marcar como paga"
                                  >
                                    <CheckCircle size={20} />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === 'customers' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {customers.map(c => (
                        <div key={c.id} className="p-5 bg-white border border-slate-100 rounded-2xl shadow-sm hover:shadow-md transition-all">
                          <div className="flex justify-between items-start mb-4">
                            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500">
                              <Users size={24} />
                            </div>
                            <div className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${c.opt_in ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                              {c.opt_in ? 'Opt-in Ativo' : 'Sem Opt-in'}
                            </div>
                          </div>
                          <h3 className="text-lg font-bold text-slate-800 mb-1">{c.name}</h3>
                          <p className="text-slate-500 text-sm flex items-center gap-2 mb-4">
                            <Phone size={14} /> {c.phone}
                          </p>
                          <div className="pt-4 border-t border-slate-50 flex justify-between items-center">
                            <span className="text-xs text-slate-400">{c.timezone}</span>
                            <button className="text-emerald-600 text-xs font-bold hover:underline">Ver Faturas</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'templates' && (
                    <div className="space-y-6">
                      <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex gap-3 text-amber-800 mb-6">
                        <AlertCircle className="shrink-0" />
                        <div className="text-sm">
                          <p className="font-bold mb-1">Aviso sobre WhatsApp Cloud API</p>
                          <p>Mensagens proativas (fora da janela de 24h) exigem <strong>Templates Aprovados</strong> no Meta. Se o campo &quot;Nome do Template&quot; estiver vazio, o sistema operará em modo rascunho (apenas log).</p>
                        </div>
                      </div>
                      <div className="grid gap-6">
                        {templates.map(t => (
                          <div key={t.id} className="p-6 bg-slate-50 rounded-2xl border border-slate-200">
                            <div className="flex justify-between items-center mb-4">
                              <div className="flex items-center gap-3">
                                <span className="px-3 py-1 bg-slate-800 text-white text-[10px] font-bold rounded-full">{t.event_type}</span>
                                <h3 className="font-bold text-slate-700">
                                  {t.days_offset === 0 ? 'No dia do vencimento' : 
                                   t.days_offset < 0 ? `${Math.abs(t.days_offset)} dias antes` : 
                                   `${t.days_offset} dias após`}
                                </h3>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-400">Ativo</span>
                                <div className={`w-10 h-5 rounded-full relative transition-all ${t.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                                  <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${t.is_active ? 'right-1' : 'left-1'}`} />
                                </div>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                              <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Nome do Template (Meta)</label>
                                <input 
                                  type="text" 
                                  defaultValue={t.template_name}
                                  placeholder="Ex: lembrete_cobranca_v1"
                                  className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Texto da Mensagem (Rascunho)</label>
                                <textarea 
                                  defaultValue={t.body_text}
                                  rows={3}
                                  className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm resize-none"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'logs' && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100">
                            <th className="py-4 px-2 text-xs font-bold text-slate-400 uppercase">Data</th>
                            <th className="py-4 px-2 text-xs font-bold text-slate-400 uppercase">Evento</th>
                            <th className="py-4 px-2 text-xs font-bold text-slate-400 uppercase">Fatura</th>
                            <th className="py-4 px-2 text-xs font-bold text-slate-400 uppercase">Status</th>
                            <th className="py-4 px-2 text-xs font-bold text-slate-400 uppercase">Resposta API</th>
                          </tr>
                        </thead>
                        <tbody>
                          {logs.map(log => (
                            <tr key={log.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-all">
                              <td className="py-4 px-2 text-sm text-slate-600">{new Date(log.created_at).toLocaleString('pt-BR')}</td>
                              <td className="py-4 px-2">
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded uppercase">{log.event_type}</span>
                              </td>
                              <td className="py-4 px-2 text-sm font-medium text-slate-800">{log.invoices?.description}</td>
                              <td className="py-4 px-2">
                                <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                                  log.status === 'SENT' ? 'bg-emerald-100 text-emerald-700' : 
                                  log.status === 'DRAFT' ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'
                                }`}>
                                  {log.status}
                                </span>
                              </td>
                              <td className="py-4 px-2">
                                <button 
                                  onClick={() => alert(JSON.stringify(log.response_payload, null, 2))}
                                  className="text-xs text-emerald-600 hover:underline"
                                >
                                  Ver JSON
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

      {/* Modals */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-slate-800">
                {modalType === 'customer' ? 'Novo Cliente' : 'Nova Fatura'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <Plus className="rotate-45" />
              </button>
            </div>
            <form className="p-6 space-y-4" onSubmit={async (e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const data = Object.fromEntries(formData.entries());
              
              const endpoint = modalType === 'customer' ? '/api/customers' : '/api/invoices';
              const res = await fetch(endpoint, {
                method: 'POST',
                body: JSON.stringify(data),
                headers: { 'Content-Type': 'application/json' }
              });
              
              if (res.ok) {
                setIsModalOpen(false);
                fetchData();
              } else {
                alert('Erro ao salvar');
              }
            }}>
              {modalType === 'customer' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Nome Completo</label>
                    <input name="name" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">WhatsApp (E.164)</label>
                    <input name="phone" placeholder="+5511999999999" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" name="opt_in" defaultChecked id="opt_in" className="w-4 h-4 text-emerald-500" />
                    <label htmlFor="opt_in" className="text-sm text-slate-600">Cliente autorizou contato?</label>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Cliente</label>
                    <select name="customer_id" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none">
                      {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Descrição</label>
                    <input name="description" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Valor (R$)</label>
                      <input name="amount" type="number" step="0.01" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Vencimento</label>
                      <input name="due_date" type="date" required className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
                    </div>
                  </div>
                </>
              )}
              <button type="submit" className="w-full py-3 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100">
                Salvar Registro
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-400">
      <AlertCircle size={48} className="mb-2 opacity-20" />
      <p>{message}</p>
    </div>
  );
}
