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
    // 1. Fetch all instances to see if any is already connected
    let allInstances: any[] = [];
    try {
      const fetchRes = await axios.get(`${baseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
      allInstances = Array.isArray(fetchRes.data) ? fetchRes.data : (fetchRes.data?.instances || []);
    } catch (fetchErr: any) {
      console.error('[WhatsApp Instance] Error fetching instances list:', fetchErr.message);
    }

    // 2. Look for an 'open' instance first
    const connectedInstance = allInstances.find((i: any) => 
      (i.status === 'open' || i.connectionStatus === 'open' || i.state === 'open' || i.instance?.state === 'open')
    );

    if (connectedInstance) {
      const foundName = connectedInstance.instanceName || connectedInstance.name;
      return NextResponse.json({ 
        instance: { 
          state: 'open',
          instanceName: foundName
        } 
      });
    }

    // 3. Fallback to checking the specific instanceName
    const response = await axios.get(`${baseUrl}/instance/connectionState/${instanceName}`, { headers, timeout: 5000 });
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
      const tryCreate = async (payload: any) => {
        try {
          console.log(`[WhatsApp Instance] Attempting creation with payload:`, JSON.stringify(payload));
          return await axios.post(`${baseUrl}/instance/create`, payload, { headers, timeout: 5000 });
        } catch (e: any) {
          console.error(`[WhatsApp Instance] Creation attempt failed:`, e.response?.data || e.message);
          throw e;
        }
      };

      try {
        // Attempt 1: Standard payload with token and integration
        const token = Math.random().toString(36).substring(2, 15);
        const response = await tryCreate({
          instanceName: instanceName,
          token: token,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS'
        });
        
        await supabase.from('whatsapp_instances').upsert({
          account_id: accountId,
          instance_name: instanceName,
          status: 'disconnected',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });

        return NextResponse.json(response.data);
      } catch (createError: any) {
        // Attempt 2: Without integration
        try {
          console.log('[WhatsApp Instance] Retrying without integration...');
          const token = Math.random().toString(36).substring(2, 15);
          const response = await tryCreate({
            instanceName: instanceName,
            token: token,
            qrcode: true
          });
          return NextResponse.json(response.data);
        } catch (retry1Error: any) {
          // Attempt 3: Without token
          try {
            console.log('[WhatsApp Instance] Retrying without token...');
            const response = await tryCreate({
              instanceName: instanceName,
              qrcode: true
            });
            return NextResponse.json(response.data);
          } catch (retry2Error: any) {
            // Check if it already exists
            const errorMsg = JSON.stringify(retry2Error.response?.data || {}).toLowerCase();
            if (errorMsg.includes('already exists') || errorMsg.includes('exists')) {
              return NextResponse.json({ success: true, message: 'Instance already exists' });
            }
            throw retry2Error;
          }
        }
      }
    }

    if (action === 'connect') {
      const response = await axios.get(`${baseUrl}/instance/connect/${instanceName}`, { headers, timeout: 5000 });
      return NextResponse.json(response.data);
    }

    if (action === 'logout') {
      try {
        const response = await axios.delete(`${baseUrl}/instance/logout/${instanceName}`, { headers, timeout: 5000 });
        
        await supabase.from('whatsapp_instances').update({
          status: 'disconnected',
          updated_at: new Date().toISOString(),
        }).eq('account_id', accountId);

        return NextResponse.json(response.data);
      } catch (logoutErr: any) {
        console.error('[WhatsApp Instance] Logout failed:', logoutErr.response?.data || logoutErr.message);
        return NextResponse.json({ error: logoutErr.response?.data || logoutErr.message }, { status: 500 });
      }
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

  // Get or create instance name for this account
  const instanceName = await getWhatsAppInstance(supabase, accountId);

  try {
    // Try logout first
    try {
      await axios.delete(`${baseUrl}/instance/logout/${instanceName}`, { headers, timeout: 5000 });
    } catch (e) {
      console.warn('[WhatsApp Instance] Logout failed, trying delete anyway');
    }
    
    // Then delete instance from Evolution
    const response = await axios.delete(`${baseUrl}/instance/delete/${instanceName}`, { headers, timeout: 5000 });
    
    await supabase.from('whatsapp_instances').update({
      status: 'disconnected',
      updated_at: new Date().toISOString(),
    }).eq('account_id', accountId);

    return NextResponse.json(response.data);
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}
