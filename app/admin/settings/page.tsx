'use client';

import React from 'react';
import { Settings, Database, Shield, AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';

export default function SettingsPage() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const isConfigured = (val: string | undefined) => val && !val.includes('placeholder');

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Settings className="text-indigo-600" />
          Configurações do Sistema
        </h2>
        <p className="text-slate-500 text-sm">Verifique o status da integração com o banco de dados.</p>
      </div>

      <div className="grid gap-6">
        {/* Supabase Status */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
                <Database size={20} />
              </div>
              <div>
                <h3 className="font-bold text-slate-800">Integração Supabase</h3>
                <p className="text-xs text-slate-500 uppercase font-semibold">Status das Variáveis de Ambiente</p>
              </div>
            </div>
            {isConfigured(supabaseUrl) && isConfigured(supabaseAnonKey) ? (
              <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                <CheckCircle2 size={14} /> Conectado
              </span>
            ) : (
              <span className="bg-rose-50 text-rose-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                <AlertCircle size={14} /> Pendente
              </span>
            )}
          </div>

          <div className="p-6 space-y-6">
            <div className="grid gap-4">
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-400 uppercase">NEXT_PUBLIC_SUPABASE_URL</p>
                  <p className="text-sm font-mono text-slate-600 truncate max-w-[400px]">
                    {supabaseUrl || 'Não configurado'}
                  </p>
                </div>
                {isConfigured(supabaseUrl) ? <CheckCircle2 size={18} className="text-emerald-500" /> : <AlertCircle size={18} className="text-rose-500" />}
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-400 uppercase">NEXT_PUBLIC_SUPABASE_ANON_KEY</p>
                  <p className="text-sm font-mono text-slate-600 truncate max-w-[400px]">
                    {supabaseAnonKey ? '••••••••••••••••' : 'Não configurado'}
                  </p>
                </div>
                {isConfigured(supabaseAnonKey) ? <CheckCircle2 size={18} className="text-emerald-500" /> : <AlertCircle size={18} className="text-rose-500" />}
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="space-y-1 flex items-center gap-2">
                  <p className="text-xs font-bold text-slate-400 uppercase">SUPABASE_SERVICE_ROLE_KEY</p>
                  <Shield size={12} className="text-amber-500" />
                </div>
                <div className="flex items-center gap-4">
                  <p className="text-sm font-mono text-slate-600">
                    {supabaseServiceKey ? '••••••••••••••••' : 'Não configurado'}
                  </p>
                  {isConfigured(supabaseServiceKey) ? <CheckCircle2 size={18} className="text-emerald-500" /> : <AlertCircle size={18} className="text-rose-500" />}
                </div>
              </div>
            </div>

            {!isConfigured(supabaseUrl) || !isConfigured(supabaseAnonKey) || !isConfigured(supabaseServiceKey) ? (
              <div className="bg-amber-50 border border-amber-100 p-4 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-amber-700 font-bold text-sm">
                  <AlertCircle size={18} />
                  Ação Necessária
                </div>
                <p className="text-sm text-amber-600 leading-relaxed">
                  Para que o sistema funcione corretamente, você precisa configurar as chaves do Supabase nas <strong>Configurações (Settings)</strong> do AI Studio.
                </p>
                <ol className="text-sm text-amber-600 list-decimal list-inside space-y-1 ml-2">
                  <li>Crie um projeto no <a href="https://supabase.com" target="_blank" className="underline font-bold">Supabase</a></li>
                  <li>Vá em <strong>Project Settings</strong> {'>'} <strong>API</strong></li>
                  <li>Copie a <strong>Project URL</strong>, <strong>anon public key</strong> e <strong>service_role secret</strong></li>
                  <li>No AI Studio, clique no ícone de engrenagem (Settings) no canto superior direito</li>
                  <li>Adicione as variáveis de ambiente correspondentes</li>
                </ol>
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl flex items-center gap-3 text-emerald-700">
                <CheckCircle2 size={20} />
                <p className="text-sm font-medium">Tudo pronto! O sistema está conectado ao Supabase.</p>
              </div>
            )}
          </div>
        </div>

        {/* Database Setup */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-100 text-slate-600 rounded-xl flex items-center justify-center">
              <Shield size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-800">Estrutura do Banco</h3>
              <p className="text-xs text-slate-500">Verifique se as tabelas foram criadas.</p>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            Se você acabou de configurar as chaves, certifique-se de rodar o script SQL no editor do Supabase (SQL Editor) para criar as tabelas necessárias.
          </p>
          <div className="flex flex-wrap gap-2">
            {['customers', 'invoices', 'message_templates', 'message_logs', 'whatsapp_instances'].map(table => (
              <span key={table} className="px-3 py-1 bg-slate-100 text-slate-600 rounded-lg text-xs font-mono">
                {table}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
