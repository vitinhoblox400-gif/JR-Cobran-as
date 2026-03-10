import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { getAccount } from '@/lib/supabase/account';
import { createClient } from '@/lib/supabase/server';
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

  // Get or create instance name
  const instanceName = await getWhatsAppInstance(supabase, accountId);

  if (!baseUrl || !instanceName || !API_KEY) {
    return NextResponse.json({ 
      error: 'Configurações da Evolution API ausentes ou inválidas.',
      details: { baseUrl, instanceName, hasApiKey: !!API_KEY }
    }, { status: 500 });
  }

  try {
    const url = `${baseUrl}/instance/connectionState/${instanceName}`;
    const response = await axios.get(url, { headers });
    
    const state = response.data?.instance?.state || response.data?.state;
    const connectionStatus = response.data?.instance?.connectionStatus || response.data?.status;
    
    // Update database status
    await supabase.from('whatsapp_instances').upsert({
      account_id: accountId,
      instance_name: instanceName,
      status: (state === 'open' || connectionStatus === 'open') ? 'connected' : 'disconnected',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'account_id' });

    return NextResponse.json({ 
      status: (state === 'open' || connectionStatus === 'open') ? 'connected' : 'disconnected',
      state: state || connectionStatus,
      raw: response.data
    });
  } catch (error: any) {
    console.error('[WhatsApp Status] Error:', error.response?.data || error.message);
    if (error.response?.status === 404) {
      return NextResponse.json({ 
        status: 'disconnected',
        state: 'not_found',
        error: 'Instância não encontrada na Evolution API.'
      });
    }

    return NextResponse.json({ 
      status: 'error',
      error: 'Erro ao conectar com a Evolution API.',
      details: error.response?.data || error.message 
    }, { status: 500 });
  }
}
