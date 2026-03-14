import { SupabaseClient } from '@supabase/supabase-js';

export async function getWhatsAppInstance(supabase: SupabaseClient, accountId: string) {
  const { data: instance } = await supabase
    .from('whatsapp_instances')
    .select('*')
    .eq('account_id', accountId)
    .single();

  if (!instance) {
    // Force the instance name to 'whatsapp' as requested by the user
    return 'whatsapp';
  }

  return instance.instance_name;
}

export async function getAccountWhatsAppInstance(accountId: string) {
  // This is a legacy function, we should probably use the one above
  // but keeping it for compatibility if needed elsewhere
  const { createClient } = await import('./server');
  const supabase = await createClient();
  
  const { data: instance } = await supabase
    .from('whatsapp_instances')
    .select('*')
    .eq('account_id', accountId)
    .single();

  if (!instance) {
    const defaultName = `inst-${accountId.substring(0, 8)}`;
    return { instanceName: defaultName, status: 'not_created' };
  }

  return instance;
}
