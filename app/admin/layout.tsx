'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  MessageSquare, 
  LogOut,
  History,
  Smartphone,
  User,
  AlertCircle
} from 'lucide-react';
import { motion } from 'motion/react';
import { createClient } from '@/lib/supabase/client';
import { getAccount } from '@/lib/supabase/account';

const menuItems = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'Clientes', href: '/admin/customers', icon: Users },
  { name: 'Cobranças', href: '/admin/invoices', icon: FileText },
  { name: 'Templates', href: '/admin/templates', icon: MessageSquare },
  { name: 'WhatsApp', href: '/admin/whatsapp', icon: Smartphone },
  { name: 'Logs', href: '/admin/logs', icon: History },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [account, setAccount] = useState<any>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      try {
        const { user: authedUser, account: userAccount, error: authError } = await getAccount(supabase);
        
        if (authError) {
          console.error('Auth error in layout:', authError);
          setError(authError);
        }

        if (authedUser) {
          setUser(authedUser);
          if (userAccount) {
            setAccount(userAccount);
          }
        } else {
          router.push('/login');
        }
      } catch (err) {
        console.error('Unexpected error in layout:', err);
        setError('Erro inesperado ao carregar sessão.');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [supabase, router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col">
        <div className="p-6">
          <h1 className="text-xl font-bold text-indigo-600 flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
                <FileText size={20} />
              </div>
              SaaS Billing
            </div>
            {account && (
              <span className="text-xs font-medium text-slate-400 truncate px-1">
                {account.name}
              </span>
            )}
            {error && (
              <span className="text-[10px] font-medium text-red-500 px-1 leading-tight">
                {error}
              </span>
            )}
          </h1>
        </div>

        <nav className="flex-1 px-4 space-y-1">
          {menuItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                  isActive 
                    ? 'bg-indigo-50 text-indigo-600 font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <item.icon size={20} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          {user && (
            <div className="px-4 py-2 flex items-center gap-3 text-slate-600">
              <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center">
                <User size={16} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{user.email}</p>
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 text-slate-600 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all"
          >
            <LogOut size={20} />
            Sair
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {error && (
          <div className="mx-8 mt-8 p-4 bg-amber-50 border border-amber-100 rounded-xl text-amber-700 text-sm flex items-center gap-3">
            <AlertCircle size={18} />
            <p>{error}</p>
          </div>
        )}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="p-8"
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}
