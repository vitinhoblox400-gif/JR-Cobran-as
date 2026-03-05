import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendTemplateMessage, sendFreeTextMessage } from '@/lib/whatsapp';
import { format, parseISO } from 'date-fns';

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
      .eq('event_type', 'PAID')
      .single();

    if (template && template.is_active && invoice.customers.opt_in) {
      const customer = invoice.customers;
      const variables = {
        nome: customer.name,
        descricao: invoice.description,
        valor: invoice.amount.toString(),
      };

      let sendResult;
      if (template.template_name) {
        // Try template
        sendResult = await sendTemplateMessage({
          to: customer.phone,
          templateName: template.template_name,
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: variables.nome },
                { type: 'text', text: variables.descricao },
                { type: 'text', text: variables.valor },
              ],
            },
          ],
        });
      } else {
        // Fallback to free text if within 24h window or just log
        // Note: Free text only works if customer messaged us in last 24h
        const text = template.body_text
          .replace('{{nome}}', variables.nome)
          .replace('{{descricao}}', variables.descricao)
          .replace('{{valor}}', variables.valor);
        
        sendResult = await sendFreeTextMessage(customer.phone, text);
      }

      // Log
      await supabaseAdmin.from('message_logs').insert({
        invoice_id: invoice.id,
        event_type: 'PAID',
        status: sendResult.status,
        response_payload: sendResult.response,
      });
    }

    return NextResponse.json({ success: true, invoice });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
