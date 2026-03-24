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
      let detectedBaseUrl = baseUrl;

      const tryFetch = async (url: string) => {
        try {
          const res = await axios.get(`${url}/instance/fetchInstances`, { headers, timeout: 7000 });
          return res;
        } catch (e) {
          return null;
        }
      };

      let fetchRes = await tryFetch(baseUrl);
      
      // Version detection: try /v2 if the base URL doesn't work
      if (!fetchRes && !baseUrl.endsWith('/v2')) {
        console.log('[WhatsApp Connect] Base URL failed, trying with /v2...');
        const v2Url = `${baseUrl}/v2`;
        const v2Res = await tryFetch(v2Url);
        if (v2Res) {
          fetchRes = v2Res;
          detectedBaseUrl = v2Url;
          console.log('[WhatsApp Connect] Detected Evolution API v2 at:', v2Url);
        }
      }

      if (fetchRes) {
        allInstances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
        console.log(`[WhatsApp Connect] Found ${allInstances.length} instances on server.`);
      } else {
        console.warn('[WhatsApp Connect] Could not fetch instances list from server.');
      }

      // 2. Look for an 'open' instance first
      const connectedInstance = allInstances.find((i: any) => {
        const state = i.status || i.connectionStatus || i.state || i.instance?.state || i.instance?.status;
        return state === 'open';
      });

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
          console.log(`[WhatsApp Connect] Only one instance found, using it: ${found.instanceName || found.name}`);
        }

        return found;
      };

      const targetInstance = findInstance(allInstances, instanceName);
      
      // Use the actual name from the server if found
      const actualInstanceName = targetInstance ? (targetInstance.instanceName || targetInstance.name || targetInstance.instance?.instanceName || targetInstance.instance?.name || instanceName) : instanceName;

      let instanceExists = !!targetInstance;
      let state = targetInstance ? (targetInstance.status || targetInstance.connectionStatus || targetInstance.state || targetInstance.instance?.state || 'close') : 'not_found';

      // 4. Create instance if it doesn't exist
      if (!instanceExists) {
        console.log(`[WhatsApp Connect] Creating instance: ${instanceName}`);
        try {
          const createRes = await axios.post(`${baseUrl}/instance/create`, {
            instanceName: instanceName,
            qrcode: true,
            token: API_KEY // Some versions require token in body
          }, { headers, timeout: 15000 });
          
          console.log(`[WhatsApp Connect] Instance ${instanceName} creation response:`, createRes.data);
          instanceExists = true;
          
          // Use the name returned by the server if available
          const serverInstanceName = createRes.data?.instance?.instanceName || createRes.data?.instance?.name || createRes.data?.instanceName || createRes.data?.name;
          if (serverInstanceName) {
            console.log(`[WhatsApp Connect] Using instance name from server: ${serverInstanceName}`);
            // Update the name we'll use for connection
            // We don't change actualInstanceName here yet, we'll use it in the connection step
          }

          // Check if QR code is returned directly in creation response
          const qrcodeFromCreate = 
            createRes.data?.qrcode?.base64 || 
            createRes.data?.base64 || 
            createRes.data?.qrcode?.code;

          if (qrcodeFromCreate) {
            console.log('[WhatsApp Connect] QR Code found in creation response');
            return NextResponse.json({ 
              status: 'qr_ready', 
              qrcode: qrcodeFromCreate,
              instanceName: serverInstanceName || instanceName
            });
          }
          
          // Wait a bit for the instance to be ready on the server
          await new Promise(resolve => setTimeout(resolve, 3000));
        } catch (createError: any) {
          const errorData = createError.response?.data;
          const errorMsg = JSON.stringify(errorData || {}).toLowerCase();
          
          if (errorMsg.includes('already exists') || errorMsg.includes('exists') || createError.response?.status === 400) {
            console.log(`[WhatsApp Connect] Instance ${instanceName} already exists on server, continuing...`);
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
        // Use the actual name we found or created
        const connectName = actualInstanceName || instanceName;
        console.log(`[WhatsApp Connect] Fetching QR Code for ${connectName} at ${detectedBaseUrl}...`);
        
        // Try multiple endpoints as Evolution API versions vary
        const endpoints = [
          `${detectedBaseUrl}/instance/connect/${connectName}`,
          `${detectedBaseUrl}/instance/connect/${connectName}?base64=true`,
          `${detectedBaseUrl}/instance/qrcode/base64/${connectName}`,
          `${detectedBaseUrl}/instance/qrcode/${connectName}`,
          `${detectedBaseUrl}/instance/connect?instanceName=${connectName}`,
          `${detectedBaseUrl}/instance/connect/base64/${connectName}`
        ];
        
        let connectRes: any = null;
        let lastError: any = null;
        let successEndpoint = '';
        
        for (const endpoint of endpoints) {
          try {
            console.log(`[WhatsApp Connect] Trying GET endpoint: ${endpoint}`);
            const res = await axios.get(endpoint, { headers, timeout: 10000 });
            if (res.data) {
              connectRes = res;
              successEndpoint = endpoint;
              console.log(`[WhatsApp Connect] Success with GET endpoint: ${endpoint}`);
              break;
            }
          } catch (err: any) {
            lastError = err;
            console.warn(`[WhatsApp Connect] GET Endpoint ${endpoint} failed:`, err.response?.data || err.message);
            
            // Try POST as fallback for some versions
            if (endpoint.includes('/connect/')) {
              try {
                console.log(`[WhatsApp Connect] Trying POST endpoint: ${endpoint}`);
                const postRes = await axios.post(endpoint, {}, { headers, timeout: 10000 });
                if (postRes.data) {
                  connectRes = postRes;
                  successEndpoint = endpoint;
                  console.log(`[WhatsApp Connect] Success with POST endpoint: ${endpoint}`);
                  break;
                }
              } catch (postErr: any) {
                console.warn(`[WhatsApp Connect] POST Endpoint ${endpoint} failed:`, postErr.response?.data || postErr.message);
              }
            }
          }
        }

        if (!connectRes) {
          console.error('[WhatsApp Connect] All QR Code endpoints failed for instance:', connectName);
          
          // One last attempt: try to fetch instances again to see if the name changed or if it's there
          try {
            const finalFetch = await axios.get(`${detectedBaseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
            const instances = Array.isArray(finalFetch.data) ? finalFetch.data : (finalFetch.data?.instances || []);
            console.log('[WhatsApp Connect] Final instances check:', instances.map((i: any) => i.instanceName || i.name));
            
            // Check if any instance in the list ALREADY has a qrcode in its data
            const foundWithQR = instances.find((i: any) => {
              const iName = i.instanceName || i.name || i.instance?.instanceName || i.instance?.name;
              return (iName === connectName || instances.length === 1) && (i.qrcode || i.instance?.qrcode);
            });

            if (foundWithQR) {
              console.log('[WhatsApp Connect] Found QR Code directly in instance data!');
              return NextResponse.json({ 
                status: 'qr_ready', 
                qrcode: foundWithQR.qrcode || foundWithQR.instance?.qrcode,
                instanceName: foundWithQR.instanceName || foundWithQR.name || connectName
              });
            }

            // If there's only one instance and it's not the one we tried, try it
            if (instances.length === 1) {
              const onlyInstance = instances[0];
              const onlyName = onlyInstance.instanceName || onlyInstance.name || onlyInstance.instance?.instanceName || onlyInstance.instance?.name;
              
              if (onlyName && onlyName !== connectName) {
                console.log(`[WhatsApp Connect] Trying the only available instance: ${onlyName}`);
                const finalTry = await axios.get(`${detectedBaseUrl}/instance/connect/${onlyName}`, { headers, timeout: 10000 });
                if (finalTry.data) {
                  connectRes = finalTry;
                  console.log(`[WhatsApp Connect] Success with the only available instance: ${onlyName}`);
                }
              }
            }
          } catch (e: any) {
            console.error('[WhatsApp Connect] Final fallback attempt failed:', e.message);
          }

          if (!connectRes) {
            throw lastError || new Error('Todos os endpoints de QR Code falharam.');
          }
        }
        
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
            instanceName: instanceName
          });
        }

        // Check if already connected in the connect response
        if (connectRes.data?.status === 'open' || connectRes.data?.instance?.state === 'open') {
          return NextResponse.json({ status: 'connected', instanceName: instanceName });
        }

        return NextResponse.json({ 
          status: 'pending', 
          message: 'Aguardando geração do QR Code pela Evolution API...',
          instanceName: instanceName,
          debug: connectRes.data
        });
      } catch (connectErr: any) {
        console.error('[WhatsApp Connect] Error fetching QR Code:', connectErr.response?.data || connectErr.message);
        
        // If it says already connected, return connected
        const errData = connectErr.response?.data;
        if (JSON.stringify(errData || {}).toLowerCase().includes('already connected')) {
          return NextResponse.json({ status: 'connected', instanceName: instanceName });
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
