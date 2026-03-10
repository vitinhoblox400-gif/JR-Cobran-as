'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Smartphone, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  QrCode, 
  LogOut,
  AlertCircle,
  Info,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Image from 'next/image';

export default function WhatsAppPage() {
  const [status, setStatus] = useState<string>('loading'); // loading, connected, disconnected, qr_pending
  const [loading, setLoading] = useState(true);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instanceName, setInstanceName] = useState<string>(process.env.NEXT_PUBLIC_EVOLUTION_INSTANCE || 'whatsapp');
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const fetchQrCode = useCallback(async () => {
    try {
      console.log('[WhatsApp Page] Fetching QR Code...');
      const res = await fetch('/api/whatsapp/connect');
      const data = await res.json();
      
      if (data.status === 'connected') {
        setStatus('connected');
        setQrCode(null);
      } else if (data.qrcode) {
        setQrCode(data.qrcode);
        setStatus('qr_pending');
      } else if (data.status === 'pending') {
        setStatus('pending');
        setQrCode(null);
        setError(data.message || 'Instância em processamento. Aguarde...');
      } else {
        setStatus('disconnected');
      }
    } catch (err) {
      console.error('[WhatsApp Page] Error fetching QR Code:', err);
      setError('Erro ao gerar QR Code.');
    }
  }, []);

  const fetchStatus = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      console.log('[WhatsApp Page] Fetching status...');
      const res = await fetch('/api/whatsapp/status');
      const data = await res.json();
      
      if (data.status === 'connected') {
        setStatus('connected');
        setQrCode(null);
      } else {
        // If it was connected before, or if we don't have a QR code yet, fetch it
        if (status === 'connected' || status === 'loading' || !qrCode) {
          setStatus('disconnected');
          fetchQrCode();
        } else {
          setStatus('qr_pending');
        }
      }
    } catch (err) {
      console.error('[WhatsApp Page] Error fetching status:', err);
      setError('Erro ao buscar status da instância.');
      setStatus('error');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [status, qrCode, fetchQrCode]);

  useEffect(() => {
    fetchStatus();
    
    // Poll status every 10 seconds if not connected
    const interval = setInterval(() => {
      if (status !== 'connected') {
        fetchStatus(false);
      }
    }, 10000);
    
    return () => clearInterval(interval);
  }, [status, fetchStatus]);

  async function handleDisconnect() {
    if (!confirm('Tem certeza que deseja desconectar o WhatsApp?')) return;
    setIsDisconnecting(true);
    try {
      const res = await fetch('/api/whatsapp/instance', { method: 'DELETE' });
      if (res.ok) {
        setStatus('disconnected');
        setQrCode(null);
        fetchStatus();
      } else {
        setError('Erro ao desconectar.');
      }
    } catch (err) {
      setError('Erro de conexão.');
    } finally {
      setIsDisconnecting(false);
    }
  }

  const isConnected = status === 'connected';

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Conexão WhatsApp</h2>
          <p className="text-slate-500 text-sm">Conecte seu WhatsApp para enviar mensagens automáticas.</p>
        </div>
        <button 
          onClick={() => fetchStatus()}
          disabled={loading}
          className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all disabled:opacity-50"
        >
          <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Status Card */}
          <div className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${isConnected ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                  <Smartphone size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">Status da Instância</h3>
                  <p className="text-sm text-slate-500">Instância: <span className="font-mono font-bold text-indigo-600">{instanceName}</span></p>
                  {process.env.NEXT_PUBLIC_EVOLUTION_API_URL?.includes('localhost') && (
                    <p className="text-[10px] text-amber-600 font-bold mt-1 flex items-center gap-1">
                      <AlertCircle size={10} />
                      Atenção: API em localhost pode não ser acessível pelo servidor.
                    </p>
                  )}
                </div>
              </div>
              <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold ${isConnected ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                {isConnected ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                {isConnected ? 'Conectado' : 'Desconectado'}
              </div>
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-100 p-4 rounded-xl flex items-center gap-3 text-rose-600 text-sm font-medium">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            <div className="pt-4 border-t border-slate-50 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs text-slate-400 uppercase font-bold tracking-wider">Última Verificação</p>
                <p className="text-sm text-slate-600 font-medium">{new Date().toLocaleTimeString('pt-BR')}</p>
              </div>
              {isConnected && (
                <button 
                  disabled={isDisconnecting}
                  onClick={handleDisconnect}
                  className="flex items-center gap-2 px-4 py-2 text-rose-600 hover:bg-rose-50 rounded-xl text-sm font-bold transition-all disabled:opacity-50"
                >
                  {isDisconnecting ? <Loader2 size={18} className="animate-spin" /> : <LogOut size={18} />}
                  Desconectar WhatsApp
                </button>
              )}
            </div>
          </div>

          {/* Instructions Card */}
          <div className="bg-indigo-600 text-white p-8 rounded-2xl shadow-xl shadow-indigo-100 space-y-6">
            <div className="flex items-center gap-3">
              <Zap size={24} className="text-indigo-200" />
              <h3 className="text-xl font-bold">Como conectar?</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { step: '01', text: 'Abra o WhatsApp no seu celular' },
                { step: '02', text: 'Vá em Configurações > Aparelhos Conectados' },
                { step: '03', text: 'Escaneie o QR Code ao lado' },
              ].map((item) => (
                <div key={item.step} className="space-y-2">
                  <span className="text-3xl font-black text-indigo-400/50">{item.step}</span>
                  <p className="text-sm font-medium leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* QR Code Card */}
        <div className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center text-center space-y-6 min-h-[400px]">
          <AnimatePresence mode="wait">
            {isConnected ? (
              <motion.div 
                key="connected"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-4"
              >
                <div className="w-24 h-24 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 size={48} />
                </div>
                <h3 className="text-xl font-bold text-slate-800">Tudo Pronto!</h3>
                <p className="text-sm text-slate-500 max-w-[200px] mx-auto">Seu WhatsApp está conectado e pronto para enviar mensagens.</p>
              </motion.div>
            ) : qrCode ? (
              <motion.div 
                key="qrcode"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-6"
              >
                <div className="p-4 bg-white border-4 border-slate-100 rounded-3xl shadow-inner inline-block relative w-64 h-64">
                  <Image 
                    src={qrCode} 
                    alt="WhatsApp QR Code" 
                    fill
                    className="rounded-xl object-contain"
                  />
                </div>
                <div className="space-y-2">
                  <h3 className="font-bold text-slate-800 flex items-center justify-center gap-2">
                    <QrCode size={20} className="text-indigo-600" />
                    Escaneie o QR Code
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">O código atualiza automaticamente.</p>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-4"
              >
                <Loader2 size={48} className="animate-spin text-indigo-600 mx-auto" />
                <p className="text-sm text-slate-500 font-medium">Gerando QR Code...</p>
              </motion.div>
            )}
          </AnimatePresence>

          {!isConnected && !qrCode && !loading && (
            <button 
              onClick={() => fetchQrCode()}
              className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
            >
              Gerar QR Code
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
