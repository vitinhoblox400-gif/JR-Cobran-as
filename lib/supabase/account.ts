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

  if (!profile) return { user, account: null, accountId: null };

  const account = Array.isArray(profile.accounts) ? profile.accounts[0] : profile.accounts;

  return {
    user,
    accountId: profile.account_id,
    account: account
  };
}
