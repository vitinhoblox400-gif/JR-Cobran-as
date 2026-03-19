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
    
    // Get current user's account using the robust helper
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
        console.log('[Customers] Fetched customers:', data?.length || 0);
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

    console.log('[Customers] Attempting to save customer:', newCustomer);
    
    try {
      if (editingCustomer) {
        // Update existing customer
        const { error } = await supabase
          .from('customers')
          .update({
            name: newCustomer.name,
            phone: newCustomer.phone
          })
          .eq('id', editingCustomer.id);

        if (error) {
          console.error('[Customers] Update error:', error);
          showAlert('Erro', `Erro ao atualizar cliente: ${error.message}`, 'error');
          return;
        }

        showAlert('Sucesso', 'Cliente atualizado com sucesso!', 'success');
      } else {
        // Insert new customer
        const { data, error } = await supabase.from('customers').insert([{
          ...newCustomer,
          account_id: accountId
        }]).select();
        
        if (error) {
          console.error('[Customers] Insert error:', error);
          showAlert('Erro', `Erro ao salvar cliente: ${error.message}`, 'error');
          return;
        }

        console.log('[Customers] Successfully saved:', data);
        showAlert('Sucesso', 'Cliente cadastrado com sucesso!', 'success');
      }

      setNewCustomer({ name: '', phone: '' });
      setEditingCustomer(null);
      setIsModalOpen(false);
      fetchCustomers();
    } catch (err) {
      console.error('[Customers] Unexpected error:', err);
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Clientes</h2>
          <p className="text-slate-500 text-sm">Gerencie sua base de clientes.</p>
          {(!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) && (
            <div className="mt-2 p-2 bg-rose-50 text-rose-600 text-xs rounded-lg border border-rose-100 flex items-center gap-2">
              <AlertCircle size={14} />
              Configuração do Supabase ausente. Verifique as variáveis de ambiente.
            </div>
          )}
        </div>
        <button 
          onClick={openAddModal}
          className="bg-indigo-600 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-sm shadow-indigo-200"
        >
          <Plus size={20} />
          Novo Cliente
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Buscar por nome ou telefone..." 
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Cliente</th>
                <th className="px-6 py-4">Telefone</th>
                <th className="px-6 py-4">Data de Cadastro</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-400">Carregando...</td></tr>
              ) : filteredCustomers.length === 0 ? (
                <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-400">Nenhum cliente encontrado.</td></tr>
              ) : filteredCustomers.map((customer) => (
                <tr key={customer.id} className="hover:bg-slate-50/50 transition-all group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm">
                        {customer.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-medium text-slate-800">{customer.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600 text-sm">
                    <div className="flex items-center gap-2">
                      <Phone size={14} className="text-slate-400" />
                      {customer.phone}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-500 text-sm">
                    {new Date(customer.created_at).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                      <button 
                        onClick={() => openEditModal(customer)}
                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button 
                        onClick={() => handleDeleteCustomer(customer.id)}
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

      {/* Modal Cliente */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-xl font-bold text-slate-800">
                {editingCustomer ? 'Editar Cliente' : 'Novo Cliente'}
              </h3>
              <p className="text-slate-500 text-sm">
                {editingCustomer ? 'Atualize os dados do cliente abaixo.' : 'Preencha os dados do cliente abaixo.'}
              </p>
            </div>
            <form onSubmit={handleSubmitCustomer} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-700">Nome Completo</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  placeholder="Ex: João Silva"
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-700">WhatsApp (com DDD)</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  placeholder="Ex: 11999999999"
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                />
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
                  Salvar Cliente
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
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
