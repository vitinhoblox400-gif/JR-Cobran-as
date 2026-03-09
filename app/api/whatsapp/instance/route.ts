import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { createClient } from '@supabase/supabase-js';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.EVOLUTION_INSTANCE;

function normalizeUrl(url: string | undefined) {
  if (!url) return '';
  let normalized = url.trim().replace(/\/+$/, '');
  if (!normalized.startsWith('http')) {
    normalized = 'https://' + normalized;
  }
  return normalized;
}

const baseUrl = normalizeUrl(API_URL);

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const headers = {
  apikey: API_KEY,
  'Content-Type': 'application/json',
};

export async function GET() {
  const sanitizedInstance = INSTANCE?.trim().replace(/\s+/g, '_');
  if (!baseUrl || !sanitizedInstance) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    // Check connection status
    console.log(`[WhatsApp Instance] Checking status for ${sanitizedInstance} at ${baseUrl}`);
    const response = await axios.get(`${baseUrl}/instance/connectionState/${sanitizedInstance}`, { headers });
    const state = response.data.instance.state;
    console.log(`[WhatsApp Instance] State: ${state}`);

    // Update database
    await supabase.from('whatsapp_instances').upsert({
      instance_name: sanitizedInstance,
      status: state === 'open' ? 'connected' : 'disconnected',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'instance_name' });

    return NextResponse.json(response.data);
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { action } = await req.json();
  const sanitizedInstance = INSTANCE?.trim().replace(/\s+/g, '_');

  if (!baseUrl || !sanitizedInstance) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    console.log(`[WhatsApp Instance] Action: ${action} for ${sanitizedInstance}`);
    if (action === 'create') {
      const response = await axios.post(`${baseUrl}/instance/create`, {
        instanceName: sanitizedInstance,
        token: API_KEY,
        qrcode: true,
      }, { headers });
      console.log(`[WhatsApp Instance] Create response:`, response.data);
      return NextResponse.json(response.data);
    }

    if (action === 'connect') {
      const response = await axios.get(`${baseUrl}/instance/connect/${sanitizedInstance}`, { headers });
      console.log(`[WhatsApp Instance] Connect response:`, response.data);
      return NextResponse.json(response.data);
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}

export async function DELETE() {
  const sanitizedInstance = INSTANCE?.trim().replace(/\s+/g, '_');
  if (!baseUrl || !sanitizedInstance) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    const response = await axios.delete(`${baseUrl}/instance/logout/${sanitizedInstance}`, { headers });
    
    await supabase.from('whatsapp_instances').update({
      status: 'disconnected',
      qr_code: null,
      updated_at: new Date().toISOString(),
    }).eq('instance_name', sanitizedInstance);

    return NextResponse.json(response.data);
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}
