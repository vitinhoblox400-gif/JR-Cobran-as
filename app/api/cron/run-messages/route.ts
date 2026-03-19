import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format, addDays } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

const TIMEZONE = 'America/Sao_Paulo';

export async function GET(req: NextRequest) {
  // 0. Security check
  const authHeader = req.headers.get('authorization');
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';
  
  let isAuthorized = false;

  // Check for CRON_SECRET or Vercel Cron
  if (isVercelCron || (process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`)) {
    isAuthorized = true;
  }

  // If not authorized by secret, check for Supabase session (manual run from admin)
  if (!isAuthorized) {
    const supabase = await createServerClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      isAuthorized = true;
    }
  }

  if (!isAuthorized) {
    console.error('[Cron Unauthorized]: Missing or invalid secret, and no active session');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[Cron Error]: Supabase credentials missing');
    return NextResponse.json({ error: 'Supabase credentials missing' }, { status: 500 });
  }

  if (!process.env.EVOLUTION_API_URL || !process.env.EVOLUTION_API_KEY) {
    console.error('[Cron Error]: Evolution API credentials missing');
    return NextResponse.json({ error: 'Evolution API credentials missing' }, { status: 500 });
  }

  const now = toZonedTime(new Date(), TIMEZONE);
  const todayStr = format(now, 'yyyy-MM-dd');
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();

  console.log(`[Cron Run] Time: ${format(now, 'HH:mm:ss')}, Date: ${todayStr}`);

  const TEMPLATE_OFFSETS: Record<string, number> = {
    'before_due_2d': 2,
    'before_due_1d': 1,
    'before_due': 2,
    'due_today': 0,
    'after_due_1d': -1,
    'after_due_3d': -3,
    'after_due_7d': -7,
    'after_due': -2,
  };

  const results = {
    accounts_processed: 0,
    messages_sent: 0,
    errors: 0,
    details: [] as any[],
  };

  try {
    // 1. Fetch all accounts with connected WhatsApp instances
    const { data: accounts, error: accError } = await supabaseAdmin
      .from('whatsapp_instances')
      .select('account_id, instance_name')
      .eq('status', 'connected');

    if (accError) throw accError;

    for (const account of (accounts || [])) {
      results.accounts_processed++;
      const accountId = account.account_id;
      const instanceName = account.instance_name;

      // 2. Fetch templates for this account
      const { data: templates } = await supabaseAdmin
        .from('message_templates')
        .select('*')
        .eq('account_id', accountId);
      
      const templateMap = (templates || []).reduce((acc, t) => ({ ...acc, [t.key]: t.text }), {} as Record<string, string>);

      // 3. Fetch all pending invoices for this account
      const { data: invoices, error: invError } = await supabaseAdmin
        .from('invoices')
        .select('*, customers(*)')
        .eq('account_id', accountId)
        .eq('status', 'pending');

      if (invError) continue;

      for (const invoice of (invoices || [])) {
        const kind = invoice.scheduled_template_key || 'before_due';
        const scheduledTime = invoice.scheduled_time || '09:00:00';
        const [sHour, sMinute] = scheduledTime.split(':').map(Number);
        
        // Only process if it's the scheduled time or later
        if (currentHour < sHour || (currentHour === sHour && currentMinute < sMinute)) {
          console.log(`[Cron Skip] Invoice ${invoice.id}: Scheduled for ${scheduledTime}, current time ${currentHour}:${currentMinute}`);
          continue;
        }

        const offset = TEMPLATE_OFFSETS[kind] ?? 0;
        const targetDate = format(addDays(now, offset), 'yyyy-MM-dd');

        // Check if today is the day to send this reminder
        if (invoice.due_date !== targetDate) continue;

        const templateText = templateMap[kind];
        if (!templateText) continue;

        // 4. Idempotency check
        const { data: existingLog } = await supabaseAdmin
          .from('message_logs')
          .select('id')
          .eq('account_id', accountId)
          .eq('invoice_id', invoice.id)
          .eq('kind', kind)
          .gte('created_at', todayStr + 'T00:00:00Z')
          .limit(1)
          .single();

        if (existingLog) continue;

        // 5. Prepare message
        const variables = {
          nome: invoice.customers.name,
          descricao: invoice.description,
          valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
          data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
        };

        const message = replaceVariables(templateText, variables);

        // 6. Send message
        const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message, instanceName);

        // 7. Log result
        await supabaseAdmin.from('message_logs').insert({
          account_id: accountId,
          invoice_id: invoice.id,
          customer_id: invoice.customer_id,
          kind,
          phone: invoice.customers.phone,
          message,
          status: sendResult.status,
          error: sendResult.error || null,
          response: sendResult.response,
        });

        if (sendResult.status === 'SENT') {
          results.messages_sent++;
        } else {
          results.errors++;
        }
      }
    }

    return NextResponse.json(results);
  } catch (error: any) {
    console.error('[Cron Error]:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
