import { NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { supabaseAdmin } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const { number, text, invoice_id, customer_id } = await request.json();

    if (!number || !text) {
      return NextResponse.json({ error: 'Number and text are required' }, { status: 400 });
    }

    const sendResult = await sendWhatsAppMessage(number, text);

    // Log the attempt
    await supabaseAdmin.from('message_logs').insert({
      invoice_id: invoice_id || null,
      customer_id: customer_id || null,
      kind: 'manual',
      phone: number,
      message: text,
      status: sendResult.status,
      error: sendResult.status === 'FAILED' ? JSON.stringify(sendResult.response) : null,
      response: sendResult.response,
    });

    return NextResponse.json(sendResult);
  } catch (error: any) {
    console.error('[API WhatsApp Send] Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
