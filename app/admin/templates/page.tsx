'use client';

import React, { useState, useEffect } from 'react';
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
import { supabase } from '@/lib/supabase';

type Template = {
  id: string;
  key: string;
  text: string;
  updated_at: string;
};

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [testNumber, setTestNumber] = useState('');
  const [sendingTest, setSendingTest] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [cronResult, setCronResult] = useState<any>(null);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchTemplates = async () => {
    setLoading(true);
    const { data } = await supabase.from('message_templates').select('*').order('key');
    setTemplates(data || []);
    setLoading(false);
  };

  const handleUpdateTemplate = async (id: string, text: string) => {
    setSaving(id);
    try {
      const res = await fetch('/api/templates', {
        method: 'PATCH',
        body: JSON.stringify({ id, text }),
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
            .replace('{{data_vencimento}}', '10/03/2026')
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
      const res = await fetch(`/api/cron/run-messages?secret=${process.env.NEXT_PUBLIC_CRON_SECRET || 'dev_secret'}`);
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

  const getTemplateTitle = (key: string) => {
    switch (key) {
      case 'before_due': return 'Lembrete Pré-Vencimento (2 dias antes)';
      case 'after_due': return 'Cobrança Pós-Vencimento (2 dias depois)';
      case 'paid_confirmation': return 'Confirmação de Pagamento';
      default: return key;
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Templates de Mensagem</h2>
          <p className="text-slate-500 text-sm">Personalize as mensagens automáticas do sistema.</p>
        </div>
        <button 
          onClick={handleRunCron}
          disabled={runningCron}
          className="bg-slate-900 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-slate-800 transition-all shadow-sm disabled:opacity-50"
        >
          {runningCron ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
          Rodar Cron Manualmente
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-100 flex flex-col items-center justify-center gap-4">
              <Loader2 className="animate-spin text-indigo-600" size={32} />
              <p className="text-slate-500">Carregando templates...</p>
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
                <button 
                  disabled={saving === t.id}
                  onClick={() => handleUpdateTemplate(t.id, (document.getElementById(`text-${t.id}`) as HTMLTextAreaElement).value)}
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
