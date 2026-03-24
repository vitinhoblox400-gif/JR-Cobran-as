'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Save, 
  Send, 
  Play, 
  Loader2, 
  CheckCircle, 
  AlertCircle,
  MessageSquare,
  Info,
  History
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { createClient } from '@/lib/supabase/client';

type Template = {
  id: string;
  key: string;
  text: string;
  offset_days: number;
  updated_at: string;
};

export default function TemplatesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [testNumber, setTestNumber] = useState('');
  const [sendingTest, setSendingTest] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [cronResult, setCronResult] = useState<any>(null);
  const [isInitModalOpen, setIsInitModalOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasOffsetSupport, setHasOffsetSupport] = useState(false);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const fetchTemplates = useCallback(async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) {
      console.error('[Templates] Supabase URL is missing or placeholder');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { getAccount } = await import('@/lib/supabase/account');
      const { accountId: id, error: accError } = await getAccount(supabase);
      
      if (accError || !id) {
        setError(accError || 'Não foi possível identificar sua conta.');
        setLoading(false);
        return;
      }

      setAccountId(id);

      // Check for offset_days support
      const { error: offsetError } = await supabase.from('message_templates').select('offset_days').limit(1);
      setHasOffsetSupport(!offsetError);

      const { data, error } = await supabase
        .from('message_templates')
        .select('*')
        .eq('account_id', id)
        .order('key');
      
      if (error) {
        console.error('[Templates] Fetch error:', error);
        showToast('Erro ao carregar templates', 'error');
        return;
      }

      if (data) {
        console.log('[Templates] Fetched templates:', data.length);
        setTemplates(data);
        const keys = data.map(t => t.key);
        const hasNewTemplates = keys.includes('before_due_2d');
        
        if (!hasNewTemplates && data.length > 0) {
          showToast('Alguns templates padrão estão faltando. Clique em "Inicializar Padrões".', 'error');
        } else if (data.length === 0) {
          showToast('Nenhum template encontrado. Clique em "Inicializar Padrões".', 'error');
        }
      }
    } catch (err) {
      console.error('[Templates] Unexpected error:', err);
      setError('Erro ao carregar templates.');
    } finally {
      setLoading(false);
    }
  }, [showToast, supabase]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleUpdateTemplate = async (id: string, text: string, offset_days?: number) => {
    setSaving(id);
    try {
      const res = await fetch('/api/templates', {
        method: 'PATCH',
        body: JSON.stringify({ id, text, offset_days }),
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        showToast('Template salvo com sucesso!');
        fetchTemplates();
      } else {
        showToast('Erro ao salvar template', 'error');
      }
    } catch (err) {
      showToast('Erro de conexão', 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleSendTest = async (templateId: string, templateText: string) => {
    if (!testNumber) {
      showToast('Informe um número para o teste', 'error');
      return;
    }
    setSendingTest(templateId);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          number: testNumber,
          text: templateText
            .replace('{{nome}}', 'Cliente Teste')
            .replace('{{descricao}}', 'Fatura Exemplo')
            .replace('{{valor}}', 'R$ 150,00')
            .replace('{{data_vencimento}}', '10/03/2026'),
          accountId
        }),
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        showToast('Mensagem de teste enviada!');
      } else {
        const data = await res.json();
        showToast(data.error || 'Erro ao enviar teste', 'error');
      }
    } catch (err) {
      showToast('Erro de conexão', 'error');
    } finally {
      setSendingTest(null);
    }
  };

  const handleRunCron = async () => {
    setRunningCron(true);
    setCronResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/cron/run-messages?manual=true', {
        headers
      });
      const data = await res.json();
      setCronResult(data);
      if (res.ok) {
        showToast('Cron executado com sucesso!');
      } else {
        showToast(data.error || 'Erro ao rodar cron', 'error');
      }
    } catch (err) {
      showToast('Erro de conexão', 'error');
    } finally {
      setRunningCron(false);
    }
  };

  const handleInitializeTemplates = async () => {
    setIsInitModalOpen(false);
    setLoading(true);
    try {
      console.log('[Templates] Initializing via API...');
      const res = await fetch('/api/admin/seed-templates', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId })
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`Templates inicializados! (${data.count} templates processados)`);
        fetchTemplates();
      } else {
        console.warn('[Templates] API seeding failed, trying client-side fallback...');
        const DEFAULT_TEMPLATES = [
          { key: 'before_due', text: 'Olá {{nome}}, passando para lembrar que sua cobrança de {{descricao}} no valor de R$ {{valor}} vence em {{data_vencimento}}.' },
          { key: 'after_due', text: 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_vencimento}} e ainda consta em aberto. Assim que pagar, me avise.' },
          { key: 'before_due_2d', text: 'Olá {{nome}}, sua fatura de {{descricao}} no valor de {{valor}} vence em 2 dias ({{data_vencimento}}). Evite multas pagando em dia!' },
          { key: 'before_due_1d', text: 'Olá {{nome}}, lembrete: sua fatura de {{descricao}} vence amanhã, dia {{data_vencimento}}. Valor: {{valor}}.' },
          { key: 'due_today', text: 'Olá {{nome}}, sua fatura de {{descricao}} vence HOJE ({{data_vencimento}}). Valor: {{valor}}. Já realizou o pagamento?' },
          { key: 'after_due_1d', text: 'Olá {{nome}}, notamos que sua fatura de {{descricao}} ({{valor}}) venceu ontem. Caso já tenha pago, desconsidere.' },
          { key: 'after_due_3d', text: 'Olá {{nome}}, sua fatura de {{descricao}} está atrasada há 3 dias. Por favor, regularize seu débito de {{valor}} para evitar suspensão dos serviços.' },
          { key: 'after_due_7d', text: 'ATENÇÃO {{nome}}: Sua fatura de {{descricao}} está com 7 dias de atraso. Entre em contato urgente para negociar seu débito de {{valor}}.' },
          { key: 'paid_confirmation', text: 'Obrigado {{nome}}! Confirmamos o recebimento do seu pagamento referente a {{descricao}} no valor de {{valor}}. Tenha um ótimo dia!' },
        ];

        let successCount = 0;
        const { getAccount } = await import('@/lib/supabase/account');
        const { accountId } = await getAccount(supabase);

        if (!accountId) {
          showToast('Erro ao identificar conta para inicialização', 'error');
          return;
        }

        // Clean up NULL templates first
        await supabase.from('message_templates').delete().is('account_id', null);

        for (const t of DEFAULT_TEMPLATES) {
          const { error } = await supabase.from('message_templates').upsert({
            account_id: accountId,
            key: t.key,
            text: t.text,
            updated_at: new Date().toISOString()
          }, { onConflict: 'account_id,key' });
          if (!error) successCount++;
          else console.error(`[Templates] Fallback error for ${t.key}:`, error);
        }
        
        if (successCount > 0) {
          showToast(`Templates inicializados (${successCount}/${DEFAULT_TEMPLATES.length})!`);
          fetchTemplates();
        } else {
          showToast('Erro ao inicializar templates. Verifique as permissões do banco.', 'error');
        }
      }
    } catch (err) {
      console.error('[Templates] Initialization error:', err);
      showToast('Erro de conexão', 'error');
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <MessageSquare className="text-primary" size={32} />
            Templates de Mensagem
          </h2>
          <p className="text-muted-foreground text-sm font-medium mt-1">Personalize as mensagens automáticas do sistema.</p>
          {(!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) && (
            <div className="mt-2 p-2 bg-destructive/10 text-destructive text-xs rounded-lg border border-destructive/20 flex items-center gap-2">
              <AlertCircle size={14} />
              Configuração do Supabase ausente. Verifique as variáveis de ambiente.
            </div>
          )}
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button 
            onClick={() => setIsInitModalOpen(true)}
            disabled={loading}
            className="text-muted-foreground hover:text-primary px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all"
          >
            Inicializar Padrões
          </button>
          <button 
            onClick={handleRunCron}
            disabled={runningCron}
            className="bg-primary text-primary-foreground px-6 py-3 rounded-2xl flex items-center justify-center gap-3 hover:opacity-90 transition-all shadow-lg shadow-primary/20 text-xs font-black uppercase tracking-widest"
          >
            {runningCron ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
            Rodar Cron Manualmente
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="bg-card p-12 rounded-[2.5rem] border border-border flex flex-col items-center justify-center gap-4 shadow-2xl">
              <Loader2 className="animate-spin text-primary" size={32} />
              <p className="text-muted-foreground font-black uppercase tracking-widest text-xs">Carregando templates...</p>
            </div>
          ) : templates.length === 0 ? (
            <div className="bg-card p-12 rounded-[2.5rem] border border-border flex flex-col items-center justify-center gap-4 text-center shadow-2xl">
              <AlertCircle className="text-muted-foreground" size={48} />
              <div className="space-y-1">
                <p className="text-foreground font-black text-xl">Nenhum template encontrado</p>
                <p className="text-muted-foreground text-sm font-medium">Clique em &quot;Inicializar Padrões&quot; para criar os templates iniciais.</p>
              </div>
              <button 
                onClick={() => setIsInitModalOpen(true)}
                className="mt-4 bg-primary text-primary-foreground px-8 py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all shadow-lg shadow-primary/20"
              >
                Inicializar Agora
              </button>
            </div>
          ) : templates.map((t) => (
            <motion.div 
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card p-6 sm:p-8 rounded-[2.5rem] border border-border shadow-2xl space-y-6 group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center border border-primary/20">
                    <MessageSquare size={24} />
                  </div>
                  <div>
                    <h3 className="font-black text-foreground text-lg tracking-tight group-hover:text-primary transition-colors">{getTemplateTitle(t.key)}</h3>
                    <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{t.key}</p>
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest bg-muted px-3 py-1 rounded-lg w-fit">
                  {new Date(t.updated_at).toLocaleString('pt-BR')}
                </span>
              </div>

              <textarea 
                id={`text-${t.id}`}
                defaultValue={t.text}
                rows={4}
                className="w-full p-6 bg-background border border-border rounded-2xl text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none custom-scrollbar"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      placeholder="WhatsApp para teste"
                      className="px-4 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      value={testNumber}
                      onChange={(e) => setTestNumber(e.target.value)}
                    />
                    <button 
                      disabled={sendingTest === t.id}
                      onClick={() => handleSendTest(t.id, (document.getElementById(`text-${t.id}`) as HTMLTextAreaElement).value)}
                      className="flex items-center gap-2 px-4 py-2 text-primary hover:bg-primary/10 rounded-xl text-xs font-black uppercase tracking-widest transition-all disabled:opacity-50"
                    >
                      {sendingTest === t.id ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Teste
                    </button>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-border" />
                  {hasOffsetSupport && (
                    <div className="flex items-center gap-3">
                      <label className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Dias:</label>
                      <input 
                        type="number"
                        className="w-14 px-2 py-1.5 text-xs bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-center font-black"
                        value={t.offset_days || 0}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setTemplates(templates.map(temp => temp.id === t.id ? { ...temp, offset_days: val } : temp));
                        }}
                      />
                      <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">
                        {t.offset_days > 0 ? 'antes' : t.offset_days < 0 ? 'depois' : 'no dia'}
                      </span>
                    </div>
                  )}
                </div>
                <button 
                  disabled={saving === t.id}
                  onClick={() => handleUpdateTemplate(t.id, (document.getElementById(`text-${t.id}`) as HTMLTextAreaElement).value, t.offset_days)}
                  className="bg-primary text-primary-foreground px-8 py-3 rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:opacity-90 transition-all shadow-lg shadow-primary/20"
                >
                  {saving === t.id ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  Salvar
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="space-y-6">
          <div className="bg-primary text-primary-foreground p-8 rounded-[2.5rem] shadow-2xl shadow-primary/10 space-y-6 relative overflow-hidden group">
            <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/10 blur-[100px] rounded-full group-hover:scale-110 transition-transform duration-700"></div>
            <div className="flex items-center gap-4 relative z-10">
              <Info size={24} className="text-primary-foreground/80" />
              <h3 className="font-black text-xl tracking-tight">Variáveis Disponíveis</h3>
            </div>
            <p className="text-sm text-primary-foreground/90 leading-relaxed relative z-10 font-medium">
              Você pode usar as seguintes tags para personalizar suas mensagens:
            </p>
            <div className="space-y-3 relative z-10">
              {[
                { tag: '{{nome}}', desc: 'Nome do cliente' },
                { tag: '{{descricao}}', desc: 'Descrição da fatura' },
                { tag: '{{valor}}', desc: 'Valor formatado (R$)' },
                { tag: '{{data_vencimento}}', desc: 'Data de vencimento' },
              ].map(item => (
                <div key={item.tag} className="flex items-center justify-between bg-white/10 p-3 rounded-xl border border-white/10 backdrop-blur-sm">
                  <code className="text-xs font-black">{item.tag}</code>
                  <span className="text-[10px] uppercase font-black text-primary-foreground/70 tracking-widest">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {cronResult && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card p-8 rounded-[2.5rem] border border-border shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <History size={20} className="text-primary" />
                  <h3 className="font-black text-sm uppercase tracking-widest">Resultado Cron</h3>
                </div>
                <button onClick={() => setCronResult(null)} className="text-[10px] text-muted-foreground hover:text-foreground font-black uppercase tracking-widest transition-colors">Limpar</button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-muted/50 p-4 rounded-2xl border border-border">
                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Analisadas</p>
                  <p className="text-2xl font-black tabular-nums">{cronResult.analyzed}</p>
                </div>
                <div className="bg-emerald-500/10 p-4 rounded-2xl border border-emerald-500/20">
                  <p className="text-[10px] text-emerald-500 uppercase font-black tracking-widest">Enviadas</p>
                  <p className="text-2xl font-black text-emerald-500 tabular-nums">{cronResult.sent}</p>
                </div>
                <div className="bg-muted/50 p-4 rounded-2xl border border-border">
                  <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Ignoradas</p>
                  <p className="text-2xl font-black tabular-nums">{cronResult.ignored}</p>
                </div>
                <div className="bg-destructive/10 p-4 rounded-2xl border border-destructive/20">
                  <p className="text-[10px] text-destructive uppercase font-black tracking-widest">Erros</p>
                  <p className="text-2xl font-black text-destructive tabular-nums">{cronResult.errors}</p>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Modal de Inicialização */}
      <AnimatePresence>
        {isInitModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsInitModalOpen(false)}
              className="absolute inset-0 bg-background/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-card rounded-[2.5rem] shadow-2xl border border-border overflow-hidden"
            >
              <div className="p-10 text-center space-y-6">
                <div className="w-20 h-20 bg-primary/10 text-primary rounded-[2rem] flex items-center justify-center mx-auto border border-primary/20">
                  <AlertCircle size={40} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-foreground tracking-tight">Inicializar Templates?</h3>
                  <p className="text-muted-foreground text-sm font-medium leading-relaxed">
                    Isso irá criar os templates padrão de cobrança e atraso. 
                    Templates existentes não serão apagados, apenas atualizados se necessário.
                  </p>
                </div>
                <div className="flex flex-col gap-3 pt-4">
                  <button 
                    onClick={handleInitializeTemplates}
                    className="w-full bg-primary text-primary-foreground py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all shadow-lg shadow-primary/20"
                  >
                    Sim, Inicializar Agora
                  </button>
                  <button 
                    onClick={() => setIsInitModalOpen(false)}
                    className="w-full px-4 py-3 text-muted-foreground text-xs font-black uppercase tracking-widest hover:text-foreground transition-all"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: 20 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: 20, x: 20 }}
            className={`fixed bottom-8 right-8 px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-4 font-black uppercase tracking-widest text-xs z-50 border ${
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
