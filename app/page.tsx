'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { 
  ArrowRight, 
  CheckCircle2, 
  MessageSquare, 
  Zap, 
  Shield, 
  Smartphone,
  FileText,
  TrendingUp,
  History as HistoryIcon
} from 'lucide-react';
import { motion } from 'motion/react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-indigo-100">
      {/* Navbar */}
      <nav className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between border-b border-slate-50">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
            <FileText size={24} />
          </div>
          <span className="text-xl font-black tracking-tight text-slate-800">JR Cobranças</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm font-bold text-slate-500">
          <a href="#features" className="hover:text-indigo-600 transition-colors">Funcionalidades</a>
          <a href="#how-it-works" className="hover:text-indigo-600 transition-colors">Como Funciona</a>
          <Link href="/admin" className="bg-slate-900 text-white px-6 py-2.5 rounded-xl hover:bg-slate-800 transition-all shadow-lg shadow-slate-200">
            Acessar Painel
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 py-20 lg:py-32 grid lg:grid-cols-2 gap-12 items-center">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="space-y-8"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-full text-xs font-black uppercase tracking-widest">
            <Zap size={14} />
            Automação Inteligente via WhatsApp
          </div>
          <h1 className="text-5xl lg:text-7xl font-black text-slate-900 leading-[1.1] tracking-tight">
            Recupere suas <span className="text-indigo-600">cobranças</span> de forma automática.
          </h1>
          <p className="text-lg text-slate-500 leading-relaxed max-w-lg">
            O JR Cobranças automatiza o envio de lembretes e notificações de pagamento via WhatsApp, aumentando sua taxa de recebimento sem esforço manual.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href="/admin" className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-bold text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 flex items-center justify-center gap-2 group">
              Começar Agora
              <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <a href="#features" className="bg-white border border-slate-200 text-slate-600 px-8 py-4 rounded-2xl font-bold text-lg hover:bg-slate-50 transition-all flex items-center justify-center">
              Ver Funcionalidades
            </a>
          </div>
          <div className="flex items-center gap-6 pt-4">
            <div className="flex -space-x-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="w-10 h-10 rounded-full border-2 border-white bg-slate-200 overflow-hidden relative">
                  <Image fill src={`https://picsum.photos/seed/user${i}/100/100`} alt="User" className="object-cover" />
                </div>
              ))}
            </div>
            <p className="text-sm text-slate-400 font-medium">
              <span className="text-slate-900 font-bold">+500 empresas</span> já automatizam suas cobranças.
            </p>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="relative"
        >
          <div className="absolute -inset-4 bg-indigo-600/5 rounded-[3rem] blur-3xl" />
          <div className="relative bg-white border border-slate-100 rounded-[2.5rem] shadow-2xl overflow-hidden">
            <div className="bg-slate-50 p-4 border-b border-slate-100 flex items-center gap-2">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-rose-400" />
                <div className="w-3 h-3 rounded-full bg-amber-400" />
                <div className="w-3 h-3 rounded-full bg-emerald-400" />
              </div>
              <div className="mx-auto bg-white border border-slate-200 px-4 py-1 rounded-lg text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                painel_administrativo.v1
              </div>
            </div>
            <div className="p-8 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-indigo-50 rounded-2xl space-y-1">
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Recebido</p>
                  <p className="text-2xl font-black text-indigo-700">R$ 12.450</p>
                </div>
                <div className="p-4 bg-emerald-50 rounded-2xl space-y-1">
                  <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Taxa Conversão</p>
                  <p className="text-2xl font-black text-emerald-700">94%</p>
                </div>
              </div>
              <div className="space-y-3">
                {[
                  { name: 'João Silva', status: 'Lembrete Enviado', time: '2 min atrás' },
                  { name: 'Maria Oliveira', status: 'Pagamento Confirmado', time: '15 min atrás', success: true },
                  { name: 'Pedro Santos', status: 'Cobrança Vencida', time: '1h atrás', alert: true },
                ].map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-4 border border-slate-50 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100" />
                      <div>
                        <p className="text-xs font-bold text-slate-800">{item.name}</p>
                        <p className={`text-[10px] font-medium ${item.success ? 'text-emerald-500' : item.alert ? 'text-rose-500' : 'text-slate-400'}`}>{item.status}</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-300">{item.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Features Section */}
      <section id="features" className="bg-slate-50 py-24 lg:py-32">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-20 space-y-4">
            <h2 className="text-xs font-black text-indigo-600 uppercase tracking-[0.3em]">Funcionalidades</h2>
            <h3 className="text-4xl font-black text-slate-900 tracking-tight">Tudo o que você precisa para gerir suas cobranças.</h3>
            <p className="text-slate-500 font-medium">Automatize processos chatos e foque no que realmente importa: o crescimento do seu negócio.</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Lembretes Automáticos', desc: 'Envio automático 2 dias antes e 2 dias depois do vencimento.', icon: MessageSquare },
              { title: 'Confirmação via WhatsApp', desc: 'Ao confirmar o pagamento, o cliente recebe um agradecimento instantâneo.', icon: CheckCircle2 },
              { title: 'Templates Editáveis', desc: 'Personalize cada mensagem com variáveis dinâmicas de nome, valor e data.', icon: Smartphone },
              { title: 'Gestão de Clientes', desc: 'Base de dados completa com histórico de faturas e pagamentos.', icon: Shield },
              { title: 'Logs de Envio', desc: 'Acompanhe em tempo real o status de cada mensagem enviada.', icon: HistoryIcon },
              { title: 'Dashboard de Performance', desc: 'Visualize seus recebimentos e taxas de conversão de forma clara.', icon: TrendingUp },
            ].map((feature, i) => (
              <motion.div 
                key={i}
                whileHover={{ y: -5 }}
                className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl transition-all"
              >
                <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-6">
                  <feature.icon size={28} />
                </div>
                <h4 className="text-xl font-bold text-slate-800 mb-3">{feature.title}</h4>
                <p className="text-slate-500 text-sm leading-relaxed font-medium">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 lg:py-32">
        <div className="max-w-5xl mx-auto px-6">
          <div className="bg-slate-900 rounded-[3rem] p-12 lg:p-20 text-center space-y-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/20 blur-[100px] -mr-32 -mt-32" />
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-600/20 blur-[100px] -ml-32 -mb-32" />
            
            <h2 className="text-4xl lg:text-5xl font-black text-white tracking-tight">Pronto para automatizar?</h2>
            <p className="text-indigo-200 text-lg max-w-xl mx-auto font-medium">
              Junte-se a centenas de empresas que já estão economizando tempo e dinheiro com o JR Cobranças.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Link href="/admin" className="bg-white text-slate-900 px-10 py-5 rounded-2xl font-black text-lg hover:bg-slate-100 transition-all shadow-2xl flex items-center justify-center gap-2">
                Acessar Painel Agora
                <ArrowRight size={20} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-6 py-12 border-t border-slate-50 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
            <FileText size={18} />
          </div>
          <span className="font-black text-slate-800">JR Cobranças</span>
        </div>
        <p className="text-slate-400 text-sm font-medium">© 2026 JR Cobranças. Todos os direitos reservados.</p>
        <div className="flex items-center gap-6 text-slate-400 text-sm font-bold">
          <a href="#" className="hover:text-slate-600">Termos</a>
          <a href="#" className="hover:text-slate-600">Privacidade</a>
          <a href="#" className="hover:text-slate-600">Suporte</a>
        </div>
      </footer>
    </div>
  );
}
