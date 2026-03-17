import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format } from 'date-fns';
import { getAccount } from '@/lib/supabase/account';
import { getWhatsAppInstance } from '@/lib/supabase/whatsapp';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { account, user } = await getAccount(supabase);
    if (!account) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { invoiceId } = await req.json();

    if (!invoiceId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }

    // 1. Fetch invoice and customer
    // We use supabaseAdmin here to handle cases where account_id might be NULL (legacy/migration)
    // but we strictly validate ownership immediately after.
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    const { data: invoice, error: invError } = await supabaseAdmin
      .from('invoices')
      .select('*, customers(*)')
      .eq('id', invoiceId)
      .single();

    if (invError || !invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Security check: If invoice has an account_id, it MUST match the current user's account
    if (invoice.account_id && invoice.account_id !== account.id) {
      console.warn(`[Confirm Paid] Unauthorized access attempt: User ${user?.id || 'unknown'} (Account ${account.id}) tried to access Invoice ${invoiceId} (Account ${invoice.account_id})`);
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Migration helper: If invoice has no account_id, assign it to the current account
    if (!invoice.account_id) {
      console.log(`[Confirm Paid] Assigning unowned invoice ${invoiceId} to account ${account.id}`);
      await supabaseAdmin
        .from('invoices')
        .update({ account_id: account.id })
        .eq('id', invoiceId);
    }

    if (invoice.status === 'paid') {
      return NextResponse.json({ message: 'Invoice already paid' });
    }

    // 2. Update status
    const { error: updateError } = await supabase
      .from('invoices')
      .update({ status: 'paid' })
      .eq('id', invoiceId);

    if (updateError) throw updateError;

    // 3. Send confirmation message
    const { data: template } = await supabase
      .from('message_templates')
      .select('text')
      .eq('key', 'paid_confirmation')
      .eq('account_id', account.id)
      .single();

    if (template) {
      const variables = {
        nome: invoice.customers.name,
        descricao: invoice.description,
        valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
      };

      const message = replaceVariables(template.text, variables);
      
      // Get instance name for this account
      const instanceName = await getWhatsAppInstance(supabase, account.id);
      const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message, instanceName);

      // 4. Log result
      await supabase.from('message_logs').insert({
        account_id: account.id,
        invoice_id: invoice.id,
        customer_id: invoice.customer_id,
        kind: 'paid_confirmation',
        phone: invoice.customers.phone,
        message,
        status: sendResult.status,
        error: sendResult.error || null,
        response: sendResult.response,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Confirm Paid Error]:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
