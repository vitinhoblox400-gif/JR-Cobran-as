import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { getAccount } from '@/lib/supabase/account';
import { createClient } from '@/lib/supabase/server';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;

function normalizeUrl(url: string | undefined) {
  if (!url) return '';
  let normalized = url.trim().replace(/\/+$/, '');
  if (!normalized.startsWith('http')) {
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

  if (!baseUrl || !API_KEY) {
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  try {
    const response = await axios.get(`${baseUrl}/instance/fetchInstances`, { headers, timeout: 5000 });
    return NextResponse.json(response.data);
  } catch (error: any) {
    console.error('[WhatsApp List] Error:', error.response?.data || error.message);
    return NextResponse.json({ error: error.response?.data || error.message }, { status: 500 });
  }
}
