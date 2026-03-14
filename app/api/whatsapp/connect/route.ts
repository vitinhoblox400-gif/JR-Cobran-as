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
      const missing = [];
      if (!baseUrl) missing.push('EVOLUTION_API_URL');
      if (!instanceName) missing.push('Instance Name');
      if (!API_KEY) missing.push('EVOLUTION_API_KEY');
      
      console.error('[WhatsApp Connect] Missing credentials:', { baseUrl, instanceName, hasApiKey: !!API_KEY });
      return NextResponse.json({ 
        error: `Configurações DA Evolution API ausentes: ${missing.join(', ')}`,
        details: { baseUrl, instanceName, hasApiKey: !!API_KEY },
        help: 'Verifique as variáveis de ambiente na Vercel.'
      }, { status: 500 });
    }

    if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1')) {
      return NextResponse.json({ 
        error: 'A URL da Evolution API está configurada como localhost.',
        details: baseUrl,
        help: 'No ambiente de produção (Vercel), você deve usar uma URL pública para a Evolution API.'
      }, { status: 500 });
    }

    try {
      console.log(`[WhatsApp Connect] Checking all instances at ${baseUrl}...`);
      
      // 1. Fetch all instances to see if any is already connected
      let allInstances: any[] = [];
      try {
        const fetchRes = await axios.get(`${baseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
        allInstances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
      } catch (fetchErr: any) {
        console.error('[WhatsApp Connect] Error fetching instances list:', fetchErr.message);
      }

      // 2. Look for an 'open' instance first
      const connectedInstance = allInstances.find((i: any) => 
        (i.status === 'open' || i.connectionStatus === 'open' || i.state === 'open' || i.instance?.state === 'open')
      );

      if (connectedInstance) {
        const foundName = connectedInstance.instanceName || connectedInstance.name;
        console.log(`[WhatsApp Connect] Found connected instance: ${foundName}`);
        
        // Update database with the found instance name
        await supabase.from('whatsapp_instances').upsert({
          account_id: accountId,
          instance_name: foundName,
          status: 'connected',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });

        return NextResponse.json({ 
          status: 'connected', 
          instanceName: foundName 
        });
      }

      // 3. If no connected instance, look for 'whatsapp' specifically
      const whatsappInstance = allInstances.find((i: any) => 
        (i.instanceName || i.name) === 'whatsapp'
      );

      let instanceExists = !!whatsappInstance;
      let state = whatsappInstance ? (whatsappInstance.status || whatsappInstance.connectionStatus || whatsappInstance.instance?.state || 'close') : 'not_found';

      // 4. Create instance if it doesn't exist
      if (!instanceExists) {
        console.log(`[WhatsApp Connect] Creating instance: whatsapp`);
        try {
          await axios.post(`${baseUrl}/instance/create`, {
            instanceName: 'whatsapp',
            qrcode: true
          }, { headers, timeout: 10000 });
          console.log(`[WhatsApp Connect] Instance whatsapp created successfully.`);
          instanceExists = true;
        } catch (createError: any) {
          const errorData = createError.response?.data;
          const errorMsg = JSON.stringify(errorData || {}).toLowerCase();
          
          if (errorMsg.includes('already exists') || errorMsg.includes('exists') || createError.response?.status === 400) {
            console.log('[WhatsApp Connect] Instance already exists on server, continuing...');
            instanceExists = true;
          } else {
            console.error('[WhatsApp Connect] Failed to create instance:', errorData || createError.message);
            return NextResponse.json({ 
              error: 'Não foi possível criar ou localizar a instância na Evolution API.',
              details: errorData || createError.message,
              help: 'Verifique se o servidor da Evolution API está online e se a API Key está correta.'
            }, { status: 500 });
          }
        }
      }

      // 5. Get QR Code
      try {
        console.log(`[WhatsApp Connect] Fetching QR Code for whatsapp...`);
        const connectRes = await axios.get(`${baseUrl}/instance/connect/whatsapp`, { headers, timeout: 10000 });
        
        const qrcode = 
          connectRes.data?.base64 || 
          connectRes.data?.qrcode?.base64 || 
          connectRes.data?.qrcode?.code || 
          connectRes.data?.code || 
          (typeof connectRes.data === 'string' && connectRes.data.startsWith('data:image') ? connectRes.data : null);

        if (qrcode) {
          return NextResponse.json({ 
            status: 'qr_ready', 
            qrcode: qrcode,
            instanceName: 'whatsapp'
          });
        }

        // Check if already connected in the connect response
        if (connectRes.data?.status === 'open' || connectRes.data?.instance?.state === 'open') {
          return NextResponse.json({ status: 'connected', instanceName: 'whatsapp' });
        }

        return NextResponse.json({ 
          status: 'pending', 
          message: 'Aguardando geração do QR Code pela Evolution API...',
          instanceName: 'whatsapp',
          debug: connectRes.data
        });
      } catch (connectErr: any) {
        console.error('[WhatsApp Connect] Error fetching QR Code:', connectErr.response?.data || connectErr.message);
        
        // If it says already connected, return connected
        const errData = connectErr.response?.data;
        if (JSON.stringify(errData || {}).toLowerCase().includes('already connected')) {
          return NextResponse.json({ status: 'connected', instanceName: 'whatsapp' });
        }

        return NextResponse.json({ 
          error: 'Erro ao solicitar QR Code.',
          details: errData || connectErr.message
        }, { status: 500 });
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
