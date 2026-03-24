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
    let baseUrl = normalizeUrl(API_URL);
    
    const headers: any = {
      apikey: API_KEY,
      'X-Api-Key': API_KEY,
      'Content-Type': 'application/json',
    };

    // Add Authorization header as some versions/proxies prefer it
    if (API_KEY) {
      headers['Authorization'] = `Bearer ${API_KEY}`;
    }

    // Get or create instance name
    const instanceName = await getWhatsAppInstance(supabase, accountId) || 'whatsapp';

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
      let detectedBaseUrl = baseUrl;

      const tryFetch = async (url: string) => {
        try {
          const res = await axios.get(`${url}/instance/fetchInstances`, { 
            headers, 
            timeout: 7000,
            validateStatus: () => true 
          });
          return res;
        } catch (e) {
          return null;
        }
      };

      let fetchRes = await tryFetch(baseUrl);
      
      // Version detection: try /v2 if the base URL doesn't work
      if (!fetchRes && !baseUrl.endsWith('/v2')) {
        console.log('[WhatsApp Status] Base URL failed, trying with /v2...');
        const v2Url = `${baseUrl}/v2`;
        const v2Res = await tryFetch(v2Url);
        if (v2Res && v2Res.status < 400) {
          fetchRes = v2Res;
          detectedBaseUrl = v2Url;
          console.log('[WhatsApp Status] Detected Evolution API v2 at:', v2Url);
        }
      }

      if (fetchRes && fetchRes.status < 400) {
        allInstances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
      } else {
        console.warn(`[WhatsApp Status] Could not fetch instances list from server. Status: ${fetchRes?.status}`);
      }

      // 2. Look for an 'open' instance first
      const connectedInstance = allInstances.find((i: any) => {
        const state = i.status || i.connectionStatus || i.state || i.instance?.state || i.instance?.status;
        return state === 'open';
      });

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

      // 3. If no connected instance, look for the specific instance name
      const findInstance = (instances: any[], name: string) => {
        // Try exact match first
        let found = instances.find((i: any) => {
          const iName = i.instanceName || i.name || i.instance?.instanceName || i.instance?.name;
          return iName === name;
        });
        
        // Try case-insensitive match if not found
        if (!found) {
          found = instances.find((i: any) => {
            const iName = (i.instanceName || i.name || i.instance?.instanceName || i.instance?.name || '').toLowerCase();
            return iName === name.toLowerCase();
          });
        }

        // Fallback: if there's only one instance and it's not open, use it
        if (!found && instances.length === 1) {
          found = instances[0];
          console.log(`[WhatsApp Status] Only one instance found, using it: ${found.instanceName || found.name}`);
        }

        return found;
      };

      const targetInstance = findInstance(allInstances, instanceName);
      
      // Use the actual name from the server if found
      const actualInstanceName = targetInstance ? (targetInstance.instanceName || targetInstance.name || targetInstance.instance?.instanceName || targetInstance.instance?.name || instanceName) : instanceName;

      if (targetInstance) {
        const state = targetInstance.status || targetInstance.connectionStatus || targetInstance.state || targetInstance.instance?.state || 'close';
        console.log(`[WhatsApp Status] Found '${actualInstanceName}' instance in state: ${state}`);
        
        const isConnected = state === 'open';
        
        // Update database status
        await supabase.from('whatsapp_instances').upsert({
          account_id: accountId,
          instance_name: actualInstanceName,
          status: isConnected ? 'connected' : 'disconnected',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });

        return NextResponse.json({ 
          status: isConnected ? 'connected' : 'disconnected',
          instanceName: actualInstanceName,
          state: state
        });
      }

      // 4. If nothing found, return disconnected (will trigger creation with correct name in connect route)
      return NextResponse.json({ 
        status: 'disconnected',
        instanceName: instanceName,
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
