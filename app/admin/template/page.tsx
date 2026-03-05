'use client';

import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  ArrowLeft, 
  Save, 
  Send, 
  Play, 
  Loader2, 
  CheckCircle, 
  AlertCircle,
  MessageSquare,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '@/lib/supabase';

type Template = {
  id: string;
  key: string;
  text: string;
  updated_at: string;
};

export default function AdminTemplatePage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [testNumber, setTestNumber] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [cronResult, setCronResult] = useState<any>(null);

  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('message_templates').select('*');
      if (error) throw error;
      setTemplates(data || []);
    } catch (err: any) {
      showToast(err.message || 'Erro ao carregar templates', 'error');
    } finally {
      setLoading(false);
    }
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
        showToast('Template atualizado com sucesso!');
        fetchTemplates();
      } else {
        const data = await res.json();
        showToast(data.error || 'Erro ao atualizar template', 'error');
      }
    } catch (err) {
      showToast('Erro ao atualizar template', 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleSendTest = async (templateText: string) => {
    if (!testNumber) {
      showToast('Informe um número para o teste', 'error');
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          number: testNumber,
          text: templateText
            .replace('{{nome}}', 'Cliente Teste')
            .replace('{{descricao}}', 'Fatura Exemplo')
            .replace('{{valor}}', '150,00')
            .replace('{{data_venc}}', '10/03/2026')
        }),
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (res.ok) {
        showToast('Mensagem de teste enviada!');
      } else {
        showToast(data.error || 'Erro ao enviar teste', 'error');
      }
    } catch (err) {
      showToast('Erro ao enviar teste', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const handleRunCron = async () => {
    setRunningCron(true);
    setCronResult(null);
    try {
      const res = await fetch('/api/cron/check-overdue');
      let data;
      try {
        data = await res.json();
      } catch (e) {
        data = { error: 'Resposta inesperada do servidor' };
      }
      setCronResult(data);
      if (res.ok) {
        showToast('Processamento concluído!');
      } else {
        showToast(data.error || 'Erro ao rodar cron', 'error');
      }
    } catch (err) {
      showToast('Erro ao rodar cron', 'error');
    } finally {
      setRunningCron(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-blue-100">
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => window.location.href = '/'}
              className="p-2 hover:bg-slate-100 rounded-xl transition-all text-slate-400 hover:text-slate-600"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="h-6 w-px bg-slate-200 mx-1"></div>
            <div>
              <h1 className="text-lg font-black text-slate-800 tracking-tight">Configuração de Templates</h1>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Personalize suas mensagens</p>
            </div>
          </div>
          
          <button 
            onClick={handleRunCron}
            disabled={runningCron}
            className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-all text-sm font-semibold shadow-lg shadow-slate-200 active:scale-95 disabled:opacity-50"
          >
            {runningCron ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            Rodar Cobranças Agora
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid gap-8">
          {/* Info Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-blue-50 border border-blue-100 p-6 rounded-[2rem] flex gap-5"
          >
            <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center shrink-0">
              <Info className="text-blue-600" size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="font-black text-blue-900 uppercase tracking-widest text-xs">Variáveis Disponíveis</h3>
              <p className="text-blue-700/80 text-sm leading-relaxed">
                Use as tags abaixo para personalizar as mensagens automaticamente:<br/>
                <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 font-bold">{"{{nome}}"}</code>, 
                <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 font-bold">{"{{valor}}"}</code>, 
                <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 font-bold">{"{{descricao}}"}</code>, 
                <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 font-bold">{"{{data_venc}}"}</code>
              </p>
            </div>
          </motion.div>

          {/* Test Number Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm"
          >
            <h3 className="font-black text-slate-800 tracking-tight text-lg mb-4 flex items-center gap-3">
              <MessageSquare className="text-blue-600" size={20} />
              Número para Teste
            </h3>
            <div className="flex gap-4">
              <input 
                type="text"
                value={testNumber}
                onChange={(e) => setTestNumber(e.target.value)}
                placeholder="Ex: 5511999999999"
                className="flex-1 px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none text-sm transition-all"
              />
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest self-center max-w-[200px]">
                Informe o número com código do país e DDD para testar os templates abaixo.
              </p>
            </div>
          </motion.div>

          {/* Templates List */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 className="animate-spin text-blue-600" size={40} />
              <p className="text-slate-400 animate-pulse">Carregando templates...</p>
            </div>
          ) : (
            <div className="grid gap-8">
              {templates.map((t, i) => (
                <motion.div 
                  key={t.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + (i * 0.1) }}
                  className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-md transition-all group"
                >
                  <div className="flex justify-between items-center mb-6">
                    <div className="flex items-center gap-4">
                      <span className="px-4 py-1.5 bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest rounded-full">{t.key}</span>
                      <h3 className="font-black text-slate-800 tracking-tight text-lg">
                        {t.key === 'overdue' ? 'Cobrança Vencida' : t.key === 'paid' ? 'Confirmação de Pagamento' : 'Template de Mensagem'}
                      </h3>
                    </div>
                    <div className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
                      Atualizado em: {new Date(t.updated_at).toLocaleDateString('pt-BR')}
                    </div>
                  </div>
                  
                  <div className="space-y-6">
                    <textarea 
                      id={`template-${t.id}`}
                      defaultValue={t.text}
                      rows={5}
                      className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-3xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none text-sm leading-relaxed text-slate-600 resize-none transition-all"
                    />
                    
                    <div className="flex justify-between items-center">
                      <button 
                        onClick={() => handleSendTest((document.getElementById(`template-${t.id}`) as HTMLTextAreaElement).value)}
                        disabled={sendingTest}
                        className="flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-600 rounded-2xl hover:bg-slate-50 transition-all text-xs font-black uppercase tracking-widest active:scale-95 disabled:opacity-50"
                      >
                        {sendingTest ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                        Enviar Teste
                      </button>
                      
                      <button 
                        onClick={() => handleUpdateTemplate(t.id, (document.getElementById(`template-${t.id}`) as HTMLTextAreaElement).value)}
                        disabled={saving === t.id}
                        className="flex items-center gap-2 px-8 py-3 bg-blue-600 text-white rounded-2xl hover:bg-blue-700 transition-all text-xs font-black uppercase tracking-widest shadow-lg shadow-blue-100 active:scale-95 disabled:opacity-50"
                      >
                        {saving === t.id ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                        Salvar Template
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* Cron Result */}
          <AnimatePresence>
            {cronResult && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-slate-900 text-slate-100 p-8 rounded-[2.5rem] overflow-hidden"
              >
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-black uppercase tracking-widest text-xs text-slate-400">Resultado do Processamento</h3>
                  <button onClick={() => setCronResult(null)} className="text-slate-500 hover:text-white text-xs font-bold">Fechar</button>
                </div>
                <pre className="text-xs font-mono leading-relaxed opacity-80 overflow-auto max-h-[300px]">
                  {JSON.stringify(cronResult, null, 2)}
                </pre>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={`fixed bottom-8 left-1/2 -translate-x-1/2 px-8 py-4 rounded-3xl shadow-2xl z-[100] flex items-center gap-3 font-bold text-sm tracking-tight ${
              toast.type === 'success' ? 'bg-slate-900 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle size={20} className="text-emerald-400" /> : <AlertCircle size={20} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
