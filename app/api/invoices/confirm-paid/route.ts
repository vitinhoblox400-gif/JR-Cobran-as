import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format } from 'date-fns';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const { invoiceId } = await req.json();

    if (!invoiceId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }

    // 1. Fetch invoice and customer
    const { data: invoice, error: invError } = await supabase
      .from('invoices')
      .select('*, customers(*)')
      .eq('id', invoiceId)
      .single();

    if (invError || !invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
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
      .single();

    if (template) {
      const variables = {
        nome: invoice.customers.name,
        descricao: invoice.description,
        valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
      };

      const message = replaceVariables(template.text, variables);
      const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message);

      // 4. Log result
      await supabase.from('message_logs').insert({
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
