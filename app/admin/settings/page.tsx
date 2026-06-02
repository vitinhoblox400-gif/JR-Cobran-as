'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Settings, 
  Database, 
  Shield, 
  AlertCircle, 
  CheckCircle2, 
  ExternalLink, 
  Clock, 
  Zap, 
  Palette, 
  Moon, 
  Sun, 
  Loader2, 
  CheckCircle,
  Lock,
  UserCheck,
  UserPlus,
  Trash2,
  LockKeyhole
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from 'next-themes';
import { createClient } from '@/lib/supabase/client';

function SettingsContent() {
  const { theme, setTheme } = useTheme();
  const searchParams = useSearchParams();
  const router = useRouter();
  const currentTab = searchParams.get('tab') || 'general';

  const [runningCron, setRunningCron] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  // Alterar Senha State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadingPassword, setLoadingPassword] = useState(false);

  // Representantes State
  const [reps, setReps] = useState<any[]>([]);
  const [newRepName, setNewRepName] = useState('');
  const [newRepEmail, setNewRepEmail] = useState('');
  const [newRepPassword, setNewRepPassword] = useState('');
  const [isRepUser, setIsRepUser] = useState(false);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const isConfigured = (val: string | undefined) => val && !val.includes('placeholder');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    // Load representantes list
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('jr_representatives');
      if (stored) {
        try {
          setReps(JSON.parse(stored));
        } catch (e) {
          console.error('Error loading representatives:', e);
        }
      }

      // Check if current user is a representative
      const repSession = localStorage.getItem('rep_session');
      if (repSession) {
        setIsRepUser(true);
      } else {
        setIsRepUser(false);
      }
    }
  }, [currentTab]);

  const handleRunCron = async () => {
    setRunningCron(true);
    try {
      const res = await fetch('/cron-run?manual=true');
      const data = await res.json();
      if (res.ok) {
        let msg = `Cron executado!\nAnalisados: ${data.analyzed}\nEnviados: ${data.sent}\nIgnorados: ${data.ignored}`;
        if (data.sent === 0 && data.ignored > 0) {
           msg += `\nNenhuma fatura precisou de envio de mensagem hoje. Abra o console (F12) para os motivos exatos.`;
        }
        if (data.details && Array.isArray(data.details)) {
           data.details.forEach((line: string) => console.log(line));
        }
        showToast(msg);
      } else {
        showToast(data.error || 'Erro ao executar cron', 'error');
      }
    } catch (e) {
      showToast('Erro de conexão ao executar cron', 'error');
    } finally {
      setRunningCron(false);
    }
  };

  // Change password handling
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) {
      showToast('Por favor, preencha todos os campos de nova senha.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('As senhas novas não coincidem!', 'error');
      return;
    }
    
    setLoadingPassword(true);
    try {
      const repSessionStr = typeof window !== 'undefined' ? localStorage.getItem('rep_session') : null;
      if (repSessionStr) {
        // Logged-in user is a Representative, change their password in representatives array
        const currentRepObj = JSON.parse(repSessionStr);
        const storedRepsStr = localStorage.getItem('jr_representatives') || '[]';
        const representativesList = JSON.parse(storedRepsStr);
        
        const updatedList = representativesList.map((r: any) => {
          if (r.email.toLowerCase() === currentRepObj.email.toLowerCase()) {
            return { ...r, password: newPassword };
          }
          return r;
        });

        localStorage.setItem('jr_representatives', JSON.stringify(updatedList));
        localStorage.setItem('rep_session', JSON.stringify({ ...currentRepObj, password: newPassword }));
        
        showToast('Sua senha de Representante foi alterada com sucesso!', 'success');
      } else {
        // Logged-in user is main Admin, change inside Supabase auth
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        showToast('Senha de Administrador alterada com sucesso!', 'success');
      }
      
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      showToast(err.message || 'Falha ao alterar senha.', 'error');
    } finally {
      setLoadingPassword(false);
    }
  };

  // Save representative handling
  const handleAddRepresentative = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepName || !newRepEmail || !newRepPassword) {
      showToast('Por favor, preencha todos os campos do cadastro!', 'error');
      return;
    }
    const emailLower = newRepEmail.toLowerCase().trim();
    if (reps.some((r) => r.email.toLowerCase() === emailLower)) {
      showToast('Este e-mail já está cadastrado como representante.', 'error');
      return;
    }

    const newRep = {
      id: Date.now().toString(),
      name: newRepName.trim(),
      email: emailLower,
      password: newRepPassword,
      createdAt: new Date().toISOString()
    };

    const updatedReps = [...reps, newRep];
    setReps(updatedReps);
    localStorage.setItem('jr_representatives', JSON.stringify(updatedReps));
    
    showToast(`Representante ${newRep.name} cadastrado com sucesso!`, 'success');
    setNewRepName('');
    setNewRepEmail('');
    setNewRepPassword('');
  };

  // Delete representative handling
  const handleDeleteRep = (id: string) => {
    const updated = reps.filter((r) => r.id !== id);
    setReps(updated);
    localStorage.setItem('jr_representatives', JSON.stringify(updated));
    showToast('Representante removido com sucesso!', 'success');
  };

  const setTab = (tabName: string) => {
    router.push(`/admin/settings?tab=${tabName}`);
  };

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Page Title */}
      <div className="relative">
        <div className="absolute -left-10 -top-10 w-40 h-40 bg-blue-500/15 blur-[100px] rounded-full"></div>
        <h2 className="text-3xl font-black tracking-tight flex items-center gap-3 text-slate-800 dark:text-white">
          <Settings className="text-blue-500" size={32} />
          Configurações
        </h2>
        <p className="text-slate-400 text-sm font-medium mt-1">Infraestrutura, credenciais de acesso e gerenciamento de representantes.</p>
      </div>

      {/* Tabs Switcher Grid Buttons */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-white/5 pb-4">
        <button
          onClick={() => setTab('general')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 border cursor-pointer ${
            currentTab === 'general'
              ? 'bg-blue-600/10 border-blue-500/30 text-blue-500 dark:text-blue-400 shadow-md shadow-blue-500/5'
              : 'bg-white dark:bg-[#080d1a] border-slate-200 dark:border-white/5 text-slate-450 hover:text-slate-700 dark:hover:text-white'
          }`}
        >
          <Palette size={14} />
          <span>Geral e Layout</span>
        </button>

        <button
          onClick={() => setTab('password')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 border cursor-pointer ${
            currentTab === 'password'
              ? 'bg-blue-600/10 border-blue-500/30 text-blue-500 dark:text-blue-400 shadow-md shadow-blue-500/5'
              : 'bg-white dark:bg-[#080d1a] border-slate-200 dark:border-white/5 text-slate-450 hover:text-slate-700 dark:hover:text-white'
          }`}
        >
          <LockKeyhole size={14} />
          <span>Alterar Senha</span>
        </button>

        <button
          onClick={() => setTab('representatives')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 border cursor-pointer ${
            currentTab === 'representatives'
              ? 'bg-blue-600/10 border-blue-500/30 text-blue-500 dark:text-blue-400 shadow-md shadow-blue-500/5'
              : 'bg-white dark:bg-[#080d1a] border-slate-200 dark:border-white/5 text-slate-450 hover:text-slate-700 dark:hover:text-white'
          }`}
        >
          <UserCheck size={14} />
          <span>Representante</span>
        </button>
      </div>

      {/* Conditionally Render Tabs */}
      <div className="grid gap-8">
        
        {/* TAB 1: GENERAL SETTINGS */}
        {currentTab === 'general' && (
          <>
            {/* Interface Preferences */}
            <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden group">
              <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-[#0c1224] flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center border border-blue-500/20 group-hover:scale-110 transition-transform duration-500">
                    <Palette size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-slate-800 dark:text-white">Preferências de Interface</h3>
                    <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Personalização Visual</p>
                  </div>
                </div>
              </div>

              <div className="p-8 space-y-6">
                <div className="grid sm:grid-cols-2 gap-4">
                  <button
                    onClick={() => setTheme('light')}
                    className={`flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 group/item cursor-pointer ${
                      theme === 'light' 
                        ? 'bg-blue-600/10 border-blue-500/30 shadow-lg shadow-blue-500/5 text-blue-500' 
                        : 'bg-[#f8fafc] dark:bg-[#091124]/30 border-slate-200 dark:border-white/5 hover:border-blue-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${theme === 'light' ? 'bg-blue-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                        <Sun size={20} />
                      </div>
                      <div className="text-left text-slate-800 dark:text-slate-200">
                        <p className="font-bold text-sm">Tema Claro</p>
                        <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Light Mode</p>
                      </div>
                    </div>
                    {theme === 'light' && <CheckCircle2 size={20} className="text-blue-500" />}
                  </button>

                  <button
                    onClick={() => setTheme('dark')}
                    className={`flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 group/item cursor-pointer ${
                      theme === 'dark' 
                        ? 'bg-blue-600/10 border-blue-500/30 shadow-lg shadow-blue-500/5 text-blue-400' 
                        : 'bg-[#f8fafc] dark:bg-[#091124]/30 border-slate-200 dark:border-white/5 hover:border-blue-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${theme === 'dark' ? 'bg-blue-500 text-white' : 'bg-slate-250 dark:bg-slate-800 text-slate-500'}`}>
                        <Moon size={20} />
                      </div>
                      <div className="text-left text-slate-800 dark:text-slate-200">
                        <p className="font-bold text-sm">Tema Escuro</p>
                        <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Dark Mode</p>
                      </div>
                    </div>
                    {theme === 'dark' && <CheckCircle2 size={20} className="text-blue-400" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Supabase Status */}
            <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden group">
              <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-[#0c1224] flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center border border-blue-500/20 group-hover:scale-110 transition-transform duration-500">
                    <Database size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-slate-800 dark:text-white">Integração Supabase</h3>
                    <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Database Engine</p>
                  </div>
                </div>
                {isConfigured(supabaseUrl) && isConfigured(supabaseAnonKey) ? (
                  <span className="bg-emerald-500/10 text-emerald-500 dark:text-emerald-450 border border-emerald-500/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                    Conectado
                  </span>
                ) : (
                  <span className="bg-red-500/10 text-red-500 dark:text-red-450 border border-red-500/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
                    Pendente
                  </span>
                )}
              </div>

              <div className="p-8 space-y-6">
                <div className="grid gap-4">
                  {[
                    { label: 'NEXT_PUBLIC_SUPABASE_URL', value: supabaseUrl, secret: false },
                    { label: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', value: supabaseAnonKey, secret: true },
                    { label: 'SUPABASE_SERVICE_ROLE_KEY', value: supabaseServiceKey, secret: true, icon: Shield }
                  ].map((item, idx) => (
                    <div key={item.label} className="flex items-center justify-between p-5 bg-[#f8fafc] dark:bg-[#091124]/25 rounded-2xl border border-slate-200 dark:border-white/5 group/item hover:border-blue-500/30 transition-all duration-300">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[9px] font-black text-slate-400 dark:text-slate-550 uppercase tracking-widest">{item.label}</p>
                          {item.icon && <item.icon size={10} className="text-amber-500" />}
                        </div>
                        <p className="text-sm font-mono text-slate-600 dark:text-slate-400 truncate max-w-[280px] sm:max-w-[450px] md:max-w-[600px]">
                          {item.value ? (item.secret ? '••••••••••••••••••••••••••••••••' : item.value) : 'Não configurado'}
                        </p>
                      </div>
                      {isConfigured(item.value) ? <CheckCircle2 size={20} className="text-emerald-500 shrink-0" /> : <AlertCircle size={20} className="text-red-400 shrink-0" />}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Cron Setup Section */}
            <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden group">
              <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-[#0c1224] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center border border-amber-500/20 group-hover:scale-110 transition-transform duration-500">
                    <Clock size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-slate-800 dark:text-white">Agendamento de Precisão</h3>
                    <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Automação de Mensagens</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button 
                    onClick={handleRunCron}
                    disabled={runningCron}
                    className="bg-blue-600 hover:opacity-90 disabled:opacity-50 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-blue-500/25 active:scale-95 flex items-center justify-center gap-2"
                  >
                    {runningCron ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                    {runningCron ? 'Processando...' : 'Executar Agora'}
                  </button>
                  <span className="bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-center">
                    Vercel Hobby Limit
                  </span>
                </div>
              </div>

              <div className="p-8 space-y-6">
                <div className="bg-amber-500/5 border border-amber-550/20 dark:border-amber-500/10 p-6 rounded-2xl space-y-4">
                  <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400 font-black text-sm uppercase tracking-widest">
                    <AlertCircle size={20} />
                    Por que as mensagens não saem no horário exato?
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    No plano gratuito da Vercel, o sistema só pode &quot;acordar&quot; sozinho <strong>uma vez por dia</strong>. Para que as mensagens saiam no minuto exato que você configurou (ex: 12:46), você precisa de um gatilho externo.
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                    <div className="p-5 bg-white dark:bg-[#0c1224] rounded-2xl border border-slate-200 dark:border-white/5 space-y-3 shadow-sm">
                      <h4 className="font-bold text-sm flex items-center gap-2 text-slate-800 dark:text-white">
                        <ExternalLink size={16} className="text-blue-500" />
                        Opção 1: Cron-job.org (Grátis)
                      </h4>
                      <ul className="text-xs text-slate-500 space-y-2 list-disc list-inside">
                        <li>Crie conta no <a href="https://cron-job.org" target="_blank" className="text-blue-500 underline">cron-job.org</a></li>
                        <li>URL: <code className="text-blue-500 dark:text-blue-400 font-mono">/cron-run?manual=true</code></li>
                        <li>Frequência: <code className="text-blue-500 dark:text-blue-400 font-mono">* * * * *</code> (A cada 1 minuto) para precisão máxima</li>
                      </ul>
                    </div>
                    <div className="p-4 sm:p-5 bg-white dark:bg-[#0c1224] rounded-2xl border border-slate-200 dark:border-white/5 space-y-3 shadow-sm">
                      <h4 className="font-bold text-sm flex items-center gap-2 text-slate-800 dark:text-white">
                        <Zap size={16} className="text-blue-500" />
                        Opção 2: Upstash QStash
                      </h4>
                      <ul className="text-xs text-slate-500 space-y-2 list-disc list-inside">
                        <li>Ideal para desenvolvedores</li>
                        <li>Altíssima precisão</li>
                        <li>Fácil integração com Vercel</li>
                        <li>Plano gratuito generoso</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Database Tables Setup */}
            <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl p-8 space-y-6 group">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-2xl flex items-center justify-center border border-slate-200 dark:border-white/5 group-hover:scale-110 transition-transform duration-500">
                  <Shield size={24} strokeWidth={2.5} />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-800 dark:text-white">Estrutura de Dados</h3>
                  <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Tabelas do Sistema</p>
                </div>
              </div>
              <p className="text-sm text-slate-505 dark:text-slate-400 leading-relaxed">
                Certifique-se de que todas as tabelas abaixo foram criadas no seu SQL Editor do Supabase para evitar falhas de gravação.
              </p>
              <div className="flex flex-wrap gap-2.5">
                {['customers', 'invoices', 'message_templates', 'message_logs', 'whatsapp_instances'].map(table => (
                  <span key={table} className="px-4 py-2 bg-slate-50 dark:bg-[#091124]/40 text-blue-500 dark:text-blue-400 border border-blue-500/10 rounded-xl text-[10px] font-black uppercase tracking-widest">
                    {table}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: ALTERAR SENHA */}
        {currentTab === 'password' && (
          <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-[#0c1224] flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center border border-blue-500/20">
                  <Lock size={24} strokeWidth={2.5} />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-800 dark:text-white">Alteração de Senha</h3>
                  <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Segurança da Conta</p>
                </div>
              </div>
            </div>

            <div className="p-8">
              <form onSubmit={handleUpdatePassword} className="space-y-6 max-w-md">
                <div className="space-y-3.5">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Nova Senha
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Digite sua nova senha"
                    className="w-full bg-[#f8fafc] dark:bg-[#0c1224] text-sm font-semibold rounded-xl px-5 py-3.5 border border-slate-200 dark:border-white/5 focus:border-blue-500 outline-none focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-400"
                    required
                  />
                </div>

                <div className="space-y-3.5">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Confirmar Nova Senha
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirme sua nova senha"
                    className="w-full bg-[#f8fafc] dark:bg-[#0c1224] text-sm font-semibold rounded-xl px-5 py-3.5 border border-slate-200 dark:border-white/5 focus:border-blue-500 outline-none focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-400"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loadingPassword}
                  className="bg-blue-600 hover:opacity-95 text-white active:scale-98 font-bold text-xs uppercase tracking-widest py-4 px-8 rounded-xl shadow-lg shadow-blue-500/25 transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  {loadingPassword ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <span>Confirmar Alteração</span>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 3: REPRESENTANTES */}
        {currentTab === 'representatives' && (
          <div className="space-y-8">
            {/* Registered Representatives List */}
            <div className="bg-white dark:bg-[#080d1a] rounded-[2rem] border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden">
              <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-[#0c1224] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center border border-blue-500/20">
                    <UserCheck size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-slate-800 dark:text-white">Gerenciamento de Representantes</h3>
                    <p className="text-[10px] text-slate-450 uppercase font-black tracking-widest">Acesso de parceiros ao sistema</p>
                  </div>
                </div>
              </div>

              <div className="p-8">
                {isRepUser ? (
                  /* Block view for representative users from creating reps */
                  <div className="p-6 bg-red-500/5 border border-red-500/20 rounded-2xl text-red-500 flex items-center gap-4 text-sm font-bold">
                    <AlertCircle size={24} />
                    <p>Somente o Administrador master tem privilégios para cadastrar e gerenciar representantes.</p>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {/* Add Representative Form */}
                    <div className="bg-slate-50/50 dark:bg-[#091124]/20 p-6 rounded-2xl border border-slate-250 dark:border-white/5">
                      <h4 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-350 flex items-center gap-2 mb-6">
                        <UserPlus size={16} className="text-blue-500" />
                        Cadastrar Novo Representante
                      </h4>

                      <form onSubmit={handleAddRepresentative} className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Nome Completo</label>
                          <input
                            type="text"
                            value={newRepName}
                            onChange={(e) => setNewRepName(e.target.value)}
                            placeholder="e.g. Victor Representações"
                            className="w-full bg-white dark:bg-[#0c1224] text-xs font-semibold rounded-xl px-4 py-3.5 border border-slate-200 dark:border-white/5 outline-none focus:border-blue-500 transition-all"
                            required
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">E-mail de Login</label>
                          <input
                            type="email"
                            value={newRepEmail}
                            onChange={(e) => setNewRepEmail(e.target.value)}
                            placeholder="representante@email.com"
                            className="w-full bg-white dark:bg-[#0c1224] text-xs font-semibold rounded-xl px-4 py-3.5 border border-slate-200 dark:border-white/5 outline-none focus:border-blue-500 transition-all"
                            required
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Senha de Acesso</label>
                          <input
                            type="password"
                            value={newRepPassword}
                            onChange={(e) => setNewRepPassword(e.target.value)}
                            placeholder="********"
                            className="w-full bg-white dark:bg-[#0c1224] text-xs font-semibold rounded-xl px-4 py-3.5 border border-slate-200 dark:border-white/5 outline-none focus:border-blue-500 transition-all"
                            required
                          />
                        </div>

                        <div className="md:col-span-3 flex justify-end">
                          <button
                            type="submit"
                            className="bg-blue-600 hover:opacity-90 active:scale-95 text-white text-xs font-black uppercase tracking-widest px-8 py-3.5 rounded-xl shadow-lg shadow-blue-500/20 cursor-pointer"
                          >
                            Salvar Representante
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Table List of Representatives */}
                    <div className="space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-450">Representantes Ativos ({reps.length})</h4>
                      
                      {reps.length === 0 ? (
                        <div className="p-8 border border-dashed border-slate-250 dark:border-white/5 rounded-2xl flex flex-col items-center justify-center text-center">
                          <UserCheck size={28} className="text-slate-400 mb-2" />
                          <p className="text-xs text-slate-500 font-bold">Nenhum de representante cadastrado no momento.</p>
                          <p className="text-[10px] text-slate-450 mt-1">Utilize o formulário acima para registrar um parceiro.</p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/5">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-[#0c1224] border-b border-slate-200 dark:border-white/5 text-slate-450 font-black uppercase text-[9px] tracking-widest">
                                <th className="px-6 py-4">Nome</th>
                                <th className="px-6 py-4">E-mail</th>
                                <th className="px-6 py-4">Senha Cadastrada</th>
                                <th className="px-6 py-4">Ação</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                              {reps.map((r) => (
                                <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-all text-slate-700 dark:text-slate-300">
                                  <td className="px-6 py-4.5 font-bold">{r.name}</td>
                                  <td className="px-6 py-4.5 font-semibold font-mono text-blue-500 dark:text-blue-400">{r.email}</td>
                                  <td className="px-6 py-4.5 font-normal tracking-widest text-[#94a3b8] dark:text-[#475569]">•••••••• (exibida: {r.password})</td>
                                  <td className="px-6 py-4.5">
                                    <button
                                      onClick={() => handleDeleteRep(r.id)}
                                      className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-650 dark:text-red-400 rounded-lg cursor-pointer transition-all"
                                      title="Remover Representante"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Toast Alert Component */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: 20 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: 20, x: 20 }}
            className={`fixed bottom-8 right-8 px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-4 font-black uppercase tracking-widest text-xs z-50 border whitespace-pre-line ${
              toast.type === 'success' 
                ? 'bg-white dark:bg-[#080d1a] text-slate-800 dark:text-white border-emerald-500/20' 
                : 'bg-red-550 text-white border-red-500/20'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle size={20} className="text-emerald-500" /> : <AlertCircle size={20} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin text-blue-500" size={32} />
      </div>
    }>
      <SettingsContent />
    </Suspense>
  );
}
