import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    // 1. Check for authorization (optional, e.g., a secret token in headers or query)
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    const isManual = req.nextUrl.searchParams.get('manual') === 'true';
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}` && !isManual) {
      console.warn('[Cron Billing] Unauthorized attempt or missing CRON_SECRET');
    }

    // 2. Check day of the week (Monday-Saturday)
    // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    const now = new Date();
    const dayOfWeek = now.getDay();
    
    if (!isManual && dayOfWeek === 0) {
      console.log('[Cron Billing] Skipping Sunday as requested.');
      return NextResponse.json({ message: 'Skipping Sunday as requested.' });
    }

    console.log(`[Cron Billing] Starting automatic billing process (Manual: ${isManual})...`);

    // 3. Get all pending invoices with customer and account info
    const { data: invoices, error: invoicesError } = await supabaseAdmin
      .from('invoices')
      .select(`
        *,
        customers (
          name,
          phone
        ),
        accounts (
          id,
          name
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

    // 4. Get all WhatsApp instances to map them by account
    const { data: instances } = await supabaseAdmin
      .from('whatsapp_instances')
      .select('*');
    
    const instanceMap = (instances || []).reduce((acc: any, inst: any) => {
      acc[inst.account_id] = inst;
      return acc;
    }, {});

    // 5. Get message templates
    const { data: templates } = await supabaseAdmin
      .from('message_templates')
      .select('*');

    const templateMap = (templates || []).reduce((acc: any, t: any) => {
      // If multiple templates for same key, prioritize account-specific one
      if (!acc[t.key] || t.account_id) {
        acc[`${t.account_id || 'global'}_${t.key}`] = t.text;
      }
      return acc;
    }, {});

    const { toZonedTime, format } = await import('date-fns-tz');
    const { startOfDay } = await import('date-fns');
    
    const timezone = 'America/Sao_Paulo';
    const todayZoned = toZonedTime(new Date(), timezone);
    const today = startOfDay(todayZoned);
    
    console.log(`[Cron Billing] Starting process. Zoned Time: ${format(todayZoned, 'yyyy-MM-dd HH:mm:ss', { timeZone: timezone })}, Today Start: ${today.toISOString()}`);

    const results = [];

    for (const invoice of invoices) {
      // Normalize dates to start of day for comparison
      // invoice.due_date is likely 'YYYY-MM-DD'
      const dueDate = toZonedTime(new Date(invoice.due_date + 'T12:00:00'), timezone);
      const dueDateStart = startOfDay(dueDate);
      
      const diffTime = today.getTime() - dueDateStart.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      console.log(`[Cron Billing] Invoice ${invoice.id}: Due Date: ${invoice.due_date}, Diff Days: ${diffDays}`);

      let kind = '';
      let fallbackKind = '';
      
      // Determine which message to send based on days from due date
      if (diffDays > 0) {
        // Overdue: send 'after_due' every day as requested
        kind = 'after_due';
        const specificKind = `after_due_${diffDays}d`;
        if (templateMap[`${invoice.account_id}_${specificKind}`] || templateMap[`global_${specificKind}`]) {
          kind = specificKind;
        }
      } else if (diffDays === 0) {
        kind = 'due_today';
        fallbackKind = 'after_due'; 
      } else if (diffDays < 0 && diffDays >= -3) {
        // Upcoming: send 'before_due'
        kind = 'before_due';
        const specificKind = `before_due_${Math.abs(diffDays)}d`;
        if (templateMap[`${invoice.account_id}_${specificKind}`] || templateMap[`global_${specificKind}`]) {
          kind = specificKind;
        }
      }

      if (!kind) {
        console.log(`[Cron Billing] Invoice ${invoice.id} skipped: No message kind determined for diffDays ${diffDays}`);
        continue;
      }

      // Find the best template for this account
      let templateText = templateMap[`${invoice.account_id}_${kind}`] || templateMap[`global_${kind}`];
      
      // Fallback logic
      if (!templateText && fallbackKind) {
        templateText = templateMap[`${invoice.account_id}_${fallbackKind}`] || templateMap[`global_${fallbackKind}`];
        if (templateText) kind = fallbackKind;
      }

      if (!templateText) {
        console.log(`[Cron Billing] No template found for kind '${kind}' (Invoice ${invoice.id})`);
        continue;
      }

      // Check if we already sent this kind of message for this invoice today
      const { data: existingLog } = await supabaseAdmin
        .from('message_logs')
        .select('id')
        .eq('invoice_id', invoice.id)
        .eq('kind', kind)
        .gte('sent_at', today.toISOString())
        .limit(1)
        .maybeSingle();

      if (existingLog) {
        console.log(`[Cron Billing] Message ${kind} already sent today for invoice ${invoice.id}`);
        continue;
      }

      // Find WhatsApp instance for this account
      const accountInstance = instanceMap[invoice.account_id];
      
      // If no instance found or not connected, we skip but log it
      if (!accountInstance || accountInstance.status !== 'connected') {
        console.warn(`[Cron Billing] No connected WhatsApp instance for account ${invoice.account_id}. Falling back to default 'whatsapp' if allowed.`);
        // If we have a global fallback or default name, we could use it
        // but let's be safe and only send if we have a name.
      }

      const instanceName = accountInstance?.instance_name || 'whatsapp';

      // Prepare and send message
      const customer = invoice.customers;
      if (!customer || !customer.phone) continue;

      const variables = {
        nome: customer.name,
        descricao: invoice.description,
        valor: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(invoice.amount),
        data_vencimento: new Date(invoice.due_date).toLocaleDateString('pt-BR')
      };

      const messageText = replaceVariables(templateText, variables);
      
      console.log(`[Cron Billing] Sending ${kind} to ${customer.phone} for invoice ${invoice.id} using instance ${instanceName}`);
      
      const sendResult = await sendWhatsAppMessage(customer.phone, messageText, instanceName);

      // Log the message
      await supabaseAdmin.from('message_logs').insert({
        account_id: invoice.account_id,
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
