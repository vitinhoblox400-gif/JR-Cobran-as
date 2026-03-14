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
  if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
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
  try {
    const supabase = await createClient();
    const { account, error: authError } = await getAccount(supabase);
    
    if (!account) {
      return NextResponse.json({ 
        error: authError || 'Unauthorized', 
        details: authError ? 'Erro ao carregar dados da conta.' : 'Nenhuma conta associada ao usuário.'
      }, { status: 401 });
    }

    const accountId = account.id;
    const API_URL = process.env.EVOLUTION_API_URL;
    const API_KEY = process.env.EVOLUTION_API_KEY;
    const baseUrl = normalizeUrl(API_URL);
    const headers = {
      apikey: API_KEY,
      'Content-Type': 'application/json',
    };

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
      let response;
      let state = '';
      let connectionStatus = '';
      let found = false;

      try {
        console.log(`[WhatsApp Status] Checking state for ${instanceName} at ${baseUrl}`);
        response = await axios.get(url, { headers, timeout: 5000 });
        state = response.data?.instance?.state || response.data?.state;
        connectionStatus = response.data?.instance?.connectionStatus || response.data?.status;
        found = true;
      } catch (e: any) {
        console.log(`[WhatsApp Status] Instance ${instanceName} not found via connectionState, checking fetchInstances...`);
        try {
          // Double check via fetchInstances
          const fetchRes = await axios.get(`${baseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
          const instances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
          const instance = instances.find((i: any) => i.instanceName === instanceName || i.name === instanceName);
          
          if (instance) {
            state = instance.status || instance.connectionStatus || (instance.instance?.state) || 'close';
            connectionStatus = state;
            found = true;
          }
        } catch (fetchErr: any) {
          console.error('[WhatsApp Status] Error fetching instances list:', fetchErr.message);
        }
      }

      if (!found) {
        return NextResponse.json({ 
          status: 'disconnected',
          state: 'not_found',
          error: 'Instância não encontrada na Evolution API.'
        });
      }
      
      const isConnected = state === 'open' || connectionStatus === 'open';
      
      // Update database status
      await supabase.from('whatsapp_instances').upsert({
        account_id: accountId,
        instance_name: instanceName,
        status: isConnected ? 'connected' : 'disconnected',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'account_id' });

      return NextResponse.json({ 
        status: isConnected ? 'connected' : 'disconnected',
        state: state || connectionStatus,
        instanceName: instanceName,
        raw: response?.data || { state, connectionStatus }
      });
    } catch (error: any) {
      console.error('[WhatsApp Status] API Error:', error.response?.data || error.message);
      return NextResponse.json({ 
        status: 'error',
        error: 'Erro ao conectar com a Evolution API.',
        details: error.response?.data || error.message 
      }, { status: 500 });
    }
  } catch (globalError: any) {
    console.error('[WhatsApp Status] Global Error:', globalError);
    return NextResponse.json({ 
      error: 'Erro interno no servidor.',
      details: globalError.message 
    }, { status: 500 });
  }
}
