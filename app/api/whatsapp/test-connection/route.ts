import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const url = body.url && body.url !== 'undefined' ? body.url : process.env.EVOLUTION_API_URL;
    const key = body.key && body.key !== 'HIDDEN' ? body.key : process.env.EVOLUTION_API_KEY;
    
    if (!url || !key) {
      return NextResponse.json({ 
        error: 'URL ou Key da Evolution API não configurados.',
        details: { hasUrl: !!url, hasKey: !!key }
      }, { status: 400 });
    }

    let baseUrl = url.trim().replace(/\/+$/, '');
    if (!baseUrl.startsWith('http')) {
      baseUrl = 'https://' + baseUrl;
    }
    
    if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1')) {
      return NextResponse.json({ 
        success: false,
        error: 'URL configurada como localhost.',
        details: 'No ambiente de produção (Vercel), você deve usar uma URL pública para a Evolution API.'
      }, { status: 400 });
    }
    
    try {
      // Try to fetch instances to test connection
      const response = await axios.get(`${baseUrl}/instance/fetchInstances`, {
        headers: { 
          apikey: key,
          'Content-Type': 'application/json'
        },
        timeout: 15000 // 15s timeout
      });
      
      return NextResponse.json({ success: true, data: response.data });
    } catch (error: any) {
      console.error('[WhatsApp Test] Connection failed:', error.response?.data || error.message);
      return NextResponse.json({ 
        success: false, 
        error: error.response?.data || error.message,
        details: 'Não foi possível conectar à Evolution API. Verifique se a URL está correta e se o servidor está online.'
      }, { status: 500 });
    }
  } catch (globalError: any) {
    console.error('[WhatsApp Test] Global Error:', globalError);
    return NextResponse.json({ 
      success: false,
      error: globalError.message,
      details: 'Erro interno ao processar a requisição de teste.'
    }, { status: 500 });
  }
}
