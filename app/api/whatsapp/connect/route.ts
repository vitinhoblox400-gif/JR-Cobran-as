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
  
  console.log('--- WHATSAPP CONNECT/QRCODE ---');
  console.log('Base URL:', baseUrl);
  console.log('Instance:', sanitizedInstance);

  if (!baseUrl || !sanitizedInstance || !API_KEY) {
    console.error('Missing Evolution API credentials. BaseURL:', baseUrl, 'Instance:', sanitizedInstance);
    return NextResponse.json({ error: 'Evolution API credentials missing or invalid' }, { status: 500 });
  }

  try {
    // 1. Check if instance exists and its status
    let state = '';
    try {
      const statusUrl = `${baseUrl}/instance/connectionState/${sanitizedInstance}`;
      console.log('Checking status at:', statusUrl);
      const statusRes = await axios.get(statusUrl, { headers });
      state = statusRes.data?.instance?.state || statusRes.data?.state;
      console.log('Current state:', state);
    } catch (e: any) {
      if (e.response?.status === 404) {
        console.log('Instance not found, creating...');
        // 2. Create instance if not found
        await axios.post(`${baseUrl}/instance/create`, {
          instanceName: sanitizedInstance,
          token: API_KEY,
          qrcode: true,
        }, { headers });
        state = 'close';
      } else {
        throw e;
      }
    }

    if (state === 'open') {
      return NextResponse.json({ status: 'connected', message: 'Already connected' });
    }

    // 3. Get QR Code
    console.log('Fetching QR Code...');
    try {
      const connectRes = await axios.get(`${baseUrl}/instance/connect/${sanitizedInstance}`, { headers });
      console.log('Connect Response:', JSON.stringify(connectRes.data));

      if (connectRes.data?.base64) {
        return NextResponse.json({ 
          status: 'qr_ready', 
          qrcode: connectRes.data.base64 
        });
      }

      return NextResponse.json({ 
        status: 'pending', 
        message: 'QR Code not yet available',
        raw: connectRes.data 
      });
    } catch (connectError: any) {
      // If connect returns 400, it might be because it's already trying to connect or in a weird state
      if (connectError.response?.status === 400) {
        console.warn('Bad Request on connect, might be already connecting:', connectError.response?.data);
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
    console.error('Error in WhatsApp connect:', JSON.stringify(errorData));
    return NextResponse.json({ 
      error: errorData 
    }, { status: 500 });
  }
}
