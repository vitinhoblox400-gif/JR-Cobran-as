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
  const supabase = await createClient();
  const { account, user } = await getAccount(supabase);
  if (!account) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const accountId = account.id;

  // Get or create instance name
  const instanceName = await getWhatsAppInstance(supabase, accountId);

  if (!baseUrl || !instanceName || !API_KEY) {
    return NextResponse.json({ error: 'Evolution API credentials missing or invalid' }, { status: 500 });
  }

  try {
    // 1. Check if instance exists and its status
    let state = '';
    try {
      const statusUrl = `${baseUrl}/instance/connectionState/${instanceName}`;
      const statusRes = await axios.get(statusUrl, { headers });
      state = statusRes.data?.instance?.state || statusRes.data?.state;
    } catch (e: any) {
      if (e.response?.status === 404) {
        // 2. Create instance if not found
        await axios.post(`${baseUrl}/instance/create`, {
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
        
        state = 'close';
      } else {
        throw e;
      }
    }

    if (state === 'open') {
      return NextResponse.json({ status: 'connected', message: 'Already connected' });
    }

    // 3. Get QR Code
    try {
      const connectRes = await axios.get(`${baseUrl}/instance/connect/${instanceName}`, { headers });

      const qrcode = connectRes.data?.base64 || connectRes.data?.qrcode?.base64 || connectRes.data?.code;

      if (qrcode) {
        return NextResponse.json({ 
          status: 'qr_ready', 
          qrcode: qrcode 
        });
      }

      return NextResponse.json({ 
        status: 'pending', 
        message: 'QR Code not yet available',
        raw: connectRes.data 
      });
    } catch (connectError: any) {
      if (connectError.response?.status === 400) {
        return NextResponse.json({ 
          status: 'pending', 
          message: 'Instância em processamento ou já conectando',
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
}
