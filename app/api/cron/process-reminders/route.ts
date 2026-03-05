import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendTemplateMessage } from '@/lib/whatsapp';
import { format, addDays, isSameDay, parseISO } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  // Security check: In production, you'd check for a CRON_SECRET header
  const authHeader = request.headers.get('authorization');
  // if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
  //   return new Response('Unauthorized', { status: 401 });
  // }

  try {
    // 1. Get active templates
    const { data: templates } = await supabaseAdmin
      .from('message_templates')
      .select('*')
      .eq('is_active', true);

    if (!templates || templates.length === 0) {
      return NextResponse.json({ message: 'No active templates found' });
    }

    // 2. Get open invoices with customer data
    const { data: invoices } = await supabaseAdmin
      .from('invoices')
      .select(`
        *,
        customers (
          id, name, phone, timezone, opt_in
        )
      `)
      .eq('status', 'open');

    if (!invoices || invoices.length === 0) {
      return NextResponse.json({ message: 'No open invoices to process' });
    }

    const results = [];

    for (const invoice of invoices) {
      const customer = invoice.customers;
      if (!customer || !customer.opt_in) continue;

      const userTimezone = customer.timezone || 'America/Sao_Paulo';
      const today = toZonedTime(new Date(), userTimezone);
      const dueDate = parseISO(invoice.due_date);

      for (const template of templates) {
        // Calculate target date for this template
        // e.g., if offset is -3, target is 3 days before due date
        const targetDate = addDays(dueDate, template.days_offset);

        if (isSameDay(today, targetDate)) {
          // Check if already sent (Idempotency)
          const { data: existingLog } = await supabaseAdmin
            .from('message_logs')
            .select('id')
            .eq('invoice_id', invoice.id)
            .eq('event_type', template.event_type)
            .single();

          if (existingLog) continue;

          // Prepare message
          const variables = {
            nome: customer.name,
            descricao: invoice.description,
            valor: invoice.amount.toString(),
            data_venc: format(dueDate, 'dd/MM/yyyy'),
            dias: Math.abs(template.days_offset).toString(),
          };

          let sendResult;
          if (template.template_name) {
            // Real send via Template
            // Mapping variables to Meta format (order matters in your Meta template)
            // Example: {{1}} = nome, {{2}} = descricao, {{3}} = valor...
            const components = [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: variables.nome },
                  { type: 'text', text: variables.descricao },
                  { type: 'text', text: variables.valor },
                  { type: 'text', text: variables.data_venc },
                ],
              },
            ];
            sendResult = await sendTemplateMessage({
              to: customer.phone,
              templateName: template.template_name,
              components,
            });
          } else {
            // Draft mode: just log it
            sendResult = { status: 'DRAFT', response: { message: 'No template_name configured. Message text would be: ' + template.body_text } };
          }

          // Log the attempt
          await supabaseAdmin.from('message_logs').insert({
            invoice_id: invoice.id,
            event_type: template.event_type,
            status: sendResult.status,
            response_payload: sendResult.response,
          });

          results.push({
            invoice_id: invoice.id,
            customer: customer.name,
            event: template.event_type,
            status: sendResult.status,
          });
        }
      }
    }

    return NextResponse.json({ processed: results.length, details: results });
  } catch (error: any) {
    console.error('Cron Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
