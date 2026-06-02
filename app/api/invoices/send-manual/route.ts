import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format } from 'date-fns';
import { getAccount } from '@/lib/supabase/account';
import { getWhatsAppInstance } from '@/lib/supabase/whatsapp';
import { safeInsertMessageLog } from '@/lib/supabase/safe-log';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { account, user } = await getAccount(supabase);
    if (!account) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { invoiceId, templateKey, customMessage } = await req.json();

    if (!invoiceId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }

    // 1. Fetch invoice and customer
    // We use supabaseAdmin here to handle cases where account_id might be NULL (legacy/migration)
    // but we strictly validate ownership immediately after.
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    console.log(`[Manual Send] Fetching invoice ${invoiceId}`);
    const { data: invoice, error: invError } = await supabaseAdmin
      .from('invoices')
      .select('*, customers(*)')
      .eq('id', invoiceId)
      .single();

    if (invError || !invoice) {
      console.error(`[Manual Send] Invoice not found: ${invError?.message}`);
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Security check: If invoice has an account_id, it MUST match the current user's account
    if (invoice.account_id && invoice.account_id !== account.id) {
      console.warn(`[Manual Send] Unauthorized access attempt: User ${user?.id || 'unknown'} (Account ${account.id}) tried to access Invoice ${invoiceId} (Account ${invoice.account_id})`);
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Migration helper: If invoice has no account_id, assign it to the current account
    if (!invoice.account_id) {
      console.log(`[Manual Send] Assigning unowned invoice ${invoiceId} to account ${account.id}`);
      await supabaseAdmin
        .from('invoices')
        .update({ account_id: account.id })
        .eq('id', invoiceId);
    }

    let message = customMessage;

    // If no custom message provided, use template
    if (!message) {
      if (!templateKey) {
        return NextResponse.json({ error: 'Template key or custom message is required' }, { status: 400 });
      }

      console.log(`[Manual Send] Fetching template ${templateKey}`);
      const { data: template, error: tempError } = await supabase
        .from('message_templates')
        .select('*')
        .eq('key', templateKey)
        .eq('account_id', account.id)
        .single();

      if (tempError || !template) {
        console.error(`[Manual Send] Template not found: ${templateKey}`);
        return NextResponse.json({ error: `Template '${templateKey}' not found. Please initialize templates.` }, { status: 404 });
      }

      const variables = {
        nome: invoice.customers.name,
        descricao: invoice.description,
        valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
      };

      message = replaceVariables(template.text, variables);
    }

    console.log(`[Manual Send] Sending message to ${invoice.customers.phone}: ${message.substring(0, 50)}...`);

    // 4. Send message
    const instanceName = await getWhatsAppInstance(supabase, account.id);
    const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message, instanceName);
    console.log(`[Manual Send] Send result: ${sendResult.status}`, sendResult.error || '');

    // 5. Log result
    const { error: insertError } = await safeInsertMessageLog(supabase, {
      account_id: account.id,
      invoice_id: invoice.id,
      customer_id: invoice.customer_id,
      kind: templateKey || 'manual_custom',
      phone: invoice.customers.phone,
      message,
      status: sendResult.status,
      error: sendResult.error || null,
      response: sendResult.response,
    });

    if (insertError) {
      console.error(`[Manual Send DB Error] Failed to write log: ${insertError.message}`);
    }

    if (sendResult.status === 'SENT') {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ error: sendResult.error }, { status: 500 });
    }
  } catch (error: any) {
    console.error('[Manual Send Error]:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
