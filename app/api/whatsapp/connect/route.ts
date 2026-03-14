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
    // Default to https, but allow http if specified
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
        error: 'Unauthorized', 
        details: authError || 'No account associated with user' 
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
      console.error('[WhatsApp Connect] Missing credentials:', { baseUrl, instanceName, hasApiKey: !!API_KEY });
      return NextResponse.json({ 
        error: 'Configurações da Evolution API ausentes ou inválidas.',
        details: { baseUrl, instanceName, hasApiKey: !!API_KEY },
        help: 'Verifique as variáveis de ambiente EVOLUTION_API_URL e EVOLUTION_API_KEY na Vercel.'
      }, { status: 500 });
    }

    if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1')) {
      console.warn('[WhatsApp Connect] Localhost detected in production environment');
    }

    try {
      console.log(`[WhatsApp Connect] Checking state for ${instanceName} at ${baseUrl}`);
      // 1. Check if instance exists and its status
      let state = '';
      let instanceExists = false;
      
      try {
        const statusUrl = `${baseUrl}/instance/connectionState/${instanceName}`;
        const statusRes = await axios.get(statusUrl, { headers, timeout: 5000 });
        state = statusRes.data?.instance?.state || statusRes.data?.state;
        const connectionStatus = statusRes.data?.instance?.connectionStatus || statusRes.data?.status;
        
        if (state === 'open' || connectionStatus === 'open') {
          state = 'open';
        }
        
        instanceExists = true;
        console.log(`[WhatsApp Connect] Current state: ${state}`);
      } catch (e: any) {
        if (e.response?.status === 404) {
          console.log(`[WhatsApp Connect] Instance ${instanceName} not found via connectionState`);
          instanceExists = false;
        } else {
          console.error('[WhatsApp Connect] Error checking state:', e.response?.data || e.message);
          throw e;
        }
      }

      // If not found via connectionState, double check via fetchInstances to be sure
      if (!instanceExists) {
        try {
          const fetchRes = await axios.get(`${baseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
          const instances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
          const found = instances.find((i: any) => i.instanceName === instanceName || i.name === instanceName);
          if (found) {
            instanceExists = true;
            state = found.status || found.connectionStatus || 'close';
            console.log(`[WhatsApp Connect] Instance found via fetchInstances: ${state}`);
          }
        } catch (e) {
          console.warn('[WhatsApp Connect] Failed to fetch all instances for verification');
        }
      }

      // 2. Create instance if not found
      if (!instanceExists) {
        console.log(`[WhatsApp Connect] Creating instance ${instanceName}...`);
        
        const tryCreate = async (payload: any) => {
          try {
            console.log(`[WhatsApp Connect] Attempting creation with payload:`, JSON.stringify(payload));
            return await axios.post(`${baseUrl}/instance/create`, payload, { headers, timeout: 5000 });
          } catch (e: any) {
            console.error(`[WhatsApp Connect] Creation attempt failed:`, e.response?.data || e.message);
            throw e;
          }
        };

        try {
          // Attempt 1: Standard payload with token and integration
          const token = Math.random().toString(36).substring(2, 15);
          await tryCreate({
            instanceName: instanceName,
            token: token,
            qrcode: true,
            integration: 'WHATSAPP-BAILEYS'
          });
          state = 'close';
        } catch (createError: any) {
          // Attempt 2: Without integration
          try {
            console.log('[WhatsApp Connect] Retrying without integration...');
            const token = Math.random().toString(36).substring(2, 15);
            await tryCreate({
              instanceName: instanceName,
              token: token,
              qrcode: true
            });
            state = 'close';
          } catch (retry1Error: any) {
            // Attempt 3: Without token
            try {
              console.log('[WhatsApp Connect] Retrying without token...');
              await tryCreate({
                instanceName: instanceName,
                qrcode: true
              });
              state = 'close';
            } catch (retry2Error: any) {
              // Check if it already exists (sometimes 400 is returned for "already exists")
              const errorMsg = JSON.stringify(retry2Error.response?.data || {}).toLowerCase();
              if (errorMsg.includes('already exists') || errorMsg.includes('exists')) {
                console.log('[WhatsApp Connect] Instance already exists, proceeding...');
                state = 'close';
              } else {
                return NextResponse.json({ 
                  error: 'Erro ao criar instância na Evolution API.',
                  details: retry2Error.response?.data || retry2Error.message,
                  payload_tried: { instanceName, qrcode: true }
                }, { status: 500 });
              }
            }
          }
        }

        if (state === 'close') {
          await supabase.from('whatsapp_instances').upsert({
            account_id: accountId,
            instance_name: instanceName,
            status: 'disconnected',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'account_id' });
        }
      }

      if (state === 'open') {
        return NextResponse.json({ status: 'connected', message: 'Already connected', instanceName });
      }

      // 3. Get QR Code
      try {
        console.log(`[WhatsApp Connect] Requesting QR Code for ${instanceName}...`);
        const connectRes = await axios.get(`${baseUrl}/instance/connect/${instanceName}`, { headers, timeout: 5000 });

        // Try multiple possible locations for the QR code
        const qrcode = 
          connectRes.data?.base64 || 
          connectRes.data?.qrcode?.base64 || 
          connectRes.data?.qrcode?.code || 
          connectRes.data?.code || 
          (typeof connectRes.data === 'string' && connectRes.data.startsWith('data:image') ? connectRes.data : null);

        if (qrcode) {
          console.log(`[WhatsApp Connect] QR Code found!`);
          return NextResponse.json({ 
            status: 'qr_ready', 
            qrcode: qrcode,
            instanceName
          });
        }

        return NextResponse.json({ 
          status: 'pending', 
          message: 'QR Code not yet available',
          instanceName,
          raw: connectRes.data 
        });
      } catch (connectError: any) {
        if (connectError.response?.status === 400) {
          return NextResponse.json({ 
            status: 'pending', 
            message: 'Instância em processamento ou já conectando',
            instanceName,
            details: connectError.response?.data
          });
        }
        throw connectError;
      }

    } catch (error: any) {
      const errorData = error.response?.data || error.message;
      return NextResponse.json({ 
        error: errorData 
      }, { status: 500 });
    }
  } catch (globalError: any) {
    console.error('[WhatsApp Connect] Global Error:', globalError);
    return NextResponse.json({ 
      error: 'Erro interno no servidor.',
      details: globalError.message 
    }, { status: 500 });
  }
}
