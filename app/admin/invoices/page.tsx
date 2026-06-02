'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { getAccount } from '@/lib/supabase/account';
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
  Edit,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Upload,
  Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Modal } from '@/app/components/ui/Modal';

export default function InvoicesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<any>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAutoProcessing, setIsAutoProcessing] = useState(false);
  
  // Payment confirmation fields
  const [paymentMethod, setPaymentMethod] = useState<'dinheiro' | 'pix'>('pix');
  const [paymentDetails, setPaymentDetails] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => {
    const now = new Date().toISOString();
    return now.includes('T') ? now.split('T')[0] : now;
  });
  const [paymentProof, setPaymentProof] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  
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
    scheduled_time: '09:00',
    scheduled_template_key: 'before_due',
    reminders_enabled: ['before_due', 'due_today', 'after_due'] as string[]
  });
  const [accountId, setAccountId] = useState<string | null>(null);
  const [availableTemplates, setAvailableTemplates] = useState<any[]>([]);
  const [hasRemindersSupport, setHasRemindersSupport] = useState(false);
  const [hasScheduledSupport, setHasScheduledSupport] = useState(false);

  const getTemplateTitle = (key: string) => {
    switch (key) {
      case 'before_due': return 'Lembrete de Vencimento (Padrão)';
      case 'after_due': return 'Aviso de Atraso (Padrão)';
      case 'before_due_2d': return 'Lembrete: 2 dias antes';
      case 'before_due_1d': return 'Lembrete: 1 dia antes';
      case 'due_today': return 'Aviso: Vencimento Hoje';
      case 'after_due_1d': return 'Aviso: 1 dia de atraso';
      case 'after_due_3d': return 'Aviso: 3 dias de atraso';
      case 'after_due_7d': return 'Aviso: 7 dias de atraso';
      case 'paid_confirmation': return 'Confirmação de Pagamento';
      default: return key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }
  };

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    try {
      // Get current user's account using the robust helper
      const { accountId: id, error: accError } = await getAccount(supabase);
      if (id) {
        setAccountId(id);
        
        // Check for column support
        const { data: colCheck } = await supabase.from('invoices').select('scheduled_time, reminders_enabled').limit(1);
        const { error: scheduledError } = await supabase.from('invoices').select('scheduled_time').limit(1);
        const { error: remindersError } = await supabase.from('invoices').select('reminders_enabled').limit(1);
        
        setHasScheduledSupport(!scheduledError);
        setHasRemindersSupport(!remindersError);
        
        const [
          { data: invData },
          { data: custData },
          { data: tempData }
        ] = await Promise.all([
          supabase.from('invoices').select('*, customers(*)').eq('account_id', id).order('due_date', { ascending: true }),
          supabase.from('customers').select('*').eq('account_id', id).order('name', { ascending: true }),
          supabase.from('message_templates').select('*').eq('account_id', id).order('key', { ascending: true })
        ]);

        setInvoices(invData || []);
        setCustomers(custData || []);
        setAvailableTemplates(tempData || []);
      } else {
        console.error('[Invoices] Could not identify account:', accError);
        showAlert('Erro de Configuração', accError || 'Não foi possível identificar sua conta. Verifique as chaves do Supabase nas configurações.', 'error');
      }
    } catch (err) {
      console.error('[Invoices] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSubmitInvoice(e: React.FormEvent) {
    e.preventDefault();
    
    if (!accountId) {
      showAlert('Erro', 'Não foi possível identificar sua conta. Tente recarregar a página.', 'error');
      return;
    }

    const invoiceData: any = {
      customer_id: newInvoice.customer_id,
      description: newInvoice.description,
      amount: parseFloat(newInvoice.amount.toString().replace(',', '.')),
      due_date: newInvoice.due_date,
      account_id: accountId,
    };

    if (hasScheduledSupport) {
      invoiceData.scheduled_time = newInvoice.scheduled_time || '09:00';
      invoiceData.scheduled_template_key = newInvoice.scheduled_template_key || 'before_due';
    }
    
    if (hasRemindersSupport) {
      invoiceData.reminders_enabled = newInvoice.reminders_enabled;
    }

    if (editingInvoice) {
      const { error } = await supabase
        .from('invoices')
        .update(invoiceData)
        .eq('id', editingInvoice.id);

      if (!error) {
        setEditingInvoice(null);
        setNewInvoice({ 
          customer_id: '', 
          description: '', 
          amount: '', 
          due_date: '',
          scheduled_time: '09:00',
          scheduled_template_key: 'before_due',
          reminders_enabled: ['before_due', 'due_today', 'after_due']
        });
        setIsModalOpen(false);
        fetchData();
        showAlert('Sucesso', 'Cobrança atualizada com sucesso!', 'success');
      } else {
        console.error('[Invoices] Update error:', error);
        showAlert('Erro', `Erro ao atualizar cobrança: ${error.message || JSON.stringify(error)}`, 'error');
      }
    } else {
      const { error } = await supabase.from('invoices').insert([invoiceData]);

      if (!error) {
        setNewInvoice({ 
          customer_id: '', 
          description: '', 
          amount: '', 
          due_date: '',
          scheduled_time: '09:00',
          scheduled_template_key: 'before_due',
          reminders_enabled: ['before_due', 'due_today', 'after_due']
        });
        setIsModalOpen(false);
        fetchData();
        showAlert('Sucesso', 'Cobrança criada com sucesso!', 'success');
      } else {
        console.error('[Invoices] Insert error:', error);
        showAlert('Erro', `Erro ao criar cobrança: ${error.message || JSON.stringify(error)}`, 'error');
      }
    }
  }

  async function handleConfirmPayment() {
    if (!selectedInvoice) return;
    setIsProcessing(true);
    
    try {
      let proofUrl = null;
      if (paymentMethod === 'pix' && paymentProof) {
        setIsUploading(true);
        const fileExt = (paymentProof.name && typeof paymentProof.name === 'string' && paymentProof.name.includes('.')) 
          ? paymentProof.name.split('.').pop() || 'png' 
          : 'png';
        const fileName = `${selectedInvoice.id}_${Date.now()}.${fileExt}`;
        const filePath = `proofs/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('payment_proofs')
          .upload(filePath, paymentProof);
          
        if (uploadError) {
          console.error('[Invoices] Upload error:', uploadError);
          // If bucket doesn't exist, we might get an error.
          // In a real app, we'd ensure the bucket exists.
        } else {
          const { data: { publicUrl } } = supabase.storage
            .from('payment_proofs')
            .getPublicUrl(filePath);
          proofUrl = publicUrl;
        }
      }

      const res = await fetch('/api/invoices/confirm-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          invoiceId: selectedInvoice.id,
          paymentMethod,
          paymentDetails: paymentMethod === 'dinheiro' ? paymentDetails : null,
          paymentDate,
          paymentProofUrl: proofUrl
        }),
      });

      if (res.ok) {
        setIsConfirmModalOpen(false);
        setPaymentMethod('pix');
        setPaymentDetails('');
        setPaymentProof(null);
        fetchData();
        
        showAlert(
          'Sucesso', 
          'Pagamento confirmado! Como o seu sistema é mensal, deseja recriar esta cobrança para o mês que vem automaticamente?',
          'confirm',
          async () => {
             // Create recurring invoice for the next month
             setIsProcessing(true);
             try {
                const nextMonthDueDate = new Date(selectedInvoice.due_date + 'T12:00:00Z');
                nextMonthDueDate.setMonth(nextMonthDueDate.getMonth() + 1);
                
                const newInvData = {
                  customer_id: selectedInvoice.customer_id,
                  description: selectedInvoice.description,
                  amount: selectedInvoice.amount,
                  due_date: nextMonthDueDate.toISOString().split('T')[0],
                  account_id: accountId,
                  scheduled_time: selectedInvoice.scheduled_time || '09:00',
                  scheduled_template_key: selectedInvoice.scheduled_template_key || 'before_due',
                  reminders_enabled: selectedInvoice.reminders_enabled || ['before_due', 'due_today', 'after_due']
                };
                
                const { error } = await supabase.from('invoices').insert([newInvData]);
                
                if (!error) {
                   showAlert('Feito!', 'Fatura para o próximo mês criada com sucesso!', 'success');
                   fetchData();
                } else {
                   showAlert('Erro', 'Não foi possível criar fatura recorrente.', 'error');
                }
             } finally {
                setIsProcessing(false);
                setSelectedInvoice(null);
             }
          },
          'Sim, Criar',
          'Não'
        );
        
        // Se a pessoa clica noutro lugar ou Cancelar, precisa limpar selectedInvoice?
        // Sim, o modal de alerta reseta a si mesmo, mas para o selectedInvoice precisamos garantir q seja nulo.
        // O ideal é limpar no final se não clicou em nada, mas o Modal component é global.
        // Então daremos setTimeout se necessário ou só deixar ali e qdo fechar o alert limpar.
        // Mas a UI do InvoicesPage vai dar erro? Não.
      } else {
        const data = await res.json();
        showAlert('Erro', data.error || 'Erro ao confirmar pagamento.', 'error');
      }
    } catch (error) {
      console.error(error);
      showAlert('Erro', 'Erro de conexão.', 'error');
    } finally {
      setIsProcessing(false);
      setIsUploading(false);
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
      'Deseja processar as cobranças automáticas agora? O sistema enviará mensagens para todas as faturas agendadas para o horário atual ou anterior que ainda não foram enviadas hoje.',
      'confirm',
      async () => {
        setIsAutoProcessing(true);
        try {
          const { data: { session } } = await supabase.auth.getSession();
          
          const headers: Record<string, string> = {};
          if (session?.access_token) {
            headers['Authorization'] = `Bearer ${session.access_token}`;
          }

          const res = await fetch('/cron-run?manual=true', {
            headers
          });
          const data = await res.json();
          
          if (res.ok) {
            console.log('[Cron Manual Run Results]:', data);
            
            let message = `Processamento concluído! ${data.sent} mensagens enviadas.`;
            if (data.sent === 0 && data.ignored > 0) {
              message += `\n\n${data.ignored} faturas foram ignoradas. Motivos comuns:\n- O lembrete está agendado para uma data no futuro.\n- A fatura já passou da data de vencimento e o lembrete está obsoleto.\n- A mensagem já foi enviada anteriormente.\n\nVerifique o console (F12) para os logs detalhados.`;
            }

            if (data.details && Array.isArray(data.details)) {
              data.details.forEach((line: string) => console.log(line));
            }
            showAlert('Concluído', message, 'success');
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
      return <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit border border-emerald-500/20"><CheckCircle2 size={12} /> Pago</span>;
    }
    
    const isOverdue = dueDate && new Date(dueDate + 'T23:59:59') < new Date();
    
    if (status === 'pending' && isOverdue) {
      return <span className="bg-destructive/10 text-destructive px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit border border-destructive/20"><AlertCircle size={12} /> Atrasado</span>;
    }

    if (status === 'pending') {
      return <span className="bg-amber-500/10 text-amber-500 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit border border-amber-500/20"><Clock size={12} /> Pendente</span>;
    }

    return <span className="bg-muted text-muted-foreground px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit border border-border">{status}</span>;
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <FileText className="text-primary" size={32} />
            Cobranças
          </h2>
          <p className="text-muted-foreground text-sm font-medium">Gestão inteligente de faturas e automação de mensagens.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          <button 
            onClick={handleAutoBilling}
            disabled={isAutoProcessing}
            className="group relative px-6 py-3 bg-card border border-border text-muted-foreground rounded-2xl flex items-center justify-center gap-3 hover:bg-muted hover:border-primary/50 transition-all duration-300 shadow-xl disabled:opacity-50 overflow-hidden"
          >
            <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
            {isAutoProcessing ? <Loader2 size={18} className="animate-spin text-primary" /> : <Clock size={18} className="text-primary group-hover:rotate-12 transition-transform" />}
            <span className="text-xs font-black uppercase tracking-widest">Processar Agora</span>
          </button>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="px-6 py-3 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center gap-3 hover:opacity-90 active:scale-[0.98] transition-all shadow-lg shadow-primary/25 font-black uppercase tracking-widest text-xs"
          >
            <Plus size={20} strokeWidth={3} />
            Nova Cobrança
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <div className="bg-card rounded-3xl sm:rounded-[2.5rem] border border-border shadow-2xl overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-border bg-muted/30 flex flex-col lg:flex-row lg:items-center gap-6">
            <div className="relative flex-1 min-w-[250px] group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
              <input 
                type="text" 
                placeholder="Pesquisar por cliente, descrição ou valor..." 
                className="w-full pl-12 pr-6 py-3.5 bg-background border border-border rounded-2xl text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-300"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-muted rounded-xl text-muted-foreground">
                  <Filter size={18} />
                </div>
                <select 
                  className="bg-background border border-border rounded-2xl text-sm text-foreground px-6 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none cursor-pointer min-w-[160px]"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos Status</option>
                  <option value="pending">Pendentes</option>
                  <option value="paid">Pagos</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em] border-b border-border bg-muted/50">
                  <th className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">Cliente / Descrição</th>
                  <th className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">Valor</th>
                  <th className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">Vencimento</th>
                  <th className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">Agendamento</th>
                  <th className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">Status</th>
                  <th className="px-4 sm:px-8 py-4 sm:py-6 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr><td colSpan={6} className="px-4 sm:px-8 py-20 text-center"><Loader2 className="animate-spin text-primary mx-auto mb-2" size={32} /><span className="text-muted-foreground font-bold uppercase tracking-widest text-xs">Sincronizando dados...</span></td></tr>
                ) : filteredInvoices.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 sm:px-8 py-20 text-center text-muted-foreground font-medium italic">Nenhuma cobrança encontrada no sistema.</td></tr>
                ) : (
                  <AnimatePresence mode="popLayout">
                    {filteredInvoices.map((inv, index) => (
                      <motion.tr 
                        key={inv.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ delay: index * 0.05 }}
                        className="hover:bg-muted/30 transition-all duration-300 group"
                      >
                        <td className="px-4 sm:px-8 py-4 sm:py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary font-black text-sm border border-primary/20 shrink-0">
                              {inv.customers.name.charAt(0)}
                            </div>
                            <div className="flex flex-col">
                              <span className="font-bold text-foreground group-hover:text-primary transition-colors line-clamp-1">{inv.customers.name}</span>
                              <span className="text-xs text-muted-foreground font-medium line-clamp-1">{inv.description}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">
                          <span className="font-black text-foreground tabular-nums">
                            {Number(inv.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </span>
                        </td>
                        <td className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">
                          <div className="flex items-center gap-2.5 text-sm text-muted-foreground font-medium">
                            <Calendar size={14} className="text-primary/50 shrink-0" />
                            {new Date(inv.due_date + 'T12:00:00Z').toLocaleDateString('pt-BR')}
                          </div>
                        </td>
                        <td className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2 text-[11px] font-black text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-lg w-fit tracking-wider">
                              <Clock size={12} strokeWidth={3} className="shrink-0" />
                              {inv.scheduled_time?.substring(0, 5) || '09:00'}
                            </div>
                            <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest">
                              {getTemplateTitle(inv.scheduled_template_key || 'before_due')}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 sm:px-8 py-4 sm:py-6 whitespace-nowrap">
                          {getStatusBadge(inv.status, inv.due_date)}
                        </td>
                        <td className="px-4 sm:px-8 py-4 sm:py-6 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-100 lg:opacity-40 lg:group-hover:opacity-100 transition-opacity duration-300">
                            {inv.status === 'pending' && (
                              <>
                                <button 
                                  onClick={() => {
                                    setEditingInvoice(inv);
                                    setNewInvoice({
                                      customer_id: inv.customer_id,
                                      description: inv.description,
                                      amount: inv.amount.toString(),
                                      due_date: inv.due_date,
                                      scheduled_time: inv.scheduled_time?.substring(0, 5) || '09:00',
                                      scheduled_template_key: inv.scheduled_template_key || 'before_due',
                                      reminders_enabled: inv.reminders_enabled || ['before_due', 'due_today', 'after_due']
                                    });
                                    setIsModalOpen(true);
                                  }}
                                  className="p-2.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-xl transition-all border border-transparent hover:border-primary/20"
                                  title="Editar"
                                >
                                  <Edit size={18} />
                                </button>
                                <button 
                                  onClick={() => {
                                    setSelectedInvoice(inv);
                                    setIsSendModalOpen(true);
                                  }}
                                  className="p-2.5 text-primary hover:bg-primary/10 rounded-xl transition-all border border-transparent hover:border-primary/20"
                                  title="Enviar Agora"
                                >
                                  <Send size={18} />
                                </button>
                                <button 
                                  onClick={() => {
                                    setSelectedInvoice(inv);
                                    setIsConfirmModalOpen(true);
                                  }}
                                  className="bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-xl hover:bg-emerald-500 hover:text-primary-foreground transition-all duration-300 whitespace-nowrap shrink-0"
                                >
                                  Confirmar
                                </button>
                              </>
                            )}
                            <button 
                              onClick={() => handleDeleteInvoice(inv.id)}
                              className="p-2.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-all border border-transparent hover:border-destructive/20"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Nova Cobrança */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-background/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-card rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border overflow-hidden"
            >
              <div className="p-8 border-b border-border bg-muted/30">
                <h3 className="text-2xl font-black tracking-tight">
                  {editingInvoice ? 'Editar Cobrança' : 'Nova Cobrança'}
                </h3>
                <p className="text-muted-foreground text-sm font-medium mt-1">
                  {editingInvoice ? 'Atualize os dados da fatura.' : 'Crie uma nova fatura para um cliente.'}
                </p>
              </div>
              <form onSubmit={handleSubmitInvoice} className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Cliente</label>
                  <select 
                    required
                    className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                    value={newInvoice.customer_id}
                    onChange={(e) => setNewInvoice({ ...newInvoice, customer_id: e.target.value })}
                  >
                    <option value="">Selecione um cliente</option>
                    {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Descrição</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    placeholder="Ex: Mensalidade Março"
                    value={newInvoice.description}
                    onChange={(e) => setNewInvoice({ ...newInvoice, description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Valor (R$)</label>
                    <input 
                      type="text" 
                      required
                      className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      placeholder="0,00"
                      value={newInvoice.amount}
                      onChange={(e) => setNewInvoice({ ...newInvoice, amount: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Vencimento</label>
                    <input 
                      type="date" 
                      required
                      className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      value={newInvoice.due_date}
                      onChange={(e) => setNewInvoice({ ...newInvoice, due_date: e.target.value })}
                    />
                  </div>
                </div>

                {hasScheduledSupport && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-muted/30 p-6 rounded-2xl border border-border">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Hora do Envio</label>
                      <input 
                        type="time" 
                        required
                        className="w-full px-4 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        value={newInvoice.scheduled_time}
                        onChange={(e) => setNewInvoice({ ...newInvoice, scheduled_time: e.target.value })}
                      />
                    </div>
                    {hasRemindersSupport ? (
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Lembretes Ativos</label>
                        <div className="bg-background border border-border rounded-xl p-2 max-h-[120px] overflow-y-auto space-y-1">
                          {availableTemplates.map(t => (
                            <label key={t.key} className="flex items-center gap-2 cursor-pointer hover:bg-muted p-1 rounded transition-all">
                              <input 
                                type="checkbox"
                                className="w-4 h-4 text-primary rounded border-border focus:ring-primary"
                                checked={newInvoice.reminders_enabled?.includes(t.key)}
                                onChange={(e) => {
                                  const enabled = newInvoice.reminders_enabled || [];
                                  if (e.target.checked) {
                                    setNewInvoice({ ...newInvoice, reminders_enabled: [...enabled, t.key] });
                                  } else {
                                    setNewInvoice({ ...newInvoice, reminders_enabled: enabled.filter(k => k !== t.key) });
                                  }
                                }}
                              />
                              <span className="text-[10px] font-bold text-muted-foreground truncate">{getTemplateTitle(t.key)}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Mensagem (Template)</label>
                        <select 
                          required
                          className="w-full px-4 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                          value={newInvoice.scheduled_template_key}
                          onChange={(e) => setNewInvoice({ ...newInvoice, scheduled_template_key: e.target.value })}
                        >
                          {availableTemplates.map(t => (
                            <option key={t.key} value={t.key}>
                              {getTemplateTitle(t.key)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setEditingInvoice(null);
                      setNewInvoice({ 
                        customer_id: '', 
                        description: '', 
                        amount: '', 
                        due_date: '',
                        scheduled_time: '09:00',
                        scheduled_template_key: 'before_due',
                        reminders_enabled: ['before_due', 'due_today', 'after_due']
                      });
                    }}
                    className="flex-1 px-6 py-3 bg-muted text-muted-foreground rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-muted/80 transition-all"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-3 bg-primary text-primary-foreground rounded-2xl text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-lg shadow-primary/20"
                  >
                    {editingInvoice ? 'Salvar' : 'Criar'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Popup Confirmação de Pagamento */}
      <AnimatePresence>
        {isConfirmModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                    <DollarSign size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">Confirmar Pagamento</h3>
                    <p className="text-slate-500 text-xs">Preencha os detalhes do recebimento.</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400 uppercase font-bold">Valor</p>
                  <p className="text-lg font-bold text-blue-600">
                    {Number(selectedInvoice?.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Forma de Pagamento</label>
                    <select 
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all font-medium"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as any)}
                    >
                      <option value="pix">PIX</option>
                      <option value="dinheiro">Dinheiro</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Data do Pagamento</label>
                    <input 
                      type="date"
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all font-medium"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                    />
                  </div>
                </div>

                {paymentMethod === 'dinheiro' ? (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Observações / Detalhes</label>
                    <textarea 
                      placeholder="Ex: Recebido em mãos, troco para R$ 50..."
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all min-h-[80px] resize-none"
                      value={paymentDetails}
                      onChange={(e) => setPaymentDetails(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Comprovante (Opcional)</label>
                    <div className="relative">
                      <input 
                        type="file"
                        accept="image/*"
                        className="hidden"
                        id="payment-proof"
                        onChange={(e) => setPaymentProof(e.target.files?.[0] || null)}
                      />
                      <label 
                        htmlFor="payment-proof"
                        className="flex items-center justify-center gap-2 w-full px-4 py-4 border-2 border-dashed border-slate-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition-all cursor-pointer group"
                      >
                        {paymentProof ? (
                          <div className="flex items-center gap-2 text-blue-600 font-medium">
                            <ImageIcon size={18} />
                            <span className="text-sm truncate max-w-[200px]">{paymentProof.name}</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-400 group-hover:text-blue-500">
                            <Upload size={24} />
                            <span className="text-xs font-bold uppercase">Upload do Comprovante</span>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>
                )}

                <div className="bg-amber-50 p-4 rounded-xl flex gap-3">
                  <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                  <p className="text-xs text-amber-700 leading-relaxed">
                    Ao confirmar, o status da fatura mudará para <strong>Pago</strong> e uma mensagem automática de confirmação será enviada para o cliente via WhatsApp.
                  </p>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center gap-3">
                <button 
                  disabled={isProcessing}
                  onClick={() => {
                    setIsConfirmModalOpen(false);
                    setPaymentProof(null);
                  }}
                  className="flex-1 px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-bold hover:bg-white transition-all disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button 
                  disabled={isProcessing}
                  onClick={handleConfirmPayment}
                  className="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-sm shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      {isUploading ? 'Enviando...' : 'Processando...'}
                    </>
                  ) : 'Confirmar Pagamento'}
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
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Send size={32} />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Enviar Cobrança Manual</h3>
                <div className="bg-slate-50 p-3 rounded-xl inline-block">
                  <p className="text-xs font-bold text-slate-500 uppercase">Cliente</p>
                  <p className="text-sm font-bold text-blue-600">{selectedInvoice?.customers?.name}</p>
                </div>
                <p className="text-slate-500 text-sm">
                  Escolha qual template de mensagem deseja enviar ou edite o texto antes de disparar.
                </p>
              </div>
              <div className="p-6 bg-slate-50 space-y-4 max-h-[500px] overflow-y-auto">
                {!selectedTemplate ? (
                  <div className="space-y-3">
                    {availableTemplates.map((item) => (
                      <button 
                        key={item.key}
                        disabled={isProcessing}
                        onClick={() => {
                          console.log(`[Manual Send UI] Template button clicked: ${item.key}`);
                          prepareManualSend(item.key);
                        }}
                        className="w-full px-4 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold hover:bg-blue-50 hover:border-blue-200 transition-all flex items-center justify-between group"
                      >
                        {getTemplateTitle(item.key)}
                        <Send size={16} className="text-slate-300 group-hover:text-blue-600" />
                      </button>
                    ))}
                    {availableTemplates.length === 0 && (
                      <p className="text-center text-slate-400 text-sm py-4">Nenhum template encontrado.</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <button 
                        onClick={() => {
                          setSelectedTemplate(null);
                          setEditingMessage('');
                        }}
                        className="flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600 transition-all"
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
                      className="w-full p-4 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    />
                    <button 
                      disabled={isProcessing}
                      onClick={handleManualSend}
                      className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-50"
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
