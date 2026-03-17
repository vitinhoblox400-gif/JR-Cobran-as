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
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-slate-500">Instância: </p>
                    {isEditingInstance ? (
                      <div className="flex flex-col gap-2 w-full max-w-xs">
                        <div className="flex items-center gap-2">
                          <input 
                            type="text"
                            value={newInstanceName}
                            onChange={(e) => setNewInstanceName(e.target.value)}
                            placeholder="Nome da instância"
                            className="flex-1 text-xs font-mono font-bold text-indigo-600 border border-indigo-200 rounded px-2 py-1 focus:outline-none bg-white"
                          />
                          <button onClick={handleUpdateInstanceName} className="text-[10px] bg-emerald-600 text-white px-2 py-1 rounded font-bold hover:bg-emerald-700">Salvar</button>
                          <button onClick={() => setIsEditingInstance(false)} className="text-[10px] text-slate-400 font-bold hover:underline">X</button>
                        </div>
                        
                        <div className="mt-1">
                          <button 
                            onClick={fetchAvailableInstances}
                            className="text-[10px] text-indigo-600 hover:underline flex items-center gap-1"
                          >
                            {isLoadingInstances ? <Loader2 size={10} className="animate-spin" /> : <RefreshCw size={10} />}
                            Listar instâncias no servidor
                          </button>
                          
                          {availableInstances.length > 0 && (
                            <div className="mt-2 border border-slate-100 rounded bg-slate-50 max-h-32 overflow-y-auto">
                              {availableInstances.map((inst: any) => (
                                <button
                                  key={inst.instanceName || inst.name}
                                  onClick={() => {
                                    setNewInstanceName(inst.instanceName || inst.name);
                                  }}
                                  className="w-full text-left px-2 py-1 text-[10px] hover:bg-indigo-50 border-b border-slate-100 last:border-0 flex justify-between items-center"
                                >
                                  <span>{inst.instanceName || inst.name}</span>
                                  <span className={`text-[8px] px-1 rounded ${inst.status === 'open' || inst.connectionStatus === 'open' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                                    {inst.status || inst.connectionStatus || 'unknown'}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-indigo-600">
                          {instanceName || (loading ? 'Carregando...' : 'Não definida')}
                        </span>
                        <button 
                          onClick={() => {
                            setNewInstanceName(instanceName);
                            setIsEditingInstance(true);
                          }}
                          className="text-[10px] text-slate-400 hover:text-indigo-600 font-bold"
                        >
                          Alterar
                        </button>
                      </div>
                    )}
                  </div>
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
              <div className="bg-rose-50 border border-rose-100 p-4 rounded-xl flex flex-col gap-2 text-rose-600 text-sm font-medium">
                <div className="flex items-center gap-3">
                  <AlertCircle size={18} />
                  <div className="flex flex-col gap-1">
                    <p>{error}</p>
                    <p className="text-[10px] opacity-70">
                      Verifique se as variáveis de ambiente do Supabase e Evolution API estão configuradas corretamente.
                    </p>
                  </div>
                </div>
                <div className="flex gap-3 mt-1">
                  <button 
                    onClick={() => window.location.reload()}
                    className="text-xs text-indigo-600 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw size={12} />
                    Recarregar página
                  </button>
                  <button 
                    onClick={handleTestConnection}
                    disabled={isTestingConnection}
                    className="text-xs text-indigo-600 hover:underline flex items-center gap-1"
                  >
                    {isTestingConnection ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                    Testar conexão com o servidor da API
                  </button>
                </div>
              </div>
            )}

            {testResult && (
              <div className={`p-4 rounded-xl text-sm font-medium border ${testResult.success ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-rose-50 border-rose-100 text-rose-600'}`}>
                {testResult.message}
              </div>
            )}

            <div className="pt-4 border-t border-slate-50 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs text-slate-400 uppercase font-bold tracking-wider">Última Verificação</p>
                <p className="text-sm text-slate-600 font-medium">{new Date().toLocaleTimeString('pt-BR')}</p>
              </div>
              {isConnected && (
                <button 
                  disabled={isResetting}
                  onClick={handleResetInstance}
                  className="flex items-center gap-2 px-4 py-2 text-rose-600 hover:bg-rose-50 rounded-xl text-sm font-bold transition-all disabled:opacity-50"
                >
                  {isResetting ? <Loader2 size={18} className="animate-spin" /> : <LogOut size={18} />}
                  Desconectar WhatsApp
                </button>
              )}
              {!isConnected && (
                <button 
                  disabled={isResetting}
                  onClick={handleResetInstance}
                  className="flex items-center gap-2 px-4 py-2 text-indigo-600 hover:bg-indigo-50 rounded-xl text-sm font-bold transition-all disabled:opacity-50"
                >
                  {isResetting ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
                  Resetar Instância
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
                <div className="space-y-1">
                  <p className="text-sm text-slate-500 font-medium">{loadingStep}</p>
                  {status === 'pending' && <p className="text-[10px] text-slate-400">A Evolution API está processando sua requisição...</p>}
                </div>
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
