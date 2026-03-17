import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { getAccount } from '@/lib/supabase/account';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const accountData = await getAccount(supabase);
    if (!accountData || !accountData.account) {
      return NextResponse.json({ error: 'Unauthorized', details: accountData?.error }, { status: 401 });
    }

    const { accountId } = accountData;
    const { number, text } = await req.json();

    if (!number || !text) {
      return NextResponse.json({ error: 'Number and text are required' }, { status: 400 });
    }

    // Use helper to get instance name (defaults to 'whatsapp' if not in DB)
    const { getWhatsAppInstance } = await import('@/lib/supabase/whatsapp');
    const instanceName = await getWhatsAppInstance(supabase, accountId);

    // Ensure we have a record in the database so we don't get 'not configured' errors
    // We use upsert to make sure the record exists with at least the default name
    await supabase.from('whatsapp_instances').upsert({
      account_id: accountId,
      instance_name: instanceName,
      updated_at: new Date().toISOString()
    }, { onConflict: 'account_id' });

    const result = await sendWhatsAppMessage(number, text, instanceName);

    if (result.status === 'SENT') {
      return NextResponse.json({ success: true, response: result.response });
    } else {
      return NextResponse.json({ error: result.error || 'Failed to send message' }, { status: 500 });
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
