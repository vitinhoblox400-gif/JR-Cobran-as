import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { format, isBefore, startOfDay, parseISO } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  // Security check: In production, you'd check for a CRON_SECRET header
  // const authHeader = request.headers.get('authorization');
  // if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
  //   return new Response('Unauthorized', { status: 401 });
  // }

  try {
    const timezone = 'America/Sao_Paulo';
    const now = toZonedTime(new Date(), timezone);
    const todayStr = format(now, 'yyyy-MM-dd');

    // 1. Get the overdue template
    const { data: template } = await supabaseAdmin
      .from('message_templates')
      .select('*')
      .eq('key', 'overdue')
      .eq('is_active', true)
      .single();

    const defaultTemplate = "Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_venc}}. Por favor, me avise quando pagar.";
    const bodyText = template?.text || defaultTemplate;

    // 2. Get pending invoices that are overdue
    const { data: invoices, error: invError } = await supabaseAdmin
      .from('invoices')
      .select(`
        *,
        customers (
          id, name, phone, opt_in
        )
      `)
      .eq('status', 'pending');

    if (invError) throw invError;

    if (!invoices || invoices.length === 0) {
      return NextResponse.json({ message: 'No pending invoices found' });
    }

    const results = [];

    for (const invoice of invoices) {
      const customer = invoice.customers;
      if (!customer || !customer.opt_in) continue;

      const dueDate = parseISO(invoice.due_date);
      
      // Check if overdue: due_date < today
      if (isBefore(startOfDay(dueDate), startOfDay(now))) {
        
        // 3. Idempotency: Check if already sent TODAY for this invoice
        const { data: existingLog } = await supabaseAdmin
          .from('message_logs')
          .select('id')
          .eq('invoice_id', invoice.id)
          .eq('status', 'SENT')
          .gte('created_at', todayStr + 'T00:00:00Z')
          .limit(1);

        if (existingLog && existingLog.length > 0) {
          console.log(`[Cron] Already sent today for invoice ${invoice.id}`);
          continue;
        }

        // 4. Prepare and send message
        const messageText = bodyText
          .replace('{{nome}}', customer.name)
          .replace('{{descricao}}', invoice.description)
          .replace('{{valor}}', Number(invoice.amount).toFixed(2))
          .replace('{{data_venc}}', format(dueDate, 'dd/MM/yyyy'));

        const sendResult = await sendWhatsAppMessage(customer.phone, messageText);

        // 5. Log the attempt
        await supabaseAdmin.from('message_logs').insert({
          invoice_id: invoice.id,
          customer_id: customer.id,
          event_type: 'overdue',
          status: sendResult.status,
          response: sendResult.response,
        });

        results.push({
          invoice_id: invoice.id,
          customer: customer.name,
          status: sendResult.status,
        });
      }
    }

    return NextResponse.json({ 
      processed: results.length, 
      details: results,
      timestamp: now.toISOString()
    });
  } catch (error: any) {
    console.error('Cron Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
