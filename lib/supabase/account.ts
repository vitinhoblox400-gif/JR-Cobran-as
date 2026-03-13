import { SupabaseClient } from '@supabase/supabase-js';

export async function getAccount(supabase: SupabaseClient) {
  let userResponse;
  try {
    userResponse = await supabase.auth.getUser();
  } catch (e) {
    console.error('[getAccount] getUser threw error:', e);
    userResponse = { data: { user: null }, error: e };
  }
  
  let user = userResponse.data?.user;
  let userError = userResponse.error;
  
  // Fallback to getSession if getUser fails
  if (!user) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      user = session?.user || null;
    } catch (e) {
      console.error('[getAccount] getSession threw error:', e);
    }
  }
  
  if (!user) {
    console.error('[getAccount] No user found. Error:', userError);
    return { 
      user: null, 
      account: null, 
      accountId: null, 
      error: 'Sessão não encontrada. Por favor, faça login novamente.' 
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
    
    // 1. Create account
    const slug = `conta-${Math.random().toString(36).substring(2, 10)}`;
    const { data: newAccount, error: accError } = await supabase
      .from('accounts')
      .insert({ 
        name: 'Minha Empresa',
        slug: slug
      })
      .select()
      .single();
      
    if (accError) {
      console.error('[getAccount] Error creating default account:', accError);
      return { user, account: null, accountId: null, error: 'Failed to create default account' };
    }
    
    // 2. Create profile
    const { data: newProfile, error: profError } = await supabase
      .from('profiles')
      .insert({
        id: user.id,
        account_id: newAccount.id,
        full_name: user.user_metadata?.full_name || 'Usuário',
        email: user.email
      })
      .select('account_id, accounts(*)')
      .single();
      
    if (profError) {
      console.error('[getAccount] Error creating default profile:', profError);
      // Return the user and account even if profile creation failed, so the UI can still function
      return { 
        user, 
        account: newAccount, 
        accountId: newAccount.id, 
        error: `Aviso: Perfil criado parcialmente. Detalhes: ${profError.message}` 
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
