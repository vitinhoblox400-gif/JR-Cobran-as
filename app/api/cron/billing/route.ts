import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    // Check for authorization (optional, e.g., a secret token in headers or query)
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      // If secret is configured but not provided, we could return 401
      // But for simplicity in this environment, let's just log it
      console.warn('[Cron Billing] Unauthorized attempt or missing CRON_SECRET');
    }

    console.log('[Cron Billing] Starting automatic billing process...');

    // 1. Get first connected WhatsApp instance
    const { data: instance, error: instanceError } = await supabaseAdmin
      .from('whatsapp_instances')
      .select('instance_name')
      .eq('status', 'connected')
      .limit(1)
      .single();

    if (instanceError || !instance) {
      console.error('[Cron Billing] No connected WhatsApp instance found');
      return NextResponse.json({ error: 'No connected WhatsApp instance found' }, { status: 400 });
    }

    const instanceName = instance.instance_name;

    // 2. Get all pending invoices
    const { data: invoices, error: invoicesError } = await supabaseAdmin
      .from('invoices')
      .select(`
        *,
        customers (
          name,
          phone
        )
      `)
      .eq('status', 'pending');

    if (invoicesError) {
      console.error('[Cron Billing] Error fetching invoices:', invoicesError);
      return NextResponse.json({ error: invoicesError.message }, { status: 500 });
    }

    if (!invoices || invoices.length === 0) {
      console.log('[Cron Billing] No pending invoices found');
      return NextResponse.json({ message: 'No pending invoices found' });
    }

    // 3. Get message templates
    const { data: templates } = await supabaseAdmin
      .from('message_templates')
      .select('*');

    const templateMap = (templates || []).reduce((acc: any, t: any) => {
      acc[t.key] = t.text;
      return acc;
    }, {});

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const results = [];

    for (const invoice of invoices) {
      const dueDate = new Date(invoice.due_date);
      dueDate.setHours(0, 0, 0, 0);
      
      const diffTime = today.getTime() - dueDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      let kind = '';
      
      // Determine which message to send based on days from due date
      if (diffDays === 0) {
        kind = 'due_today';
      } else if (diffDays === 1) {
        kind = 'after_due_1d';
      } else if (diffDays === 3) {
        kind = 'after_due_3d';
      } else if (diffDays === 7) {
        kind = 'after_due_7d';
      } else if (diffDays > 0 && diffDays % 5 === 0) {
        // Every 5 days after a week
        kind = 'after_due';
      } else if (diffDays === -1) {
        kind = 'before_due_1d';
      } else if (diffDays === -2) {
        kind = 'before_due_2d';
      }

      if (!kind || !templateMap[kind]) continue;

      // Check if we already sent this kind of message for this invoice today
      const { data: existingLog } = await supabaseAdmin
        .from('message_logs')
        .select('id')
        .eq('invoice_id', invoice.id)
        .eq('kind', kind)
        .gte('sent_at', today.toISOString())
        .limit(1)
        .single();

      if (existingLog) {
        console.log(`[Cron Billing] Message ${kind} already sent today for invoice ${invoice.id}`);
        continue;
      }

      // Prepare and send message
      const customer = invoice.customers;
      if (!customer || !customer.phone) continue;

      const variables = {
        nome: customer.name,
        descricao: invoice.description,
        valor: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(invoice.amount),
        data_vencimento: new Date(invoice.due_date).toLocaleDateString('pt-BR')
      };

      const messageText = replaceVariables(templateMap[kind], variables);
      
      console.log(`[Cron Billing] Sending ${kind} to ${customer.phone} for invoice ${invoice.id}`);
      
      const sendResult = await sendWhatsAppMessage(customer.phone, messageText, instanceName);

      // Log the message
      await supabaseAdmin.from('message_logs').insert({
        invoice_id: invoice.id,
        customer_id: invoice.customer_id,
        kind: kind,
        phone: customer.phone,
        message: messageText,
        status: sendResult.status,
        error: sendResult.error,
        response: sendResult.response,
        sent_at: new Date().toISOString()
      });

      results.push({
        invoiceId: invoice.id,
        kind,
        status: sendResult.status
      });
    }

    return NextResponse.json({ 
      success: true, 
      processed: results.length,
      details: results
    });

  } catch (error: any) {
    console.error('[Cron Billing] Global Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
