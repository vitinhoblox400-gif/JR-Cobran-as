import { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './admin';

export async function getAccount(supabase: SupabaseClient) {
  let userResponse;
  try {
    userResponse = await supabase.auth.getUser();
  } catch (e) {
    console.error('[getAccount] getUser threw error:', e);
    userResponse = { data: { user: null }, error: e };
  }
  
  let user = userResponse.data?.user;
  
  // Fallback to getSession if getUser fails
  if (!user) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      user = session?.user || null;
    } catch (e) {
      console.error('[getAccount] getSession threw error:', e);
    }
  }
  
  // If still no user, return a default account (the first one found)
  if (!user) {
    console.log('[getAccount] No user found, fetching default account...');
    const { data: accounts, error: accError } = await supabaseAdmin
      .from('accounts')
      .select('*')
      .limit(1);
    
    if (accError || !accounts || accounts.length === 0) {
      console.error('[getAccount] No accounts found in database:', accError);
      return { 
        user: null, 
        account: null, 
        accountId: null, 
        error: 'Nenhuma conta configurada no sistema.' 
      };
    }

    return {
      user: null,
      accountId: accounts[0].id,
      account: accounts[0]
    };
  }

  const { data: profile, error: profileFetchError } = await supabase
    .from('profiles')
    .select('account_id, accounts(*)')
    .eq('id', user.id)
    .single();

  if (profileFetchError && profileFetchError.code !== 'PGRST116') {
    console.error('[getAccount] Error fetching profile:', profileFetchError);
    return { user, account: null, accountId: null, error: `Profile fetch error: ${profileFetchError.message}` };
  }

  if (!profile) {
    // If profile is missing, create a default account and profile for this user
    console.log(`[getAccount] Profile missing for user ${user.id}, creating default...`);
    
    // 1. Create account using admin client to bypass RLS
    const slug = `conta-${Math.random().toString(36).substring(2, 10)}`;
    const { data: newAccount, error: accError } = await supabaseAdmin
      .from('accounts')
      .insert({ 
        name: 'Minha Empresa',
        slug: slug
      })
      .select()
      .single();
      
    if (accError) {
      console.error('[getAccount] Error creating default account:', accError);
      return { user, account: null, accountId: null, error: `Erro ao criar conta: ${accError.message}` };
    }
    
    // 2. Create profile using admin client
    const { data: newProfile, error: profError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: user.id,
        account_id: newAccount.id,
        full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Usuário',
        email: user.email
      })
      .select('account_id, accounts(*)')
      .single();
      
    if (profError) {
      console.error('[getAccount] Error creating default profile:', profError);
      return { 
        user, 
        account: newAccount, 
        accountId: newAccount.id, 
        error: `Erro ao criar perfil: ${profError.message}` 
      };
    }
    
    const account = Array.isArray(newProfile.accounts) ? newProfile.accounts[0] : newProfile.accounts;
    return {
      user,
      accountId: newProfile.account_id,
      account: account
    };
  }

  const account = Array.isArray(profile.accounts) ? profile.accounts[0] : profile.accounts;

  return {
    user,
    accountId: profile.account_id,
    account: account
  };
}
