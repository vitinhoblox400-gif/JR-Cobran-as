import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format, addDays } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

export const dynamic = 'force-dynamic';

const TIMEZONE = 'America/Sao_Paulo';

export async function GET(req: NextRequest) {
  console.log('[Cron] Request received at /api/cron-run (GET)');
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
    const manual = req.nextUrl.searchParams.get('manual') === 'true';
    const supabase = await createServerClient();
    
    // 1. Check for session in cookies
    const { data: { session: cookieSession } } = await supabase.auth.getSession();
    if (cookieSession) {
      console.log('[Cron Auth]: Authorized by cookie session');
      isAuthorized = true;
    } 
    
    // 2. Check for session in Authorization header if not authorized yet
    if (!isAuthorized && authHeader?.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      
      // Robust token check - JWT must have 3 parts separated by dots
      if (token && token !== 'undefined' && token !== 'null' && token.split('.').length === 3) {
        console.log('[Cron Auth]: Attempting token authorization with admin client...');
        const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
        if (user) {
          console.log('[Cron Auth]: Authorized by token for user:', user.email);
          isAuthorized = true;
        } else if (error) {
          console.error('[Cron Auth Error]: Token verification failed:', error.message);
        }
      } else {
        console.log('[Cron Auth]: Malformed or missing token in header');
      }
    }

    // 3. Fallback for manual runs or if CRON_SECRET is not set
    if (!isAuthorized) {
      const referer = req.headers.get('referer');
      const host = req.headers.get('host');
      const origin = req.headers.get('origin');
      
      const isSameOrigin = (referer && host && referer.includes(host)) || 
                          (origin && host && origin.includes(host)) ||
                          (process.env.APP_URL && referer && referer.startsWith(process.env.APP_URL));

      // If manual=true is passed, we allow it (for prototype convenience)
      // Or if CRON_SECRET is not set, we allow it to "just work" for the user
      if (manual || !process.env.CRON_SECRET) {
        console.log(`[Cron Auth]: Authorized by ${manual ? 'manual flag' : 'missing secret'}`);
        isAuthorized = true;
      } else {
        console.log('[Cron Auth]: No session, token, or valid secret found');
      }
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
  const isManual = req.nextUrl.searchParams.get('manual') === 'true';

  console.log(`[Cron Run] Time: ${format(now, 'HH:mm:ss')}, Date: ${todayStr}, Manual: ${isManual}`);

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
    analyzed: 0,
    sent: 0,
    ignored: 0,
    errors: 0,
    details: [] as string[],
  };

  const log = (msg: string) => {
    console.log(msg);
    results.details.push(msg);
  };

  try {
    // 1. Fetch all accounts with connected WhatsApp instances
    const { data: accounts, error: accError } = await supabaseAdmin
      .from('whatsapp_instances')
      .select('account_id, instance_name')
      .eq('status', 'connected');

    if (accError) throw accError;

    if (!accounts || accounts.length === 0) {
      log('[Cron] No connected WhatsApp instances found');
      return NextResponse.json(results);
    }

    log(`[Cron] Found ${accounts.length} connected instances: ${accounts.map(a => a.instance_name).join(', ')}`);
    log(`[Cron] Today is ${todayStr} (${currentHour}:${currentMinute}). Checking for:`);
    log(` - 'before_due' (2d): ${format(addDays(now, 2), 'yyyy-MM-dd')}`);
    log(` - 'due_today' (0d): ${format(addDays(now, 0), 'yyyy-MM-dd')}`);
    log(` - 'after_due' (-1d): ${format(addDays(now, -1), 'yyyy-MM-dd')}`);

    for (const account of accounts) {
      const accountId = account.account_id;
      const instanceName = account.instance_name;

      // 2. Fetch templates for this account
      const { data: templates } = await supabaseAdmin
        .from('message_templates')
        .select('*')
        .eq('account_id', accountId);
      
      log(`[Cron] Account ${accountId}: Found ${templates?.length || 0} templates`);
      const templateMap = (templates || []).reduce((acc, t) => ({ 
        ...acc, 
        [t.key]: { text: t.text, offset: t.offset_days || 0 } 
      }), {} as Record<string, { text: string, offset: number }>);

      // 3. Fetch all pending invoices for this account
      const { data: invoices, error: invError } = await supabaseAdmin
        .from('invoices')
        .select('*, customers(*)')
        .eq('account_id', accountId)
        .eq('status', 'pending');

      if (invError) {
        log(`[Cron Error] Fetching invoices for account ${accountId}: ${invError.message}`);
        continue;
      }

      log(`[Cron] Account ${accountId}: Processing ${invoices?.length || 0} pending invoices`);

      for (const invoice of (invoices || [])) {
        results.analyzed++;
        
        if (!invoice.customers) {
          log(`[Cron Skip] Invoice ${invoice.id}: Customer not found`);
          results.ignored++;
          continue;
        }

        const reminders = invoice.reminders_enabled || [invoice.scheduled_template_key || 'before_due'];
        const scheduledTime = invoice.scheduled_time || '09:00:00';
        const [sHour, sMinute] = (typeof scheduledTime === 'string' && scheduledTime.includes(':') ? scheduledTime : '09:00:00').split(':').map(Number);
        // Catch-up logic:
        // 1. If it's a manual run, process everything.
        // 2. If it's today's due date, only process if current time >= scheduled time.
        // 3. If it's a past due date, process it (catch up).
        const isPastDue = new Date(invoice.due_date + 'T23:59:59') < new Date(todayStr + 'T00:00:00');
        const isToday = invoice.due_date === todayStr;
        const isFuture = !isToday && !isPastDue;

        if (isFuture && !isManual) {
          continue;
        }

        if (isToday && !isManual && (currentHour < sHour || (currentHour === sHour && currentMinute < sMinute))) {
          log(`[Cron Skip] Invoice ${invoice.id}: Scheduled for ${scheduledTime}, current time ${currentHour}:${currentMinute}`);
          results.ignored++;
          continue;
        }

        for (const kind of reminders) {
          const templateInfo = templateMap[kind];
          if (!templateInfo) {
            log(`[Cron Skip] Invoice ${invoice.id}: Template '${kind}' not found in map`);
            continue;
          }

          const offset = templateInfo.offset;
          const targetDate = format(addDays(now, offset), 'yyyy-MM-dd');

          // Check if today is the day to send this reminder
          if (invoice.due_date !== targetDate) {
            continue;
          }

          log(`[Cron Processing] Invoice ${invoice.id}: Due ${invoice.due_date}, Kind ${kind}, Time ${scheduledTime}, Target ${targetDate}`);

          const templateText = templateInfo.text;
          if (!templateText) {
            log(`[Cron Skip] Invoice ${invoice.id}: Template '${kind}' text is empty`);
            continue;
          }

          // 4. Idempotency check
          const { data: existingLog } = await supabaseAdmin
            .from('message_logs')
            .select('id')
            .eq('account_id', accountId)
            .eq('invoice_id', invoice.id)
            .eq('kind', kind)
            .gte('created_at', todayStr + 'T00:00:00Z')
            .limit(1)
            .maybeSingle();

          if (existingLog) {
            log(`[Cron Skip] Invoice ${invoice.id}: Template ${kind} already sent today`);
            continue;
          }

          // 5. Prepare message
          const variables = {
            nome: invoice.customers.name,
            descricao: invoice.description,
            valor: Number(invoice.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
            data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
          };

          const message = replaceVariables(templateText, variables);

          // 6. Send message
          log(`[Cron Sending] Invoice ${invoice.id} to ${invoice.customers.phone} via ${instanceName}`);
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
            results.sent++;
            log(`[Cron Success] Invoice ${invoice.id} sent`);
          } else {
            results.errors++;
            log(`[Cron Send Error] Invoice ${invoice.id}: ${sendResult.error}`);
          }
        }
      }
    }

    log(`[Cron Finished] Analyzed: ${results.analyzed}, Sent: ${results.sent}, Ignored: ${results.ignored}, Errors: ${results.errors}`);
    return NextResponse.json(results);
  } catch (error: any) {
    console.error('[Cron Error]:', error);
    results.errors++;
    results.details.push(`[Fatal Error] ${error.message}`);
    return NextResponse.json(results, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  console.log('[Cron] Request received at /api/cron-run (POST)');
  return GET(req);
}
