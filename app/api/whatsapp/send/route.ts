import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export async function POST(req: NextRequest) {
  try {
    const { number, text } = await req.json();

    if (!number || !text) {
      return NextResponse.json({ error: 'Number and text are required' }, { status: 400 });
    }

    const result = await sendWhatsAppMessage(number, text);

    if (result.status === 'SENT') {
      return NextResponse.json({ success: true, response: result.response });
    } else {
      return NextResponse.json({ error: result.error || 'Failed to send message' }, { status: 500 });
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
