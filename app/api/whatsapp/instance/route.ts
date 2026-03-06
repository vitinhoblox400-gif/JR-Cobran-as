import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { createClient } from '@supabase/supabase-js';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.EVOLUTION_INSTANCE;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const headers = {
  apikey: API_KEY,
  'Content-Type': 'application/json',
};

const baseUrl = API_URL?.trim().replace(/\/+$/, '');

export async function GET() {
  if (!baseUrl || !INSTANCE) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    // Check connection status
    console.log(`[WhatsApp Instance] Checking status for ${INSTANCE} at ${baseUrl}`);
    const response = await axios.get(`${baseUrl}/instance/connectionState/${INSTANCE}`, { headers });
    const state = response.data.instance.state;
    console.log(`[WhatsApp Instance] State: ${state}`);

    // Update database
    await supabase.from('whatsapp_instances').upsert({
      instance_name: INSTANCE,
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

  if (!baseUrl || !INSTANCE) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    console.log(`[WhatsApp Instance] Action: ${action} for ${INSTANCE}`);
    if (action === 'create') {
      const response = await axios.post(`${baseUrl}/instance/create`, {
        instanceName: INSTANCE,
        token: API_KEY,
        qrcode: true,
      }, { headers });
      console.log(`[WhatsApp Instance] Create response:`, response.data);
      return NextResponse.json(response.data);
    }

    if (action === 'connect') {
      const response = await axios.get(`${baseUrl}/instance/connect/${INSTANCE}`, { headers });
      console.log(`[WhatsApp Instance] Connect response:`, response.data);
      return NextResponse.json(response.data);
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}

export async function DELETE() {
  if (!baseUrl || !INSTANCE) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    const response = await axios.delete(`${baseUrl}/instance/logout/${INSTANCE}`, { headers });
    
    await supabase.from('whatsapp_instances').update({
      status: 'disconnected',
      qr_code: null,
      updated_at: new Date().toISOString(),
    }).eq('instance_name', INSTANCE);

    return NextResponse.json(response.data);
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}
