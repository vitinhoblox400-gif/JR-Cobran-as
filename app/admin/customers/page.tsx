'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { getAccount } from '@/lib/supabase/account';
import { 
  Users, 
  Plus, 
  Search, 
  MoreVertical, 
  Edit2, 
  Trash2, 
  Phone,
  User,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Modal } from '@/app/components/ui/Modal';

export default function CustomersPage() {
  const supabase = useMemo(() => createClient(), []);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '' });
  const [editingCustomer, setEditingCustomer] = useState<any | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);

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

  const fetchCustomers = React.useCallback(async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) {
      console.error('[Customers] Supabase URL is missing or placeholder');
      setLoading(false);
      return;
    }
    
    const { accountId: id, error: accError } = await getAccount(supabase);
    if (id) {
      setAccountId(id);
      
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('account_id', id)
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('[Customers] Fetch error:', error);
      } else {
        setCustomers(data || []);
      }
    } else {
      console.error('[Customers] Could not identify account:', accError);
      showAlert('Erro', 'Não foi possível identificar sua conta. Tente recarregar a página.', 'error');
    }
    
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await fetchCustomers();
    };
    init();
  }, [fetchCustomers]);

  async function handleSubmitCustomer(e: React.FormEvent) {
    e.preventDefault();
    
    if (!accountId) {
      showAlert('Erro', 'Não foi possível identificar sua conta. Tente recarregar a página.', 'error');
      return;
    }

    try {
      if (editingCustomer) {
        const { error } = await supabase
          .from('customers')
          .update({
            name: newCustomer.name,
            phone: newCustomer.phone
          })
          .eq('id', editingCustomer.id);

        if (error) {
          showAlert('Erro', `Erro ao atualizar cliente: ${error.message}`, 'error');
          return;
        }

        showAlert('Sucesso', 'Cliente atualizado com sucesso!', 'success');
      } else {
        const { error } = await supabase.from('customers').insert([{
          ...newCustomer,
          account_id: accountId
        }]).select();
        
        if (error) {
          showAlert('Erro', `Erro ao salvar cliente: ${error.message}`, 'error');
          return;
        }

        showAlert('Sucesso', 'Cliente cadastrado com sucesso!', 'success');
      }

      setNewCustomer({ name: '', phone: '' });
      setEditingCustomer(null);
      setIsModalOpen(false);
      fetchCustomers();
    } catch (err) {
      showAlert('Erro', 'Erro inesperado ao salvar cliente.', 'error');
    }
  }

  function openEditModal(customer: any) {
    setEditingCustomer(customer);
    setNewCustomer({ name: customer.name, phone: customer.phone });
    setIsModalOpen(true);
  }

  function openAddModal() {
    setEditingCustomer(null);
    setNewCustomer({ name: '', phone: '' });
    setIsModalOpen(true);
  }

  async function handleDeleteCustomer(id: string) {
    showAlert(
      'Excluir Cliente',
      'Tem certeza que deseja excluir este cliente? Esta ação não pode ser desfeita.',
      'warning',
      async () => {
        const { error } = await supabase.from('customers').delete().eq('id', id);
        if (!error) fetchCustomers();
      },
      'Excluir',
      'Cancelar'
    );
  }

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.phone.includes(searchTerm)
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <Users className="text-primary" size={32} />
            Clientes
          </h2>
          <p className="text-muted-foreground text-sm font-medium mt-1">Gerencie sua base de clientes.</p>
          {(!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) && (
            <div className="mt-2 p-2 bg-destructive/10 text-destructive text-xs rounded-lg border border-destructive/20 flex items-center gap-2">
              <AlertCircle size={14} />
              Configuração do Supabase ausente.
            </div>
          )}
        </div>
        <button 
          onClick={openAddModal}
          className="bg-primary text-primary-foreground px-6 py-3 rounded-2xl flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-primary/20 font-bold uppercase tracking-widest text-xs"
        >
          <Plus size={20} strokeWidth={3} />
          Novo Cliente
        </button>
      </div>

      <div className="bg-card rounded-3xl sm:rounded-[2.5rem] border border-border shadow-2xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-border bg-muted/30 flex flex-col md:flex-row md:items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
            <input 
              type="text" 
              placeholder="Buscar por nome ou telefone..." 
              className="w-full pl-12 pr-4 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-muted/50 text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em]">
                <th className="px-4 sm:px-8 py-4 sm:py-5">Cliente</th>
                <th className="px-4 sm:px-8 py-4 sm:py-5">Telefone</th>
                <th className="px-4 sm:px-8 py-4 sm:py-5">Data de Cadastro</th>
                <th className="px-4 sm:px-8 py-4 sm:py-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={4} className="px-4 sm:px-8 py-12 text-center text-muted-foreground animate-pulse font-bold uppercase tracking-widest text-xs">Carregando Clientes...</td></tr>
              ) : filteredCustomers.length === 0 ? (
                <tr><td colSpan={4} className="px-4 sm:px-8 py-12 text-center text-muted-foreground italic">Nenhum cliente encontrado.</td></tr>
              ) : filteredCustomers.map((customer) => (
                <tr key={customer.id} className="hover:bg-muted/30 transition-all group">
                  <td className="px-4 sm:px-8 py-4 sm:py-5">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-black text-base sm:text-lg border border-primary/20 shrink-0">
                        {customer.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-bold text-foreground line-clamp-1">{customer.name}</span>
                    </div>
                  </td>
                  <td className="px-4 sm:px-8 py-4 sm:py-5 text-muted-foreground text-sm font-medium whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Phone size={14} className="text-primary shrink-0" />
                      {customer.phone}
                    </div>
                  </td>
                  <td className="px-4 sm:px-8 py-4 sm:py-5 text-muted-foreground text-sm font-medium whitespace-nowrap">
                    {new Date(customer.created_at).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-4 sm:px-8 py-4 sm:py-5 text-right">
                    <div className="flex items-center justify-end gap-1.5 sm:gap-3 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-all">
                      <button 
                        onClick={() => openEditModal(customer)}
                        className="p-2 sm:p-3 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-xl transition-all border border-transparent hover:border-primary/20"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button 
                        onClick={() => handleDeleteCustomer(customer.id)}
                        className="p-2 sm:p-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-all border border-transparent hover:border-destructive/20"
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

      {/* Modal Cliente */}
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
                  {editingCustomer ? 'Editar Cliente' : 'Novo Cliente'}
                </h3>
                <p className="text-muted-foreground text-sm font-medium mt-1">
                  {editingCustomer ? 'Atualize os dados do cliente abaixo.' : 'Preencha os dados do cliente abaixo.'}
                </p>
              </div>
              <form onSubmit={handleSubmitCustomer} className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Nome Completo</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    placeholder="Ex: João Silva"
                    value={newCustomer.name}
                    onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">WhatsApp (com DDD)</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-5 py-3 bg-background border border-border rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    placeholder="Ex: 11999999999"
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 px-6 py-3 bg-muted text-muted-foreground rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-muted/80 transition-all"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-3 bg-primary text-primary-foreground rounded-2xl text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-lg shadow-primary/20"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
