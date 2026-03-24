'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  type?: 'info' | 'success' | 'warning' | 'error' | 'confirm';
  onConfirm?: () => void;
  confirmText?: string;
  cancelText?: string;
  showConfirm?: boolean;
  showCancel?: boolean;
  loading?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  type = 'info',
  onConfirm,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  showConfirm = false,
  showCancel = false,
  loading = false,
}: ModalProps) {
  const getIcon = () => {
    switch (type) {
      case 'success': return <CheckCircle2 className="text-emerald-500" size={24} />;
      case 'warning': return <AlertTriangle className="text-amber-500" size={24} />;
      case 'error': return <AlertCircle className="text-rose-500" size={24} />;
      case 'confirm': return <Info className="text-indigo-500" size={24} />;
      default: return <Info className="text-blue-500" size={24} />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-md bg-[#12161F] border border-white/10 rounded-[2rem] shadow-2xl overflow-hidden backdrop-blur-2xl"
          >
            <div className="p-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10">
                    {getIcon()}
                  </div>
                  <h3 className="text-xl font-bold text-white tracking-tight">{title}</h3>
                </div>
                <button
                  onClick={onClose}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-all"
                >
                  <X size={18} />
                </button>
              </div>
              
              <div className="text-slate-400 text-sm leading-relaxed mb-8 font-medium">
                {children}
              </div>

              <div className="flex items-center justify-end gap-4">
                {showCancel && (
                  <button
                    onClick={onClose}
                    disabled={loading}
                    className="px-6 py-2.5 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-all disabled:opacity-50"
                  >
                    {cancelText}
                  </button>
                )}
                {showConfirm && (
                  <button
                    onClick={onConfirm}
                    disabled={loading}
                    className={`px-8 py-2.5 text-xs font-black uppercase tracking-widest text-white rounded-xl transition-all shadow-lg disabled:opacity-50 flex items-center gap-2 ${
                      type === 'error' ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/20' :
                      type === 'warning' ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20' :
                      'bg-indigo-500 hover:bg-indigo-600 shadow-indigo-500/20'
                    }`}
                  >
                    {loading && <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                    {confirmText}
                  </button>
                )}
                {!showConfirm && !showCancel && (
                  <button
                    onClick={onClose}
                    className="px-8 py-2.5 text-xs font-black uppercase tracking-widest text-white bg-indigo-500 hover:bg-indigo-600 rounded-xl transition-all shadow-lg shadow-indigo-500/20"
                  >
                    Entendido
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
