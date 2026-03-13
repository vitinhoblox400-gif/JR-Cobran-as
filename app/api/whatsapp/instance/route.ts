import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { createClient } from '@/lib/supabase/server';
import { getAccount } from '@/lib/supabase/account';
import { getWhatsAppInstance } from '@/lib/supabase/whatsapp';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;

function normalizeUrl(url: string | undefined) {
  if (!url) return '';
  let normalized = url.trim().replace(/\/+$/, '');
  if (!normalized.startsWith('http')) {
    normalized = 'https://' + normalized;
  }
  return normalized;
}

const baseUrl = normalizeUrl(API_URL);

const headers = {
  apikey: API_KEY,
  'Content-Type': 'application/json',
};

export async function GET() {
  const supabase = await createClient();
  const { account, error: authError } = await getAccount(supabase);
  if (!account) {
    return NextResponse.json({ 
      error: 'Unauthorized', 
      details: authError || 'No account associated with user' 
    }, { status: 401 });
  }

  const accountId = account.id;

  // Get or create instance name for this account
  const instanceName = await getWhatsAppInstance(supabase, accountId);

  if (!baseUrl || !instanceName) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    // Check connection status
    console.log(`[WhatsApp Instance] Checking status for ${instanceName} at ${baseUrl}`);
    const response = await axios.get(`${baseUrl}/instance/connectionState/${instanceName}`, { headers });
    const state = response.data?.instance?.state || response.data?.state;
    const connectionStatus = response.data?.instance?.connectionStatus || response.data?.status;
    
    const isOpen = state === 'open' || connectionStatus === 'open';
    
    // Update database
    await supabase.from('whatsapp_instances').upsert({
      account_id: accountId,
      instance_name: instanceName,
      status: isOpen ? 'connected' : 'disconnected',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'account_id' });

    return NextResponse.json(response.data);
  } catch (error: any) {
    // If instance doesn't exist on Evolution API, it's fine, just return disconnected
    if (error.response?.status === 404) {
      return NextResponse.json({ instance: { state: 'disconnected' } });
    }
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { account, error: authError } = await getAccount(supabase);
  if (!account) {
    return NextResponse.json({ 
      error: 'Unauthorized', 
      details: authError || 'No account associated with user' 
    }, { status: 401 });
  }

  const accountId = account.id;
  const body = await req.json();
  const { action, instanceName: newInstanceName } = body;

  // If we are just updating the instance name in our DB
  if (newInstanceName) {
    const { error } = await supabase.from('whatsapp_instances').upsert({
      account_id: accountId,
      instance_name: newInstanceName,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'account_id' });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, instanceName: newInstanceName });
  }

  // Get or create instance name
  const instanceName = await getWhatsAppInstance(supabase, accountId);

  if (!baseUrl || !instanceName) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    if (action === 'create') {
      const response = await axios.post(`${baseUrl}/instance/create`, {
        instanceName: instanceName,
        token: API_KEY,
        qrcode: true,
      }, { headers });
      
      await supabase.from('whatsapp_instances').upsert({
        account_id: accountId,
        instance_name: instanceName,
        status: 'disconnected',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'account_id' });

      return NextResponse.json(response.data);
    }

    if (action === 'connect') {
      const response = await axios.get(`${baseUrl}/instance/connect/${instanceName}`, { headers });
      return NextResponse.json(response.data);
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}

export async function DELETE() {
  const supabase = await createClient();
  const { account, error: authError } = await getAccount(supabase);
  if (!account) {
    return NextResponse.json({ 
      error: 'Unauthorized', 
      details: authError || 'No account associated with user' 
    }, { status: 401 });
  }

  const accountId = account.id;

  const { data: instance } = await supabase
    .from('whatsapp_instances')
    .select('*')
    .eq('account_id', accountId)
    .single();

  if (!instance) {
    return NextResponse.json({ error: 'Instance not found' }, { status: 404 });
  }

  try {
    const response = await axios.delete(`${baseUrl}/instance/logout/${instance.instance_name}`, { headers });
    
    await supabase.from('whatsapp_instances').update({
      status: 'disconnected',
      updated_at: new Date().toISOString(),
    }).eq('account_id', accountId);

    return NextResponse.json(response.data);
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}
