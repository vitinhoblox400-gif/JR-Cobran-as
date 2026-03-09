import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { getAccount } from '@/lib/supabase/account';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const accountData = await getAccount();
    if (!accountData) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { accountId } = accountData;
    const { number, text } = await req.json();

    if (!number || !text) {
      return NextResponse.json({ error: 'Number and text are required' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: instance } = await supabase
      .from('whatsapp_instances')
      .select('instance_name')
      .eq('account_id', accountId)
      .single();

    if (!instance) {
      return NextResponse.json({ error: 'WhatsApp instance not configured' }, { status: 400 });
    }

    const result = await sendWhatsAppMessage(number, text, instance.instance_name);

    if (result.status === 'SENT') {
      return NextResponse.json({ success: true, response: result.response });
    } else {
      return NextResponse.json({ error: result.error || 'Failed to send message' }, { status: 500 });
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
