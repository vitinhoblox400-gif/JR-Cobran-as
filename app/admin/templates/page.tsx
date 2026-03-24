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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Templates de Mensagem</h2>
          <p className="text-slate-500 text-sm">Personalize as mensagens automáticas do sistema.</p>
          {(!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')) && (
            <div className="mt-2 p-2 bg-rose-50 text-rose-600 text-xs rounded-lg border border-rose-100 flex items-center gap-2">
              <AlertCircle size={14} />
              Configuração do Supabase ausente. Verifique as variáveis de ambiente.
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsInitModalOpen(true)}
            disabled={loading}
            className="text-slate-500 hover:text-indigo-600 px-4 py-2 rounded-xl text-sm font-medium transition-all"
          >
            Inicializar Padrões
          </button>
          <button 
            onClick={handleRunCron}
            disabled={runningCron}
            className="bg-slate-900 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-slate-800 transition-all shadow-sm disabled:opacity-50"
          >
            {runningCron ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
            Rodar Cron Manualmente
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-100 flex flex-col items-center justify-center gap-4">
              <Loader2 className="animate-spin text-indigo-600" size={32} />
              <p className="text-slate-500">Carregando templates...</p>
            </div>
          ) : templates.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-100 flex flex-col items-center justify-center gap-4 text-center">
              <AlertCircle className="text-slate-300" size={48} />
              <div className="space-y-1">
                <p className="text-slate-800 font-bold">Nenhum template encontrado</p>
                <p className="text-slate-500 text-sm">Clique em &quot;Inicializar Padrões&quot; para criar os templates iniciais.</p>
              </div>
              <button 
                onClick={() => setIsInitModalOpen(true)}
                className="mt-4 bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-all"
              >
                Inicializar Agora
              </button>
            </div>
          ) : templates.map((t) => (
            <motion.div 
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                    <MessageSquare size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">{getTemplateTitle(t.key)}</h3>
                    <p className="text-xs text-slate-400 font-mono uppercase tracking-wider">{t.key}</p>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 font-medium">
                  Última alteração: {new Date(t.updated_at).toLocaleString('pt-BR')}
                </span>
              </div>

              <textarea 
                id={`text-${t.id}`}
                defaultValue={t.text}
                rows={4}
                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all resize-none"
              />

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      placeholder="WhatsApp para teste"
                      className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      value={testNumber}
                      onChange={(e) => setTestNumber(e.target.value)}
                    />
                    <button 
                      disabled={sendingTest === t.id}
                      onClick={() => handleSendTest(t.id, (document.getElementById(`text-${t.id}`) as HTMLTextAreaElement).value)}
                      className="flex items-center gap-2 px-3 py-2 text-indigo-600 hover:bg-indigo-50 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                    >
                      {sendingTest === t.id ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Enviar Teste
                    </button>
                  </div>
                  <div className="h-4 w-px bg-slate-200" />
                  {hasOffsetSupport && (
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] text-slate-400 uppercase font-bold">Dias:</label>
                      <input 
                        type="number"
                        className="w-12 px-2 py-1 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 outline-none text-center font-bold"
                        value={t.offset_days || 0}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setTemplates(templates.map(temp => temp.id === t.id ? { ...temp, offset_days: val } : temp));
                        }}
                      />
                      <span className="text-[10px] text-slate-400 font-medium">
                        {t.offset_days > 0 ? 'antes' : t.offset_days < 0 ? 'depois' : 'no dia'}
                      </span>
                    </div>
                  )}
                </div>
                <button 
                  disabled={saving === t.id}
                  onClick={() => handleUpdateTemplate(t.id, (document.getElementById(`text-${t.id}`) as HTMLTextAreaElement).value, t.offset_days)}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-indigo-700 transition-all disabled:opacity-50"
                >
                  {saving === t.id ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  Salvar
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="space-y-6">
          <div className="bg-indigo-600 text-white p-6 rounded-2xl shadow-lg shadow-indigo-100 space-y-4">
            <div className="flex items-center gap-3">
              <Info size={24} />
              <h3 className="font-bold">Variáveis Disponíveis</h3>
            </div>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Você pode usar as seguintes tags para personalizar suas mensagens:
            </p>
            <div className="space-y-2">
              {[
                { tag: '{{nome}}', desc: 'Nome do cliente' },
                { tag: '{{descricao}}', desc: 'Descrição da fatura' },
                { tag: '{{valor}}', desc: 'Valor formatado (R$)' },
                { tag: '{{data_vencimento}}', desc: 'Data de vencimento' },
              ].map(item => (
                <div key={item.tag} className="flex items-center justify-between bg-white/10 p-2 rounded-lg">
                  <code className="text-xs font-bold">{item.tag}</code>
                  <span className="text-[10px] uppercase font-bold text-indigo-200">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {cronResult && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 text-slate-100 p-6 rounded-2xl shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History size={18} className="text-slate-400" />
                  <h3 className="font-bold text-sm">Resultado Cron</h3>
                </div>
                <button onClick={() => setCronResult(null)} className="text-xs text-slate-500 hover:text-white">Limpar</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white/5 p-3 rounded-xl">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Analisadas</p>
                  <p className="text-xl font-bold">{cronResult.analyzed}</p>
                </div>
                <div className="bg-emerald-500/10 p-3 rounded-xl">
                  <p className="text-[10px] text-emerald-400 uppercase font-bold">Enviadas</p>
                  <p className="text-xl font-bold text-emerald-400">{cronResult.sent}</p>
                </div>
                <div className="bg-white/5 p-3 rounded-xl">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Ignoradas</p>
                  <p className="text-xl font-bold">{cronResult.ignored}</p>
                </div>
                <div className="bg-rose-500/10 p-3 rounded-xl">
                  <p className="text-[10px] text-rose-400 uppercase font-bold">Erros</p>
                  <p className="text-xl font-bold text-rose-400">{cronResult.errors}</p>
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
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
                  <AlertCircle size={32} />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Inicializar Templates?</h3>
                <p className="text-slate-500 text-sm leading-relaxed">
                  Isso irá criar os templates padrão de cobrança e atraso. 
                  Templates existentes não serão apagados, apenas atualizados se necessário.
                </p>
                <div className="flex flex-col gap-2 pt-4">
                  <button 
                    onClick={handleInitializeTemplates}
                    className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                  >
                    Sim, Inicializar Agora
                  </button>
                  <button 
                    onClick={() => setIsInitModalOpen(false)}
                    className="w-full px-4 py-3 text-slate-500 text-sm font-medium hover:text-slate-800 transition-all"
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
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`fixed bottom-8 right-8 px-6 py-3 rounded-xl shadow-2xl flex items-center gap-3 font-bold text-sm z-50 ${
              toast.type === 'success' ? 'bg-slate-900 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle size={18} className="text-emerald-400" /> : <AlertCircle size={18} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
