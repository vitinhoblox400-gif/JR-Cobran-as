'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const [email, setEmail] = useState('jrsistema20@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    // Redirect if session exists
    const repSession = typeof window !== 'undefined' ? localStorage.getItem('rep_session') : null;
    if (repSession) {
      router.push('/admin');
    } else {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          router.push('/admin');
        }
      });
    }
  }, [router, supabase.auth]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Priority 1: Check in local/session representatives
      if (typeof window !== 'undefined') {
        const repsString = localStorage.getItem('jr_representatives');
        if (repsString) {
          const reps = JSON.parse(repsString);
          const matchedRep = reps.find(
            (r: any) => r.email.toLowerCase() === email.toLowerCase() && r.password === password
          );
          if (matchedRep) {
            // Store representative session locally
            localStorage.setItem('rep_session', JSON.stringify(matchedRep));
            router.push('/admin');
            router.refresh();
            setLoading(false);
            return;
          }
        }
      }

      // Priority 2: Fallback to Supabase Auth which validates administrative credentials
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        throw new Error(authError.message);
      }

      if (data.session) {
        // Clear any leftover sessions
        if (typeof window !== 'undefined') {
          localStorage.removeItem('rep_session');
        }
        router.push('/admin');
        router.refresh();
      }
    } catch (err: any) {
      console.error('Login error:', err);
      setError('Credenciais inválidas. Verifique seu e-mail e senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#02050e] flex overflow-hidden font-sans select-none text-slate-800 dark:text-slate-100 transition-colors duration-300">
      
      {/* LEFT PANEL: Dark info pane matching requirements */}
      <div className="hidden md:flex md:w-[45%] lg:w-[40%] bg-[#0b1329] flex-col justify-between p-12 text-white relative border-r border-white/5 overflow-hidden">
        
        {/* Subtle decorative background glows */}
        <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] bg-blue-500/10 blur-[130px] rounded-full pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] bg-cyan-500/10 blur-[120px] rounded-full pointer-events-none" />
        
        {/* Logo and Brand */}
        <div className="z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-gradient-to-tr from-blue-600 via-blue-500 to-cyan-400 rounded-xl flex items-center justify-center text-white shadow-xl shadow-blue-500/20">
              <Shield size={22} className="text-white stroke-[2.5]" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-black tracking-[0.2em] uppercase leading-none text-white">JR COBRANÇAS</span>
              <span className="text-[10px] uppercase tracking-widest text-[#22d3ee] font-bold mt-1">Genuíno & Seguro</span>
            </div>
          </div>
        </div>

        {/* Brand details and bullet points */}
        <div className="z-10 space-y-8 my-auto">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tight leading-tight text-white">
              JR Cobranças
            </h1>
            <p className="text-sm text-slate-400 font-medium leading-relaxed max-w-sm">
              Gestão de licenças, pagamentos e clientes em um cockpit seguro e intuitivo.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-3 text-sm font-bold text-slate-300">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <Shield size={12} className="stroke-[2.5]" />
              </div>
              <span>Segurança e autenticação reforçadas</span>
            </div>

            <div className="flex items-center gap-3 text-sm font-bold text-slate-300">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <span className="text-xs">⚡</span>
              </div>
              <span>Fluxos rápidos para o backoffice</span>
            </div>

            <div className="flex items-center gap-3 text-sm font-bold text-slate-300">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <span className="text-xs">🎧</span>
              </div>
              <span>Suporte e monitoramento contínuos</span>
            </div>
          </div>
        </div>

        {/* Brand Footer */}
        <div className="z-10">
          <span className="text-xs text-slate-500 font-medium">
            Versão atual · 2.1.0
          </span>
        </div>
      </div>

      {/* RIGHT PANEL: Interactive forms panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 relative bg-slate-50 dark:bg-[#02050e] transition-colors duration-300">
        
        {/* Glow circles behind the login card */}
        <div className="absolute top-[10%] right-[10%] w-[40%] h-[40%] bg-blue-500/[0.04] blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-[10%] left-[10%] w-[40%] h-[40%] bg-cyan-500/[0.04] blur-[120px] rounded-full pointer-events-none" />
        
        {/* Login Credentials container */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm z-10"
        >
          {/* Main rounded login block */}
          <div className="bg-white dark:bg-[#080d1a] border border-slate-150 dark:border-white/5 rounded-3xl p-8 shadow-2xl relative">
            
            {/* Header labels */}
            <div className="flex flex-col items-center mb-8 text-center">
              <h2 className="text-xl lg:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none">
                Bem-vindo de volta
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500 font-bold mt-2.5 uppercase tracking-wider">
                Acesse o painel com suas credenciais
              </p>
            </div>

            {/* Error messaging block */}
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-red-50 dark:bg-red-950/20 border border-red-150 dark:border-red-900/30 text-red-600 dark:text-red-400 p-3.5 rounded-xl flex items-center gap-2.5 text-xs font-bold mb-5"
              >
                <AlertCircle size={16} className="shrink-0 text-red-500" />
                <p>{error}</p>
              </motion.div>
            )}

            {/* Authentication Login Form */}
            <form onSubmit={handleLogin} className="space-y-5">
              
              <div className="space-y-4">
                
                {/* Email field styled with standard Orange border glow halo */}
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-mail de acesso"
                    className="w-full bg-[#f4f7fc]/85 dark:bg-[#0c1224] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 text-xs font-semibold rounded-full px-6 py-4 outline-none border border-transparent focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 hover:border-slate-200 dark:hover:border-slate-800 transition-all shadow-sm"
                    required
                  />
                  {/* Subtle orange tag indicator when active */}
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-orange-400/0 focus-within:bg-orange-500" />
                </div>

                {/* Password field styled with bluish cyan border glow halo */}
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha"
                    className="w-full bg-[#f4f7fc]/85 dark:bg-[#0c1224] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 text-xs font-semibold rounded-full pl-6 pr-12 py-4 outline-none border border-transparent focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 hover:border-slate-200 dark:hover:border-slate-800 transition-all shadow-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors focus:outline-none"
                    title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Convenience items option selection check */}
              <div className="flex items-center justify-between text-slate-400 dark:text-slate-500 font-bold select-none text-[11px] px-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-350 dark:border-white/5 bg-slate-50 dark:bg-[#0c1224] text-[#2563eb] focus:ring-0 cursor-pointer h-3.5 w-3.5 transition-colors"
                  />
                  <span>Me lembre</span>
                </label>
                
                <span className="hover:text-blue-500 cursor-pointer transition-colors">
                  Lembrar senha?
                </span>
              </div>

              {/* Action active executive login button with high fidelity blue-cyan gradient */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-400 text-white font-extrabold text-xs uppercase tracking-widest py-4 rounded-full shadow-lg shadow-blue-500/10 hover:shadow-cyan-400/20 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-4 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <span>Entrar</span>
                )}
              </button>

            </form>
          </div>

          {/* Bottom link: "Criar uma Conta!" */}
          <div className="text-center mt-6">
            <span className="text-slate-400 dark:text-slate-500 hover:text-blue-500 dark:hover:text-blue-400 text-xs font-black tracking-wide cursor-pointer transition-colors block">
              Criar uma Conta!
            </span>
          </div>

        </motion.div>
      </div>
    </div>
  );
}
