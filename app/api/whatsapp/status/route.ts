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
      console.log(`[WhatsApp Status] Checking all instances at ${baseUrl}...`);
      
      // 1. Fetch all instances to see if any is already connected
      let allInstances: any[] = [];
      try {
        const fetchRes = await axios.get(`${baseUrl}/instance/fetchInstances`, { 
          headers, 
          timeout: 15000,
          validateStatus: () => true // Don't throw on 4xx/5xx for this check
        });
        
        if (fetchRes.status >= 400) {
          console.warn(`[WhatsApp Status] Evolution API returned ${fetchRes.status} for fetchInstances`);
        }
        
        allInstances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
      } catch (fetchErr: any) {
        console.error('[WhatsApp Status] Error fetching instances list:', fetchErr.message);
        // If we can't fetch instances, we might still want to try fetching the specific instance status
        // but for now we'll continue with an empty list
      }

      // 2. Look for an 'open' instance first
      const connectedInstance = allInstances.find((i: any) => 
        (i.status === 'open' || i.connectionStatus === 'open' || i.state === 'open' || i.instance?.state === 'open')
      );

      if (connectedInstance) {
        const foundName = connectedInstance.instanceName || connectedInstance.name;
        console.log(`[WhatsApp Status] Found connected instance: ${foundName}`);
        
        // Update database with the found instance name
        await supabase.from('whatsapp_instances').upsert({
          account_id: accountId,
          instance_name: foundName,
          status: 'connected',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });

        return NextResponse.json({ 
          status: 'connected',
          instanceName: foundName,
          state: 'open'
        });
      }

      // 3. If no connected instance, look for 'whatsapp' specifically
      const whatsappInstance = allInstances.find((i: any) => 
        (i.instanceName || i.name) === 'whatsapp'
      );

      if (whatsappInstance) {
        const state = whatsappInstance.status || whatsappInstance.connectionStatus || whatsappInstance.instance?.state || 'close';
        console.log(`[WhatsApp Status] Found 'whatsapp' instance in state: ${state}`);
        
        const isConnected = state === 'open';
        
        // Update database status
        await supabase.from('whatsapp_instances').upsert({
          account_id: accountId,
          instance_name: 'whatsapp',
          status: isConnected ? 'connected' : 'disconnected',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });

        return NextResponse.json({ 
          status: isConnected ? 'connected' : 'disconnected',
          instanceName: 'whatsapp',
          state: state
        });
      }

      // 4. If nothing found, return disconnected (will trigger creation with name 'whatsapp' in connect route)
      return NextResponse.json({ 
        status: 'disconnected',
        instanceName: 'whatsapp',
        state: 'not_found'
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
