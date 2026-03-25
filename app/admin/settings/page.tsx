'use client';

import React, { useState } from 'react';
import { Settings, Database, Shield, AlertCircle, CheckCircle2, ExternalLink, Clock, Zap, Palette, Moon, Sun, Loader2, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from 'next-themes';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [runningCron, setRunningCron] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const isConfigured = (val: string | undefined) => val && !val.includes('placeholder');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleRunCron = async () => {
    setRunningCron(true);
    try {
      const res = await fetch('/api/cron/run-messages?manual=true');
      const data = await res.json();
      if (res.ok) {
        showToast(`Cron executado!\nAnalisados: ${data.analyzed}\nEnviadas: ${data.sent}`);
      } else {
        showToast(data.error || 'Erro ao executar cron', 'error');
      }
    } catch (e) {
      showToast('Erro de conexão ao executar cron', 'error');
    } finally {
      setRunningCron(false);
    }
  };

  return (
    <div className="space-y-10 max-w-5xl">
      <div className="relative">
        <div className="absolute -left-10 -top-10 w-40 h-40 bg-primary/10 blur-[100px] rounded-full"></div>
        <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
          <Settings className="text-primary" size={32} />
          Configurações
        </h2>
        <p className="text-muted-foreground text-sm font-medium mt-1">Infraestrutura e automação do sistema.</p>
      </div>

      <div className="grid gap-8">
        {/* Interface Preferences */}
        <div className="bg-card backdrop-blur-xl rounded-[2.5rem] border border-border shadow-2xl overflow-hidden group">
          <div className="p-8 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center border border-primary/20 group-hover:scale-110 transition-transform duration-500">
                <Palette size={24} strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-bold text-lg">Preferências de Interface</h3>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Personalização Visual</p>
              </div>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <button
                onClick={() => setTheme('light')}
                className={`flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 group/item ${
                  theme === 'light' 
                    ? 'bg-primary/10 border-primary shadow-lg shadow-primary/10' 
                    : 'bg-muted/50 border-border hover:border-primary/30'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${theme === 'light' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'}`}>
                    <Sun size={20} />
                  </div>
                  <div className="text-left">
                    <p className="font-bold text-sm">Tema Claro</p>
                    <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Light Mode</p>
                  </div>
                </div>
                {theme === 'light' && <CheckCircle2 size={20} className="text-primary" />}
              </button>

              <button
                onClick={() => setTheme('dark')}
                className={`flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 group/item ${
                  theme === 'dark' 
                    ? 'bg-primary/10 border-primary shadow-lg shadow-primary/10' 
                    : 'bg-muted/50 border-border hover:border-primary/30'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${theme === 'dark' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'}`}>
                    <Moon size={20} />
                  </div>
                  <div className="text-left">
                    <p className="font-bold text-sm">Tema Escuro</p>
                    <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Dark Mode</p>
                  </div>
                </div>
                {theme === 'dark' && <CheckCircle2 size={20} className="text-primary" />}
              </button>
            </div>
          </div>
        </div>

        {/* Supabase Status */}
        <div className="bg-card backdrop-blur-xl rounded-[2.5rem] border border-border shadow-2xl overflow-hidden group">
          <div className="p-8 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center border border-primary/20 group-hover:scale-110 transition-transform duration-500">
                <Database size={24} strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-bold text-lg">Integração Supabase</h3>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Database Engine</p>
              </div>
            </div>
            {isConfigured(supabaseUrl) && isConfigured(supabaseAnonKey) ? (
              <span className="bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                Conectado
              </span>
            ) : (
              <span className="bg-destructive/10 text-destructive border border-destructive/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-destructive rounded-full animate-pulse"></div>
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
                <div key={item.label} className="flex items-center justify-between p-5 bg-muted/50 rounded-2xl border border-border group/item hover:border-primary/30 transition-all duration-300">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">{item.label}</p>
                      {item.icon && <item.icon size={10} className="text-amber-500" />}
                    </div>
                    <p className="text-sm font-mono text-muted-foreground truncate max-w-[500px]">
                      {item.value ? (item.secret ? '••••••••••••••••••••••••••••••••' : item.value) : 'Não configurado'}
                    </p>
                  </div>
                  {isConfigured(item.value) ? <CheckCircle2 size={20} className="text-emerald-500" /> : <AlertCircle size={20} className="text-destructive" />}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Cron Setup Section */}
        <div className="bg-card backdrop-blur-xl rounded-[2.5rem] border border-border shadow-2xl overflow-hidden group">
          <div className="p-8 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-amber-500/10 text-amber-400 rounded-2xl flex items-center justify-center border border-amber-500/20 group-hover:scale-110 transition-transform duration-500">
                <Clock size={24} strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-bold text-lg">Agendamento de Precisão</h3>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Automação de Mensagens</p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button 
                onClick={handleRunCron}
                disabled={runningCron}
                className="bg-primary hover:opacity-90 text-primary-foreground px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-primary/20 active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {runningCron ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                {runningCron ? 'Processando...' : 'Executar Agora'}
              </button>
              <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-center">
                Vercel Hobby Limit
              </span>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <div className="bg-amber-500/5 border border-amber-500/20 p-6 rounded-2xl space-y-4">
              <div className="flex items-center gap-3 text-amber-400 font-black text-sm uppercase tracking-widest">
                <AlertCircle size={20} />
                Por que as mensagens não saem no horário exato?
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                No plano gratuito da Vercel, o sistema só pode &quot;acordar&quot; sozinho <strong>uma vez por dia</strong>. Para que as mensagens saiam no minuto exato que você configurou (ex: 12:46), você precisa de um gatilho externo.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                <div className="p-5 bg-muted/50 rounded-2xl border border-border space-y-3">
                  <h4 className="font-bold text-sm flex items-center gap-2">
                    <ExternalLink size={16} className="text-primary" />
                    Opção 1: Cron-job.org (Grátis)
                  </h4>
                  <ul className="text-xs text-muted-foreground space-y-2 list-disc list-inside">
                    <li>Crie conta no <a href="https://cron-job.org" target="_blank" className="text-primary underline">cron-job.org</a></li>
                    <li>URL: <code className="text-primary">/api/cron/run-messages?manual=true</code></li>
                    <li>Frequência: <code className="text-primary">* * * * *</code> (A cada 1 minuto) para precisão máxima</li>
                    <li>Header: <code className="text-primary">Authorization: Bearer SEU_SECRET</code> (Opcional se não configurado no servidor)</li>
                  </ul>
                </div>
                <div className="p-5 bg-muted/50 rounded-2xl border border-border space-y-3">
                  <h4 className="font-bold text-sm flex items-center gap-2">
                    <Zap size={16} className="text-purple-400" />
                    Opção 2: Upstash QStash
                  </h4>
                  <ul className="text-xs text-muted-foreground space-y-2 list-disc list-inside">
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

        {/* Database Setup */}
        <div className="bg-card backdrop-blur-xl rounded-[2.5rem] border border-border shadow-2xl p-8 space-y-6 group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-muted text-muted-foreground rounded-2xl flex items-center justify-center border border-border group-hover:scale-110 transition-transform duration-500">
              <Shield size={24} strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="font-bold text-lg">Estrutura de Dados</h3>
              <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Tabelas do Sistema</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Certifique-se de que todas as tabelas abaixo foram criadas no seu SQL Editor do Supabase para evitar falhas de gravação.
          </p>
          <div className="flex flex-wrap gap-3">
            {['customers', 'invoices', 'message_templates', 'message_logs', 'whatsapp_instances'].map(table => (
              <span key={table} className="px-4 py-2 bg-muted text-primary border border-primary/20 rounded-xl text-[10px] font-black uppercase tracking-widest">
                {table}
              </span>
            ))}
          </div>
        </div>
      </div>
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: 20 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: 20, x: 20 }}
            className={`fixed bottom-8 right-8 px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-4 font-black uppercase tracking-widest text-xs z-50 border whitespace-pre-line ${
              toast.type === 'success' ? 'bg-card text-foreground border-emerald-500/20' : 'bg-destructive text-destructive-foreground border-destructive/20'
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
