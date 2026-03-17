'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  FileText, 
  Plus, 
  Search, 
  Filter,
  CheckCircle2, 
  Clock, 
  AlertCircle,
  MoreVertical,
  Calendar,
  DollarSign,
  User,
  Trash2,
  Send,
  ArrowLeft,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Modal } from '@/app/components/ui/Modal';

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAutoProcessing, setIsAutoProcessing] = useState(false);
  
  const [alertConfig, setAlertConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
    onConfirm?: () => void;
    confirmText?: string;
    cancelText?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });

  const showAlert = (title: string, message: string, type: any = 'info', onConfirm?: () => void, confirmText?: string, cancelText?: string) => {
    setAlertConfig({ isOpen: true, title, message, type, onConfirm, confirmText, cancelText });
  };

  const [newInvoice, setNewInvoice] = useState({
    customer_id: '',
    description: '',
    amount: '',
    due_date: '',
  });
  const [accountId, setAccountId] = useState<string | null>(null);

  async function fetchData() {
    setLoading(true);
    try {
      // Get current user's account
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('account_id')
          .eq('id', user.id)
          .single();
        
        if (profile) {
          setAccountId(profile.account_id);
        }
      }

      const [
        { data: invData },
        { data: custData }
      ] = await Promise.all([
        supabase.from('invoices').select('*, customers(*)').order('due_date', { ascending: true }),
        supabase.from('customers').select('*').order('name', { ascending: true })
      ]);
      setInvoices(invData || []);
      setCustomers(custData || []);
    } catch (err) {
      console.error('[Invoices] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function handleAddInvoice(e: React.FormEvent) {
    e.preventDefault();
    
    if (!accountId) {
      showAlert('Erro', 'Não foi possível identificar sua conta. Tente recarregar a página.', 'error');
      return;
    }

    const { error } = await supabase.from('invoices').insert([{
      ...newInvoice,
      account_id: accountId,
      amount: parseFloat(newInvoice.amount.replace(',', '.'))
    }]);

    if (!error) {
      setNewInvoice({ customer_id: '', description: '', amount: '', due_date: '' });
      setIsModalOpen(false);
      fetchData();
      showAlert('Sucesso', 'Cobrança criada com sucesso!', 'success');
    } else {
      console.error('[Invoices] Insert error:', error);
      showAlert('Erro', `Erro ao criar cobrança: ${error.message}`, 'error');
    }
  }

  async function handleConfirmPayment() {
    if (!selectedInvoice) return;
    setIsProcessing(true);
    
    try {
      const res = await fetch('/api/invoices/confirm-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: selectedInvoice.id }),
      });

      if (res.ok) {
        setIsConfirmModalOpen(false);
        setSelectedInvoice(null);
        fetchData();
      } else {
        showAlert('Erro', 'Erro ao confirmar pagamento.', 'error');
      }
    } catch (error) {
      console.error(error);
      showAlert('Erro', 'Erro de conexão.', 'error');
    } finally {
      setIsProcessing(false);
    }
  }

  async function prepareManualSend(templateKey: string) {
    if (!selectedInvoice) return;
    setIsProcessing(true);
    try {
      // Fetch templates for this key. We don't filter by account_id here to be more flexible,
      // but we'll prioritize the one belonging to the user's account if multiple exist.
      const { data: templates, error: tempError } = await supabase
        .from('message_templates')
        .select('*')
        .eq('key', templateKey);

      if (tempError) {
        console.error('[Manual Send] Error fetching template:', tempError);
        showAlert('Erro', 'Erro ao buscar template no banco de dados.', 'error');
        return;
      }

      if (!templates || templates.length === 0) {
        console.warn(`[Manual Send] No template found for key: ${templateKey}`);
        showAlert('Erro', 'Template não encontrado. Por favor, inicialize os padrões na página de Templates.', 'error');
        return;
      }

      // If multiple templates found, try to find one with an account_id (owned by the user)
      // otherwise fallback to the first one found.
      const template = templates.find(t => t.account_id !== null) || templates[0];
      console.log(`[Manual Send] Using template: ${template.key} (ID: ${template.id}, Account: ${template.account_id})`);

      const variables = {
        nome: selectedInvoice.customers.name,
        descricao: selectedInvoice.description,
        valor: selectedInvoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        data_vencimento: new Date(selectedInvoice.due_date + 'T12:00:00Z').toLocaleDateString('pt-BR'),
      };

      let text = template.text;
      Object.entries(variables).forEach(([key, value]) => {
        text = text.replace(new RegExp(`{{${key}}}`, 'g'), value);
      });

      setEditingMessage(text);
      setSelectedTemplate(templateKey);
    } catch (err) {
      showAlert('Erro', 'Erro ao carregar template.', 'error');
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleManualSend() {
    if (!selectedInvoice || !editingMessage) return;
    
    showAlert(
      'Confirmar Envio',
      'Deseja enviar esta mensagem agora para o cliente?',
      'confirm',
      async () => {
        setIsProcessing(true);
        try {
          const res = await fetch('/api/invoices/send-manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              invoiceId: selectedInvoice.id,
              templateKey: selectedTemplate,
              customMessage: editingMessage
            }),
          });
          
          if (res.ok) {
            showAlert('Sucesso', 'Mensagem enviada com sucesso!', 'success');
            setIsSendModalOpen(false);
            setSelectedTemplate(null);
            setEditingMessage('');
          } else {
            const data = await res.json();
            showAlert('Erro', data.error || 'Erro ao enviar mensagem.', 'error');
          }
        } catch (error) {
          showAlert('Erro', 'Erro de conexão.', 'error');
        } finally {
          setIsProcessing(false);
        }
      }
    );
  }

  async function handleDeleteInvoice(id: string) {
    showAlert(
      'Excluir Cobrança',
      'Tem certeza que deseja excluir esta cobrança? Esta ação não pode ser desfeita.',
      'warning',
      async () => {
        await supabase.from('invoices').delete().eq('id', id);
        fetchData();
      },
      'Excluir',
      'Cancelar'
    );
  }

  async function handleAutoBilling() {
    showAlert(
      'Processar Automático',
      'Deseja processar as cobranças automáticas agora? O sistema enviará mensagens para todas as faturas vencidas ou que vencem hoje.',
      'confirm',
      async () => {
        setIsAutoProcessing(true);
        try {
          const res = await fetch('/api/cron/billing?manual=true');
          const data = await res.json();
          
          if (res.ok) {
            showAlert('Concluído', `Processamento concluído! ${data.processed} mensagens enviadas.`, 'success');
            fetchData();
          } else {
            showAlert('Erro', data.error || 'Erro ao processar cobranças.', 'error');
          }
        } catch (error) {
          showAlert('Erro', 'Erro de conexão ao processar cobranças.', 'error');
        } finally {
          setIsAutoProcessing(false);
        }
      }
    );
  }

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.customers.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         inv.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string, dueDate?: string) => {
    if (status === 'paid') {
      return <span className="bg-emerald-50 text-emerald-600 px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 w-fit"><CheckCircle2 size={12} /> Pago</span>;
    }
    
    const isOverdue = dueDate && new Date(dueDate + 'T23:59:59') < new Date();
    
    if (status === 'pending' && isOverdue) {
      return <span className="bg-rose-50 text-rose-600 px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 w-fit"><AlertCircle size={12} /> Atrasado</span>;
    }

    if (status === 'pending') {
      return <span className="bg-amber-50 text-amber-600 px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 w-fit"><Clock size={12} /> Pendente</span>;
    }

    return <span className="bg-slate-50 text-slate-600 px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 w-fit">{status}</span>;
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Cobranças</h2>
          <p className="text-slate-500 text-sm">Gerencie faturas e pagamentos.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleAutoBilling}
            disabled={isAutoProcessing}
            className="bg-white text-slate-600 border border-slate-200 px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-slate-50 transition-all shadow-sm disabled:opacity-50"
          >
            {isAutoProcessing ? <Loader2 size={18} className="animate-spin text-indigo-600" /> : <Clock size={18} className="text-indigo-600" />}
            Processar Automático
          </button>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-sm shadow-indigo-200"
          >
            <Plus size={20} />
            Nova Cobrança
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[300px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Buscar por cliente ou descrição..." 
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-slate-400" />
            <select 
              className="bg-white border border-slate-200 rounded-xl text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos Status</option>
              <option value="pending">Pendentes</option>
              <option value="paid">Pagos</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Cliente / Descrição</th>
                <th className="px-6 py-4">Valor</th>
                <th className="px-6 py-4">Vencimento</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400">Carregando...</td></tr>
              ) : filteredInvoices.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400">Nenhuma cobrança encontrada.</td></tr>
              ) : filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/50 transition-all group">
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-800">{inv.customers.name}</span>
                      <span className="text-xs text-slate-500">{inv.description}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-semibold text-slate-700">
                      {Number(inv.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Calendar size={14} className="text-slate-400" />
                      {new Date(inv.due_date + 'T12:00:00Z').toLocaleDateString('pt-BR')}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {getStatusBadge(inv.status, inv.due_date)}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {inv.status === 'pending' && (
                        <>
                          <button 
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setIsSendModalOpen(true);
                            }}
                            className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                            title="Enviar Cobrança Manual"
                          >
                            <Send size={18} />
                          </button>
                          <button 
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setIsConfirmModalOpen(true);
                            }}
                            className="bg-emerald-600 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-emerald-700 transition-all shadow-sm shadow-emerald-100"
                          >
                            Confirmar Pagamento
                          </button>
                        </>
                      )}
                      <button 
                        onClick={() => handleDeleteInvoice(inv.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Nova Cobrança */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-xl font-bold text-slate-800">Nova Cobrança</h3>
              <p className="text-slate-500 text-sm">Crie uma nova fatura para um cliente.</p>
            </div>
            <form onSubmit={handleAddInvoice} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-700">Cliente</label>
                <select 
                  required
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  value={newInvoice.customer_id}
                  onChange={(e) => setNewInvoice({ ...newInvoice, customer_id: e.target.value })}
                >
                  <option value="">Selecione um cliente</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-700">Descrição</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  placeholder="Ex: Mensalidade Março"
                  value={newInvoice.description}
                  onChange={(e) => setNewInvoice({ ...newInvoice, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700">Valor (R$)</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    placeholder="0,00"
                    value={newInvoice.amount}
                    onChange={(e) => setNewInvoice({ ...newInvoice, amount: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700">Vencimento</label>
                  <input 
                    type="date" 
                    required
                    className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    value={newInvoice.due_date}
                    onChange={(e) => setNewInvoice({ ...newInvoice, due_date: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 pt-4">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-50 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-all shadow-sm shadow-indigo-200"
                >
                  Criar Cobrança
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Popup Confirmação de Pagamento */}
      <AnimatePresence>
        {isConfirmModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden"
            >
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <DollarSign size={32} />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Confirmar Pagamento?</h3>
                <p className="text-slate-500 text-sm">
                  Tem certeza que deseja confirmar o pagamento desta cobrança? Uma mensagem de agradecimento será enviada automaticamente via WhatsApp.
                </p>
                <div className="bg-slate-50 p-4 rounded-xl text-left space-y-1">
                  <p className="text-xs text-slate-400 uppercase font-semibold">Detalhes</p>
                  <p className="text-sm font-medium text-slate-700">{selectedInvoice?.customers.name}</p>
                  <p className="text-sm text-slate-600">{selectedInvoice?.description}</p>
                  <p className="text-lg font-bold text-indigo-600">
                    {Number(selectedInvoice?.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>
              <div className="p-6 bg-slate-50 flex items-center gap-3">
                <button 
                  disabled={isProcessing}
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-white transition-all disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button 
                  disabled={isProcessing}
                  onClick={handleConfirmPayment}
                  className="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 transition-all shadow-sm shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isProcessing ? 'Processando...' : 'Sim, Confirmar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Popup Enviar Cobrança Manual */}
      <AnimatePresence>
        {isSendModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden"
            >
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Send size={32} />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Enviar Cobrança Manual</h3>
                <div className="bg-slate-50 p-3 rounded-xl inline-block">
                  <p className="text-xs font-bold text-slate-500 uppercase">Cliente</p>
                  <p className="text-sm font-bold text-indigo-600">{selectedInvoice?.customers?.name}</p>
                </div>
                <p className="text-slate-500 text-sm">
                  Escolha qual template de mensagem deseja enviar ou edite o texto antes de disparar.
                </p>
              </div>
              <div className="p-6 bg-slate-50 space-y-4 max-h-[500px] overflow-y-auto">
                {!selectedTemplate ? (
                  <div className="space-y-3">
                    {[
                      { key: 'before_due', label: 'Lembrete: Vencimento (Padrão)' },
                      { key: 'after_due', label: 'Cobrança: Atraso (Padrão)' },
                      { key: 'before_due_2d', label: 'Lembrete: 2 Dias Antes' },
                      { key: 'before_due_1d', label: 'Lembrete: 1 Dia Antes' },
                      { key: 'due_today', label: 'Aviso: Vencimento Hoje' },
                      { key: 'after_due_1d', label: 'Cobrança: 1 Dia de Atraso' },
                      { key: 'after_due_3d', label: 'Cobrança: 3 Dias de Atraso' },
                      { key: 'after_due_7d', label: 'Cobrança: 7 Dias de Atraso' },
                      { key: 'paid_confirmation', label: 'Confirmação: Pagamento' },
                    ].map((item) => (
                      <button 
                        key={item.key}
                        disabled={isProcessing}
                        onClick={() => {
                          console.log(`[Manual Send UI] Template button clicked: ${item.key}`);
                          prepareManualSend(item.key);
                        }}
                        className="w-full px-4 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold hover:bg-indigo-50 hover:border-indigo-200 transition-all flex items-center justify-between group"
                      >
                        {item.label}
                        <Send size={16} className="text-slate-300 group-hover:text-indigo-600" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <button 
                        onClick={() => {
                          setSelectedTemplate(null);
                          setEditingMessage('');
                        }}
                        className="flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 transition-all"
                      >
                        <ArrowLeft size={14} />
                        Voltar
                      </button>
                      <span className="text-xs font-bold text-slate-400 uppercase">Editar Mensagem</span>
                    </div>
                    <textarea 
                      value={editingMessage}
                      onChange={(e) => setEditingMessage(e.target.value)}
                      rows={8}
                      className="w-full p-4 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all resize-none"
                    />
                    <button 
                      disabled={isProcessing}
                      onClick={handleManualSend}
                      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all disabled:opacity-50"
                    >
                      {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                      Enviar Agora
                    </button>
                  </div>
                )}
                
                <div className="pt-2">
                  <button 
                    disabled={isProcessing}
                    onClick={() => {
                      setIsSendModalOpen(false);
                      setSelectedTemplate(null);
                      setEditingMessage('');
                    }}
                    className="w-full px-4 py-2 text-slate-500 text-sm font-medium hover:text-slate-800 transition-all"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Alerta/Confirmação Genérico */}
      <Modal
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
        title={alertConfig.title}
        type={alertConfig.type}
        showConfirm={!!alertConfig.onConfirm}
        showCancel={alertConfig.type === 'confirm' || alertConfig.type === 'warning'}
        onConfirm={() => {
          if (alertConfig.onConfirm) alertConfig.onConfirm();
          setAlertConfig(prev => ({ ...prev, isOpen: false }));
        }}
        confirmText={alertConfig.confirmText}
        cancelText={alertConfig.cancelText}
      >
        {alertConfig.message}
      </Modal>
    </div>
  );
}
