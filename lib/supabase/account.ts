import { SupabaseClient } from '@supabase/supabase-js';

export async function getAccount(supabaseClient?: SupabaseClient) {
  let supabase = supabaseClient;
  if (!supabase) {
    const { createClient } = await import('./server');
    supabase = await createClient();
  }
  
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) return { user: null, account: null, accountId: null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('account_id, accounts(*)')
    .eq('id', user.id)
    .single();

  if (!profile) {
    // If profile is missing, create a default account and profile for this user
    console.log(`[getAccount] Profile missing for user ${user.id}, creating default...`);
    
    // 1. Create account
    const { data: newAccount, error: accError } = await supabase
      .from('accounts')
      .insert({ name: 'Minha Empresa' })
      .select()
      .single();
      
    if (accError) {
      console.error('[getAccount] Error creating default account:', accError);
      return { user, account: null, accountId: null };
    }
    
    // 2. Create profile
    const { data: newProfile, error: profError } = await supabase
      .from('profiles')
      .insert({
        id: user.id,
        account_id: newAccount.id,
        full_name: user.user_metadata?.full_name || 'Usuário'
      })
      .select('account_id, accounts(*)')
      .single();
      
    if (profError) {
      console.error('[getAccount] Error creating default profile:', profError);
      return { user, account: null, accountId: null };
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
