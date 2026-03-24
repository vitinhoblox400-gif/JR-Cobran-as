'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { Modal } from '@/app/components/ui/Modal';

export default function WhatsAppPage() {
  const [status, setStatus] = useState<string>('loading'); // loading, connected, disconnected, qr_pending, error
  const [loading, setLoading] = useState(true);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [loadingStep, setLoadingStep] = useState<string>('Iniciando...');
  const [isResetting, setIsResetting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [alertConfig, setAlertConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | 'confirm';
    onConfirm?: () => void;
    confirmText?: string;
    cancelText?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });

  const showAlert = (title: string, message: string, type: any = 'info', onConfirm?: () => void, confirmText?: string, cancelText?: string) => {
    setAlertConfig({ isOpen: true, title, message, type, onConfirm, confirmText, cancelText });
  };

  async function handleTestConnection() {
    setIsTestingConnection(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/whatsapp/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          url: process.env.NEXT_PUBLIC_EVOLUTION_API_URL, 
          key: 'HIDDEN' // The server will use the env var if we don't pass it, but let's just use the endpoint
        })
      });
      // Note: The endpoint actually needs the key, but we should probably make it use the env var if not provided
      // Let's just make the endpoint use env vars by default if body is empty
      const data = await res.json();
      if (data.success) {
        setTestResult({ success: true, message: 'Conexão com a Evolution API estabelecida com sucesso!' });
      } else {
        setTestResult({ success: false, message: data.error || 'Falha na conexão.' });
      }
    } catch (err) {
      setTestResult({ success: false, message: 'Erro de rede ao testar conexão.' });
    } finally {
      setIsTestingConnection(false);
    }
  }
  const [instanceName, setInstanceName] = useState<string>('');
  const [isEditingInstance, setIsEditingInstance] = useState(false);
  const [newInstanceName, setNewInstanceName] = useState('');
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [availableInstances, setAvailableInstances] = useState<any[]>([]);
  const [isLoadingInstances, setIsLoadingInstances] = useState(false);
  const isFetchingRef = useRef(false);

  const fetchQrCode = useCallback(async (retry = 0) => {
    if (isFetchingRef.current && retry === 0) return;
    isFetchingRef.current = true;
    setLoadingStep('Gerando QR Code...');
    try {
      console.log(`[WhatsApp Page] Fetching QR Code (attempt ${retry + 1})...`);
      const res = await fetch(`/api/whatsapp/connect?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Accept': 'application/json'
        }
      });
      
      let data: any = {};
      try {
        data = await res.json();
      } catch (jsonErr) {
        console.warn('[WhatsApp Page] Failed to parse JSON response for connect:', jsonErr);
      }

      if (!res.ok) {
        // Retry on transient errors
        if ((res.status === 504 || res.status === 502 || res.status === 500) && retry < 2) {
          console.log(`[WhatsApp Page] Transient error ${res.status} on connect, retrying...`);
          isFetchingRef.current = false;
          setTimeout(() => fetchQrCode(retry + 1), 2000);
          return;
        }

        setError(data.error || data.message || `Erro do servidor (${res.status}) ao gerar QR Code.`);
        setStatus('error');
        return;
      }

      if (data.instanceName) {
        setInstanceName(data.instanceName);
        setNewInstanceName(data.instanceName);
      }

      if (data.status === 'connected') {
        setStatus('connected');
        setQrCode(null);
        setError(null);
      } else if (data.qrcode) {
        setQrCode(data.qrcode);
        setStatus('qr_ready');
        setError(null);
      } else if (data.status === 'pending') {
        setStatus('pending');
        setQrCode(null);
        
        // If pending, retry a few times
        if (retry < 8) {
          setLoadingStep(`Aguardando Evolution API (${retry + 1}/8)...`);
          console.log('[WhatsApp Page] QR Code pending, retrying in 3s...');
          setTimeout(() => fetchQrCode(retry + 1), 3000);
        } else {
          setError(data.message || 'A Evolution API está demorando para responder. Tente resetar a instância.');
          setStatus('error');
        }
      } else {
        setStatus('disconnected');
      }
    } catch (err: any) {
      console.error('[WhatsApp Page] Error fetching QR Code:', err);
      
      if (retry < 2) {
        console.log(`[WhatsApp Page] Network error on connect (attempt ${retry + 1}), retrying...`);
        isFetchingRef.current = false;
        setTimeout(() => fetchQrCode(retry + 1), 2000);
        return;
      }
      
      setError(`Erro de conexão ao gerar QR Code: ${err.message}. Verifique sua internet ou se o servidor está online.`);
      setStatus('error');
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  const fetchStatus = useCallback(async (showLoading = true, retryCount = 0) => {
    if (isFetchingRef.current && retryCount === 0) return;
    if (showLoading) {
      setLoading(true);
      setLoadingStep('Verificando conexão...');
    }
    isFetchingRef.current = true;
    
    // Only clear error if it's not a background poll or if we want to force a fresh start
    if (showLoading) setError(null);

    try {
      console.log(`[WhatsApp Page] Fetching status (attempt ${retryCount + 1})...`);
      // Add cache-busting and origin to ensure it hits the server correctly
      const res = await fetch(`/api/whatsapp/status?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Accept': 'application/json'
        }
      });
      
      let data: any = {};
      try {
        data = await res.json();
      } catch (jsonErr) {
        console.warn('[WhatsApp Page] Failed to parse JSON response:', jsonErr);
      }

      if (!res.ok) {
        // If it's a 504 or 502, it might be a transient proxy error, retry
        if ((res.status === 504 || res.status === 502 || res.status === 500) && retryCount < 2) {
          console.log(`[WhatsApp Page] Transient error ${res.status}, retrying...`);
          isFetchingRef.current = false;
          setTimeout(() => fetchStatus(showLoading, retryCount + 1), 2000);
          return;
        }

        setError(data.error || data.message || `Erro do servidor (${res.status}) ao buscar status.`);
        setStatus('error');
        return;
      }

      if (data.instanceName) {
        setInstanceName(data.instanceName);
        setNewInstanceName(data.instanceName);
      }

      if (data.status === 'connected') {
        setStatus('connected');
        setQrCode(null);
        setError(null);
      } else {
        setStatus('disconnected');
        // If we are disconnected, always try to get a fresh QR code if we don't have one
        // or if we just transitioned to disconnected
        if (!qrCode || data.state === 'not_found' || data.state === 'close') {
          console.log('[WhatsApp Page] Instance disconnected or not found, fetching QR Code...');
          await fetchQrCode();
        }
      }
    } catch (err: any) {
      console.error('[WhatsApp Page] Error fetching status:', err);
      
      // Retry on network error (like "Failed to fetch")
      if (retryCount < 2) {
        console.log(`[WhatsApp Page] Network error (attempt ${retryCount + 1}), retrying in 2s...`);
        isFetchingRef.current = false;
        setTimeout(() => fetchStatus(showLoading, retryCount + 1), 2000);
        return;
      }

      setError(`Erro de conexão ao buscar status: ${err.message}. Verifique sua internet ou se o servidor está online.`);
      setStatus('error');
    } finally {
      isFetchingRef.current = false;
      if (showLoading) setLoading(false);
    }
  }, [qrCode, fetchQrCode]);

  const fetchAvailableInstances = async () => {
    setIsLoadingInstances(true);
    try {
      const res = await fetch('/api/whatsapp/list-instances');
      const data = await res.json();
      if (Array.isArray(data)) {
        setAvailableInstances(data);
      } else if (data.instances && Array.isArray(data.instances)) {
        setAvailableInstances(data.instances);
      }
    } catch (err) {
      console.error('Error fetching instances:', err);
    } finally {
      setIsLoadingInstances(false);
    }
  };

  async function handleUpdateInstanceName() {
    if (!newInstanceName.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/whatsapp/instance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instanceName: newInstanceName.trim() })
      });
      if (res.ok) {
        setInstanceName(newInstanceName.trim());
        setIsEditingInstance(false);
        fetchStatus();
      } else {
        const data = await res.json();
        setError(data.error || 'Erro ao atualizar nome da instância.');
      }
    } catch (err) {
      setError('Erro de conexão.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchStatus();
    
    // Poll status every 15 seconds if not connected
    const interval = setInterval(() => {
      if (status !== 'connected') {
        fetchStatus(false);
      }
    }, 15000);
    
    return () => clearInterval(interval);
  }, [status, fetchStatus]);

  async function handleLogout() {
    showAlert(
      'Desconectar Dispositivo',
      'Isso irá desconectar sua conta do WhatsApp atual desta instância. Você poderá conectar outra conta em seguida. Deseja continuar?',
      'confirm',
      async () => {
        setIsLoggingOut(true);
        setError(null);
        try {
          const res = await fetch('/api/whatsapp/instance', { 
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'logout' })
          });
          if (res.ok) {
            setStatus('loading');
            setQrCode(null);
            setLoadingStep('Desconectando...');
            setTimeout(() => fetchStatus(true), 2000);
          } else {
            const data = await res.json();
            setError(data.error || 'Erro ao desconectar dispositivo.');
          }
        } catch (err) {
          setError('Erro de conexão ao desconectar.');
        } finally {
          setIsLoggingOut(false);
        }
      },
      'Desconectar',
      'Cancelar'
    );
  }

  async function handleResetInstance() {
    showAlert(
      'Resetar Instância',
      'Isso irá deletar e recriar sua instância na Evolution API. Deseja continuar?',
      'warning',
      async () => {
        setIsResetting(true);
        setError(null);
        try {
          const res = await fetch('/api/whatsapp/instance', { method: 'DELETE' });
          if (res.ok) {
            setStatus('loading');
            setQrCode(null);
            setLoadingStep('Recriando instância...');
            // Wait a bit for the server to process the deletion
            setTimeout(() => fetchStatus(true), 2000);
          } else {
            const data = await res.json();
            setError(data.error || 'Erro ao resetar instância.');
          }
        } catch (err) {
          setError('Erro de conexão ao resetar.');
        } finally {
          setIsResetting(false);
        }
      },
      'Resetar',
      'Cancelar'
    );
  }

  const isConnected = status === 'connected';

  return (
    <div className="space-y-10">
      <div className="relative">
        <div className="absolute -left-10 -top-10 w-40 h-40 bg-primary/10 blur-[100px] rounded-full"></div>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-black tracking-tight flex items-center gap-3">
              <Smartphone className="text-primary" size={32} />
              Conexão WhatsApp
            </h2>
            <p className="text-muted-foreground text-sm font-medium mt-1">Sincronize seu dispositivo para automação de mensagens.</p>
          </div>
          <button 
            onClick={() => fetchStatus()}
            disabled={loading}
            className="p-3 bg-muted text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-2xl transition-all disabled:opacity-50 border border-border"
          >
            <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2 space-y-8">
          {/* Status Card */}
          <div className="bg-card p-6 sm:p-10 rounded-[2.5rem] border border-border shadow-2xl space-y-8 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
              <Zap size={120} strokeWidth={1} />
            </div>
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
              <div className="flex items-center gap-6">
                <div className={`w-16 h-16 rounded-3xl flex items-center justify-center border transition-all duration-500 ${isConnected ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border'}`}>
                  <Smartphone size={32} strokeWidth={2.5} />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-xl">Status da Instância</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Identificador: </p>
                    {isEditingInstance ? (
                      <div className="flex flex-col gap-2 w-full max-w-xs">
                        <div className="flex items-center gap-2">
                          <input 
                            type="text"
                            value={newInstanceName}
                            onChange={(e) => setNewInstanceName(e.target.value)}
                            placeholder="Nome da instância"
                            className="flex-1 text-xs font-mono font-bold text-primary border border-border rounded-xl px-3 py-1.5 focus:outline-none bg-background focus:border-primary/50"
                          />
                          <button onClick={handleUpdateInstanceName} className="text-[10px] bg-primary text-primary-foreground px-3 py-1.5 rounded-xl font-black uppercase tracking-widest hover:opacity-90 transition-colors">Salvar</button>
                          <button onClick={() => setIsEditingInstance(false)} className="text-[10px] text-muted-foreground font-black hover:text-foreground transition-colors uppercase tracking-widest">X</button>
                        </div>
                        
                        <div className="mt-1">
                          <button 
                            onClick={fetchAvailableInstances}
                            className="text-[10px] text-primary hover:text-primary/80 flex items-center gap-2 font-black uppercase tracking-widest"
                          >
                            {isLoadingInstances ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                            Listar instâncias no servidor
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-black text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10 text-sm">
                          {instanceName || (loading ? 'Detectando...' : 'Não definida')}
                        </span>
                        <button 
                          onClick={() => {
                            setNewInstanceName(instanceName);
                            setIsEditingInstance(true);
                          }}
                          className="text-[10px] text-muted-foreground hover:text-primary font-black uppercase tracking-widest transition-colors"
                        >
                          Alterar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className={`flex items-center gap-3 px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all duration-500 ${isConnected ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-destructive/10 text-destructive border-destructive/20'}`}>
                <div className={`w-2 h-2 rounded-full animate-pulse ${isConnected ? 'bg-emerald-500' : 'bg-destructive'}`}></div>
                {isConnected ? 'Conectado' : 'Desconectado'}
              </div>
            </div>

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-destructive/5 border border-destructive/20 p-6 rounded-[2rem] flex flex-col gap-4 text-destructive text-sm font-medium"
              >
                <div className="flex items-center gap-4">
                  <AlertCircle size={24} />
                  <div className="flex flex-col gap-1">
                    <p className="font-bold">{error}</p>
                    <p className="text-[10px] opacity-60 uppercase font-black tracking-widest">
                      Verifique as variáveis de ambiente e a disponibilidade da Evolution API.
                    </p>
                  </div>
                </div>
                <div className="flex gap-4 mt-2">
                  <button 
                    onClick={() => window.location.reload()}
                    className="text-[10px] font-black uppercase tracking-widest bg-muted px-4 py-2 rounded-xl hover:bg-muted/80 transition-colors flex items-center gap-2"
                  >
                    <RefreshCw size={12} />
                    Recarregar
                  </button>
                  <button 
                    onClick={handleTestConnection}
                    disabled={isTestingConnection}
                    className="text-[10px] font-black uppercase tracking-widest bg-primary/10 text-primary border border-primary/20 px-4 py-2 rounded-xl hover:bg-primary/20 transition-colors flex items-center gap-2"
                  >
                    {isTestingConnection ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                    Testar API
                  </button>
                </div>
              </motion.div>
            )}

            <div className="pt-8 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
              <div className="space-y-1">
                <p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest">Sincronização</p>
                <p className="text-sm text-foreground font-black tabular-nums">{new Date().toLocaleTimeString('pt-BR')}</p>
              </div>
              {isConnected && (
                <button 
                  disabled={isLoggingOut || isResetting}
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-3 px-6 py-3 bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive hover:text-destructive-foreground rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 disabled:opacity-50"
                >
                  {isLoggingOut ? <Loader2 size={18} className="animate-spin" /> : <LogOut size={18} />}
                  Desconectar Dispositivo
                </button>
              )}
              {!isConnected && (
                <button 
                  disabled={isResetting}
                  onClick={handleResetInstance}
                  className="flex items-center justify-center gap-3 px-6 py-3 bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-primary-foreground rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 disabled:opacity-50"
                >
                  {isResetting ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
                  Resetar Instância
                </button>
              )}
            </div>
          </div>

          {/* Instructions Card */}
          <div className="bg-primary text-primary-foreground p-6 sm:p-10 rounded-[2.5rem] shadow-2xl shadow-primary/10 space-y-8 relative overflow-hidden group">
            <div className="absolute -right-20 -bottom-20 w-80 h-80 bg-white/10 blur-[100px] rounded-full group-hover:scale-110 transition-transform duration-700"></div>
            <div className="flex items-center gap-4 relative z-10">
              <Zap size={28} className="text-primary-foreground/80 animate-pulse" fill="currentColor" />
              <h3 className="text-2xl font-black tracking-tight">Protocolo de Conexão</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative z-10">
              {[
                { step: '01', text: 'Abra o WhatsApp no seu celular' },
                { step: '02', text: 'Vá em Configurações > Aparelhos Conectados' },
                { step: '03', text: 'Escaneie o QR Code ao lado' },
              ].map((item) => (
                <div key={item.step} className="space-y-3 p-4 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-sm">
                  <span className="text-4xl font-black text-white/20 block">{item.step}</span>
                  <p className="text-sm font-bold leading-relaxed text-primary-foreground/90">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* QR Code Card */}
        <div className="bg-card p-6 sm:p-10 rounded-[2.5rem] border border-border shadow-2xl flex flex-col items-center justify-center text-center space-y-8 min-h-[500px] relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.02] to-transparent pointer-events-none"></div>
          
          <AnimatePresence mode="wait">
            {isConnected ? (
              <motion.div 
                key="connected"
                initial={{ opacity: 0, scale: 0.9, rotate: -5 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                className="space-y-6 relative z-10"
              >
                <div className="w-32 h-32 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-2xl shadow-emerald-500/10">
                  <CheckCircle2 size={64} strokeWidth={1.5} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-foreground tracking-tight">Sistema Online</h3>
                  <p className="text-sm text-muted-foreground max-w-[220px] mx-auto font-medium">Seu dispositivo está sincronizado e pronto para transmissões.</p>
                </div>
              </motion.div>
            ) : qrCode ? (
              <motion.div 
                key="qrcode"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-8 relative z-10"
              >
                <div className="p-6 bg-white rounded-[2.5rem] shadow-2xl inline-block relative w-64 h-64 sm:w-72 sm:h-72 group-hover:scale-105 transition-transform duration-500">
                  <Image 
                    src={qrCode} 
                    alt="WhatsApp QR Code" 
                    fill
                    className="rounded-2xl object-contain p-2"
                  />
                  <div className="absolute inset-0 border-8 border-primary/10 rounded-[2.5rem] pointer-events-none"></div>
                </div>
                <div className="space-y-3">
                  <h3 className="text-xl font-black text-foreground flex items-center justify-center gap-3 tracking-tight">
                    <QrCode size={24} className="text-primary" />
                    Escaneie o Código
                  </h3>
                  <p className="text-[10px] text-muted-foreground font-black uppercase tracking-[0.2em] animate-pulse">Atualização em tempo real</p>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6 relative z-10"
              >
                <div className="relative">
                  <Loader2 size={64} className="animate-spin text-primary mx-auto" strokeWidth={1.5} />
                  <div className="absolute inset-0 blur-2xl bg-primary/20 rounded-full"></div>
                </div>
                <div className="space-y-2">
                  <p className="text-sm text-foreground font-black uppercase tracking-widest">{loadingStep}</p>
                  {status === 'pending' && <p className="text-[10px] text-muted-foreground font-bold">Evolution API processando sinal...</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!isConnected && !qrCode && !loading && (
            <button 
              onClick={() => fetchQrCode()}
              className="relative z-10 bg-primary text-primary-foreground px-10 py-4 rounded-2xl font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-2xl shadow-primary/20 group/btn overflow-hidden"
            >
              <span className="relative z-10">Gerar QR Code</span>
              <div className="absolute inset-0 bg-gradient-to-r from-primary/80 to-primary opacity-0 group-hover/btn:opacity-100 transition-opacity"></div>
            </button>
          )}
        </div>
      </div>
      {/* Modal de Alerta/Confirmação Genérico */}
      <Modal
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
        title={alertConfig.title}
        type={alertConfig.type}
        showConfirm={!!alertConfig.onConfirm}
        showCancel={alertConfig.type === 'confirm' || alertConfig.type === 'warning'}
        onConfirm={() => {
          if (alertConfig.onConfirm) alertConfig.onConfirm();
          setAlertConfig(prev => ({ ...prev, isOpen: false }));
        }}
        confirmText={alertConfig.confirmText}
        cancelText={alertConfig.cancelText}
      >
        {alertConfig.message}
      </Modal>
    </div>
  );
}
