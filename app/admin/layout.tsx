'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  Smartphone,
  CheckCircle,
  FileText, 
  History,
  Shield,
  Search,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
  MessageSquare,
  Cpu,
  Key,
  LogOut,
  Menu,
  X,
  CreditCard,
  Settings,
  Lock,
  UserCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from 'next-themes';
import { createClient } from '@/lib/supabase/client';

const operationMenuItems = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'Clientes', href: '/admin/customers', icon: Users },
  { name: 'Cobranças', href: '/admin/invoices', icon: FileText },
  { name: 'Templates', href: '/admin/templates', icon: MessageSquare },
  { name: 'WhatsApp', href: '/admin/whatsapp', icon: Smartphone },
  { name: 'Logs', href: '/admin/logs', icon: History },
];


const SidebarContent = ({ 
  pathname, 
  setIsSidebarOpen, 
  userName,
  isRepresentative
}: { 
  pathname: string; 
  setIsSidebarOpen: (open: boolean) => void;
  userName: string;
  isRepresentative: boolean;
}) => {
  const [isSettingsExpanded, setIsSettingsExpanded] = useState(pathname.includes('settings'));

  return (
    <div className="flex flex-col h-full text-slate-300">
      {/* Sidebar Header / Brand - Styled as JR COBRANÇAS */}
      <div className="p-6 border-b border-white/5 bg-[#091124]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-cyan-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
            <Shield size={22} className="stroke-[2.5]" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black text-white tracking-wider uppercase leading-none">JR COBRANÇAS</span>
            <span className="text-[9px] uppercase tracking-[0.2em] text-cyan-400 font-bold mt-1">Genuíno & Seguro</span>
          </div>
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 px-4 py-6 space-y-6 overflow-y-auto custom-scrollbar bg-[#091124]">
        {/* OPERAÇÃO GROUP */}
        <div className="space-y-2">
          <span className="px-4 text-[10px] font-bold text-slate-550 tracking-widest uppercase block text-slate-500">
            OPERAÇÃO
          </span>
          <div className="space-y-1">
            {operationMenuItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setIsSidebarOpen(false)}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group ${
                    isActive 
                      ? 'bg-blue-600/15 text-white font-semibold border-l-4 border-blue-500 shadow-inner' 
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <item.icon 
                      className={`w-4.5 h-4.5 transition-colors duration-200 ${
                        isActive ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-300'
                      }`} 
                    />
                    <span className="text-sm tracking-wide">{item.name}</span>
                  </div>
                  {isActive && (
                    <ChevronRight size={14} className="text-blue-400" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        {/* CONTA GROUP */}
        <div className="space-y-2">
          <span className="px-4 text-[10px] font-bold text-slate-550 tracking-widest uppercase block text-slate-500">
            CONTA
          </span>
          <div className="space-y-1">
            {/* Configurações (Collapsible Main Row) */}
            <button
              onClick={() => setIsSettingsExpanded(!isSettingsExpanded)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group text-slate-400 hover:text-white hover:bg-white/5`}
            >
              <div className="flex items-center gap-3">
                <Settings className="w-4.5 h-4.5 text-slate-500 group-hover:text-slate-300" />
                <span className="text-sm tracking-wide">Configurações</span>
              </div>
              <div>
                {isSettingsExpanded ? (
                  <ChevronDown size={14} className="text-slate-400" />
                ) : (
                  <ChevronRight size={14} className="text-slate-400" />
                )}
              </div>
            </button>

            {/* Collapsed Menu Items */}
            <AnimatePresence initial={false}>
              {isSettingsExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden pl-4 space-y-1 border-l border-white/5 ml-6 mt-1"
                >
                  {/* Alterar Senha Submenu Link */}
                  <Link
                    href="/admin/settings?tab=password"
                    onClick={() => setIsSidebarOpen(false)}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                      pathname === '/admin/settings' && typeof window !== 'undefined' && window.location.search.includes('tab=password')
                        ? 'text-white bg-blue-600/10 font-bold'
                        : 'text-slate-450 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Lock size={12} className="text-blue-400 shrink-0" />
                    <span>Alterar senha</span>
                  </Link>

                  {/* Representante Submenu Link */}
                  <Link
                    href="/admin/settings?tab=representatives"
                    onClick={() => setIsSidebarOpen(false)}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                      pathname === '/admin/settings' && typeof window !== 'undefined' && window.location.search.includes('tab=representatives')
                        ? 'text-white bg-blue-600/10 font-bold'
                        : 'text-slate-450 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <UserCheck size={12} className="text-blue-400 shrink-0" />
                    <span>Representante</span>
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </nav>

      {/* Sidebar Footer */}
      <div className="p-6 border-t border-white/5 bg-[#060c1b] space-y-4">
        <div className="flex items-center gap-3 px-4">
          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-white uppercase shrink-0">
            {userName.slice(0, 2)}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-bold text-white truncate leading-none">{userName}</span>
            <span className="text-[10px] text-slate-500 font-medium truncate mt-1">
              {isRepresentative ? 'Representante' : 'Administrador'}
            </span>
          </div>
        </div>

        <button
          onClick={async () => {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('rep_session');
            }
            const supabase = createClient();
            await supabase.auth.signOut();
            window.location.href = '/';
          }}
          className="w-full flex items-center gap-3 px-4 py-2.5 text-slate-400 hover:text-red-400 hover:bg-red-500/5 rounded-lg transition-all duration-200 group text-xs font-semibold bg-transparent border-none text-left cursor-pointer"
        >
          <LogOut size={14} className="group-hover:-translate-x-0.5 transition-transform" />
          <span>Sair do Painel</span>
        </button>
      </div>
    </div>
  );
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [userName, setUserName] = useState(() => {
    if (typeof window !== 'undefined') {
      const repSessionStr = localStorage.getItem('rep_session');
      if (repSessionStr) {
        try {
          const rep = JSON.parse(repSessionStr);
          return rep.name || rep.email.split('@')[0];
        } catch (e) {}
      }
    }
    return 'jrsistema20';
  });
  const [isRepresentative, setIsRepresentative] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('rep_session') !== null;
    }
    return false;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const { theme, setTheme } = useTheme();

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  useEffect(() => {
    // Determine logged-in user name or representative if needed
    const repSessionStr = typeof window !== 'undefined' ? localStorage.getItem('rep_session') : null;
    if (!repSessionStr) {
      const supabase = createClient();
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user?.email) {
          const prefix = session.user.email.split('@')[0];
          setUserName(prefix);
          setIsRepresentative(false);
        }
      });
    }

    // Background cron runner
    const runCron = () => {
      fetch('/cron-run?manual=true').catch(() => {});
    };
    runCron();
    const interval = setInterval(runCron, 1000 * 60); // every 1 min
    return () => clearInterval(interval);
  }, [pathname]); // Refresh user representation when navigating

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-[#02050e] text-foreground font-sans overflow-hidden">
      
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#091124] border-r border-white/5 flex-col relative z-20 shadow-xl">
        <SidebarContent pathname={pathname} setIsSidebarOpen={setIsSidebarOpen} userName={userName} isRepresentative={isRepresentative} />
      </aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={toggleSidebar}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-64 bg-[#091124] border-r border-white/5 flex-col z-50 lg:hidden flex shadow-2xl"
            >
              <SidebarContent pathname={pathname} setIsSidebarOpen={setIsSidebarOpen} userName={userName} isRepresentative={isRepresentative} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Global Navbar / Header */}
        <header className="h-16 flex items-center justify-between px-6 bg-white dark:bg-[#080d1a] border-b border-slate-100 dark:border-white/5 z-30 shadow-sm transition-colors duration-200">
          
          {/* Left Corner / Mobile Toggle & Search Bar */}
          <div className="flex items-center gap-4 flex-1 max-w-lg">
            <button 
              onClick={toggleSidebar}
              className="lg:hidden p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-foreground hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            >
              <Menu size={20} />
            </button>

            {/* Custom Styled Search Bar as requested in Screenshot: Rounded input left, action button with search icon right */}
            <div className="relative flex items-center w-full max-w-sm group">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar no painel..."
                className="w-full bg-slate-50 dark:bg-[#0c1224] text-xs font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-600 border border-slate-200 dark:border-white/5 rounded-l-lg py-2 pl-4 pr-10 focus:outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors"
              />
              <button className="bg-[#1e40af] hover:bg-blue-800 text-white rounded-r-lg px-3 py-2 flex items-center justify-center transition-colors">
                <Search size={14} className="stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Right Corner / Actions & Profile Info */}
          <div className="flex items-center gap-4">
            
            {/* Custom Theme toggle styled as "Tema Clássico" button */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0c1224] hover:bg-slate-100 dark:hover:bg-[#121a30] transition-all cursor-pointer shadow-sm"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block mr-1"></span>
              <span className="hidden sm:inline">Tema Clássico</span>
            </button>

            {/* User Profile Info */}
            <div className="flex items-center gap-3 border-l border-slate-100 dark:border-white/5 pl-4">
              <div className="hidden sm:flex flex-col items-end text-right">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-none">
                  Bem-vindo, {userName}
                </span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-1">
                  Online
                </span>
              </div>
              <div className="w-8 h-8 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs font-black uppercase">
                {userName.slice(0, 1)}
              </div>
            </div>

          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto relative custom-scrollbar bg-slate-50/50 dark:bg-[#02050e] transition-colors duration-200">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-blue-500/5 via-transparent to-transparent pointer-events-none opacity-50"></div>
          
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="p-4 sm:p-6 md:p-8 max-w-[1600px] mx-auto w-full relative z-10"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
