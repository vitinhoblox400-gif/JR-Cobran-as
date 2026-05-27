'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  MessageSquare, 
  Settings, 
  LogOut,
  History,
  Smartphone,
  Menu,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ThemeToggle } from '@/app/components/theme-toggle';

const menuItems = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'Clientes', href: '/admin/customers', icon: Users },
  { name: 'Cobranças', href: '/admin/invoices', icon: FileText },
  { name: 'Templates', href: '/admin/templates', icon: MessageSquare },
  { name: 'WhatsApp', href: '/admin/whatsapp', icon: Smartphone },
  { name: 'Logs', href: '/admin/logs', icon: History },
  { name: 'Configuração', href: '/admin/settings', icon: Settings },
];

const SidebarContent = ({ pathname, setIsSidebarOpen }: { pathname: string, setIsSidebarOpen: (open: boolean) => void }) => (
    <>
      <div className="p-8">
        <h1 className="text-xl font-black tracking-tighter flex items-center gap-3 group cursor-default">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform duration-500">
            <FileText size={22} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-lg font-black">JR</span>
            <span className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">Cobranças</span>
          </div>
        </h1>
      </div>

      <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto py-2 custom-scrollbar">
        <div className="px-4 mb-4">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Menu Principal</p>
        </div>
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => setIsSidebarOpen(false)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 relative group ${
                isActive 
                  ? 'bg-primary/10 text-primary font-semibold' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              {isActive && (
                <motion.div 
                  layoutId="active-pill"
                  className="absolute left-0 w-1 h-6 bg-primary rounded-r-full"
                />
              )}
              <item.icon size={20} className={`${isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'} transition-colors`} />
              <span className="text-sm tracking-wide">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-6 border-t border-border bg-muted/30 space-y-4">
        <div className="flex items-center justify-between px-4">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Tema</span>
          <ThemeToggle />
        </div>
        <Link
          href="/"
          className="flex items-center gap-3 px-4 py-3 text-muted-foreground hover:text-destructive hover:bg-destructive/5 rounded-xl transition-all duration-300 group"
        >
          <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
          <span className="text-sm font-medium">Sair do Painel</span>
        </Link>
      </div>
    </>
  );

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  React.useEffect(() => {
    // Ping cron in background every 5 minutes while the panel is left open.
    // This helps circumvent the lack of Vercel crons in preview.
    const runCron = () => {
      fetch('/cron-run?ping=true', { method: 'POST' }).catch(() => {});
    };
    runCron(); // run once on layout mount
    const interval = setInterval(runCron, 1000 * 60); // every 1 min
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex h-screen bg-background text-foreground font-sans selection:bg-primary/30 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 bg-card border-r border-border flex-col relative z-20 shadow-2xl">
        <SidebarContent pathname={pathname} setIsSidebarOpen={setIsSidebarOpen} />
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
              className="fixed inset-y-0 left-0 w-72 bg-card border-r border-border flex-col z-50 lg:hidden flex shadow-2xl"
            >
              <SidebarContent pathname={pathname} setIsSidebarOpen={setIsSidebarOpen} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="lg:hidden h-16 flex items-center justify-between px-6 bg-card border-b border-border z-30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-primary-foreground">
              <FileText size={18} />
            </div>
            <span className="font-black text-sm tracking-tighter">JR Cobranças</span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <button 
              onClick={toggleSidebar}
              className="p-2 rounded-lg bg-muted text-foreground hover:bg-muted/80 transition-all"
            >
              <Menu size={20} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto relative bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent custom-scrollbar">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-[0.03] pointer-events-none dark:opacity-[0.05]"></div>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="p-6 md:p-10 max-w-[1600px] mx-auto w-full"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
