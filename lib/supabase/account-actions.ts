'use server';

import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './admin';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function getAccountAction(accessToken?: string) {
  // Validate accessToken
  const isValidToken = accessToken && accessToken !== 'undefined' && accessToken !== 'null' && accessToken.includes('.');

  // Create a server-side client
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: isValidToken ? { Authorization: `Bearer ${accessToken}` } : {},
    },
  });

  let user = null;
  if (isValidToken) {
    const { data: { user: authUser } } = await supabase.auth.getUser(accessToken);
    user = authUser;
  }

  // If no user, return a default account (the first one found)
  if (!user) {
    console.log('[getAccountAction] No user found, fetching default account...');
    let { data: accounts, error: accError } = await supabaseAdmin
      .from('accounts')
      .select('*')
      .limit(1);
    
    // If no accounts exist, create a global default one
    if (!accError && (!accounts || accounts.length === 0)) {
      console.log('[getAccountAction] No accounts in database, creating global default...');
      const { data: newAccount, error: createError } = await supabaseAdmin
        .from('accounts')
        .insert({ 
          name: 'Empresa Padrão',
          slug: 'default-' + Math.random().toString(36).substring(2, 7)
        })
        .select()
        .single();
      
      if (!createError && newAccount) {
        accounts = [newAccount];
      } else {
        // Try without slug
        const { data: newAccountNoSlug, error: createErrorNoSlug } = await supabaseAdmin
          .from('accounts')
          .insert({ name: 'Empresa Padrão' })
          .select()
          .single();
          
        if (!createErrorNoSlug && newAccountNoSlug) {
          accounts = [newAccountNoSlug];
        } else {
          accError = createErrorNoSlug || createError;
        }
      }
    }

    if (accError || !accounts || accounts.length === 0) {
      return { error: 'Nenhuma conta configurada no sistema.' };
    }

    return {
      accountId: accounts[0].id,
      account: accounts[0]
    };
  }

  // If user exists, get their profile
  const { data: profile, error: profileFetchError } = await supabase
    .from('profiles')
    .select('account_id, accounts(*)')
    .eq('id', user.id)
    .single();

  if (profileFetchError && profileFetchError.code !== 'PGRST116') {
    return { error: `Erro ao buscar perfil: ${profileFetchError.message}` };
  }

  if (!profile) {
    // Create default account and profile for this user
    const slug = `conta-${Math.random().toString(36).substring(2, 10)}`;
    const { data: newAccount, error: accError } = await supabaseAdmin
      .from('accounts')
      .insert({ name: 'Minha Empresa', slug })
      .select()
      .single();
      
    if (accError) {
      return { error: `Erro ao criar conta: ${accError.message}` };
    }
    
    const { data: newProfile, error: profError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: user.id,
        account_id: newAccount.id,
        full_name: (typeof user.email === 'string' && user.email.includes('@') ? user.email.split('@')[0] : 'Usuário'),
        email: user.email
      })
      .select('account_id, accounts(*)')
      .single();
      
    if (profError) {
      return { accountId: newAccount.id, account: newAccount };
    }
    
    const account = Array.isArray(newProfile.accounts) ? newProfile.accounts[0] : newProfile.accounts;
    return {
      accountId: newProfile.account_id,
      account: account
    };
  }

  const account = Array.isArray(profile.accounts) ? profile.accounts[0] : profile.accounts;
  return {
    accountId: profile.account_id,
    account: account
  };
}
