import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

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

const headers = {
  apikey: API_KEY,
  'Content-Type': 'application/json',
};

export async function GET() {
  const sanitizedInstance = INSTANCE?.trim().replace(/\s+/g, '_');

  console.log('--- WHATSAPP STATUS CHECK ---');
  console.log('Base URL:', baseUrl);
  console.log('Instance:', sanitizedInstance);

  if (!baseUrl || !sanitizedInstance || !API_KEY) {
    console.error('Missing Evolution API credentials. BaseURL:', baseUrl, 'Instance:', sanitizedInstance);
    return NextResponse.json({ error: 'Evolution API credentials missing or invalid' }, { status: 500 });
  }

  try {
    const url = `${baseUrl}/instance/connectionState/${sanitizedInstance}`;
    console.log('Calling URL:', url);
    const response = await axios.get(url, { headers });
    console.log('Evolution API Response:', JSON.stringify(response.data));
    
    // Evolution API usually returns { instance: { state: "open" | "connecting" | "close" } }
    // or sometimes just { state: "open" } depending on version/endpoint
    const state = response.data?.instance?.state || response.data?.state;
    
    return NextResponse.json({ 
      status: state === 'open' ? 'connected' : 'disconnected',
      state: state,
      raw: response.data
    });
  } catch (error: any) {
    console.error('Error fetching WhatsApp status:', error.response?.data || error.message);
    
    // If instance doesn't exist, it's definitely disconnected
    if (error.response?.status === 404) {
      return NextResponse.json({ 
        status: 'disconnected',
        state: 'not_found',
        error: 'Instance not found'
      });
    }

    return NextResponse.json({ 
      status: 'error',
      error: error.response?.data || error.message 
    }, { status: 500 });
  }
}
