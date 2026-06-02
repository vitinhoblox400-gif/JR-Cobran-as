import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { safeInsertMessageLog } from '@/lib/supabase/safe-log';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // 1. Update invoice status
    const { data: invoice, error: updateError } = await supabaseAdmin
      .from('invoices')
      .update({ status: 'paid' })
      .eq('id', id)
      .select('*, customers(*)')
      .single();

    if (updateError) throw updateError;

    // 2. Get PAID template
    const { data: template } = await supabaseAdmin
      .from('message_templates')
      .select('*')
      .eq('key', 'paid')
      .single();

    if (template && invoice.customers.opt_in) {
      const customer = invoice.customers;
      
      // Prepare message text by replacing placeholders
      const messageText = template.text
        .replace('{{nome}}', customer.name)
        .replace('{{descricao}}', invoice.description)
        .replace('{{valor}}', Number(invoice.amount).toFixed(2));

      // Send via Evolution API
      const sendResult = await sendWhatsAppMessage(customer.phone, messageText);

      // Log
      const { error: insertError } = await safeInsertMessageLog(supabaseAdmin, {
        invoice_id: invoice.id,
        customer_id: customer.id,
        kind: 'paid',
        phone: customer.phone,
        message: messageText,
        status: sendResult.status,
        response: sendResult.response,
        error: sendResult.status === 'FAILED' ? JSON.stringify(sendResult.response) : null,
      });

      if (insertError) {
        console.error(`[Pay Route DB Error] Failed to write log: ${insertError.message}`);
      }
    }

    return NextResponse.json({ success: true, invoice });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
