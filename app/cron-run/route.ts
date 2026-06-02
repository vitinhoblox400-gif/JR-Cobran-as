import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format, addDays } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { safeInsertMessageLog } from '@/lib/supabase/safe-log';

export const dynamic = 'force-dynamic';

const TIMEZONE = 'America/Sao_Paulo';

export async function GET(req: NextRequest) {
  console.log('[Cron] Request received at /cron-run (GET)');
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
    // 1. Fetch available accounts and their WhatsApp instances
    // We fetch any records from whatsapp_instances. If empty, we fall back to all accounts to maximize reliability.
    const { data: instances, error: accError } = await supabaseAdmin
      .from('whatsapp_instances')
      .select('account_id, instance_name, status');

    if (accError) throw accError;

    let accountsToProcess: { account_id: string; instance_name: string }[] = [];

    if (instances && instances.length > 0) {
      log(`[Cron] Encontradas ${instances.length} instâncias mapeadas no banco.`);
      accountsToProcess = instances.map(i => ({
        account_id: i.account_id,
        instance_name: i.instance_name
      }));
    } else {
      // Fallback: If no instances exist in the table, let's fetch all active accounts
      // and use EVOLUTION_INSTANCE as the default instance name. This is crucial for local testing or initial setups where row is missing.
      const { data: dbAccounts, error: dbAccError } = await supabaseAdmin
        .from('accounts')
        .select('id');
      
      if (dbAccError) throw dbAccError;

      if (!dbAccounts || dbAccounts.length === 0) {
        log('[Cron Skip] Nenhuma conta de usuário ou instância de WhatsApp cadastrada no sistema.');
        return NextResponse.json(results);
      }

      const defaultInstance = process.env.EVOLUTION_INSTANCE || 'whatsapp';
      log(`[Cron Fallback] Nenhuma instância gravada encontrada. Usando a instância padrão "${defaultInstance}" do env para ${dbAccounts.length} contas.`);
      accountsToProcess = dbAccounts.map(a => ({
        account_id: a.id,
        instance_name: defaultInstance
      }));
    }

    log(`[Cron] Processando envios para as seguintes contas: ${accountsToProcess.map(a => `${a.account_id} (${a.instance_name})`).join(', ')}`);

    for (const account of accountsToProcess) {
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
      
      // Update last_cron_run for this account
      await supabaseAdmin.from('accounts').update({ last_cron_run: now.toISOString() }).eq('id', accountId);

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
        
        // Se a hora atual de hoje ainda não chegou na hora agendada, bloqueia o envio.
        // Se for execução manual, ignoramos a hora para permitir testes e processamento imediatos.
        const isTimeReached = isManual || currentHour > sHour || (currentHour === sHour && currentMinute >= sMinute);
        if (!isTimeReached) {
          log(`[Cron Skip] Invoice ${invoice.id}: Schedule is ${scheduledTime}, but current time is ${currentHour.toString().padStart(2, '0')}:${currentMinute.toString().padStart(2, '0')}. Time not reached yet.`);
          results.ignored++;
          continue;
        }

        // 1. Fetch already sent reminders of this invoice in one single query
        const { data: sentLogs, error: logFetchError } = await supabaseAdmin
          .from('message_logs')
          .select('kind')
          .eq('invoice_id', invoice.id);

        if (logFetchError) {
          log(`[Cron DB Error] Error fetching message_logs for invoice ${invoice.id}: ${logFetchError.message}`);
        }

        const sentKinds = new Set((sentLogs || []).map(l => l.kind));

        // 2. Build list of currently eligible, unsent reminders
        const eligibleReminders = [];

        for (const kind of reminders) {
          const templateInfo = templateMap[kind];
          if (!templateInfo) {
            log(`[Cron Skip] Invoice ${invoice.id}: Template '${kind}' not found in map`);
            continue;
          }

          if (sentKinds.has(kind)) {
            // Already sent previously
            log(`[Cron Skip] Invoice ${invoice.id}: '${kind}' reminder already sent previously.`);
            continue;
          }

          const offset = templateInfo.offset;
          // Calculate exact dispatch date: due_date minus offset_days (offset <= 0 adds days)
          const dispatchDate = format(addDays(new Date(invoice.due_date + 'T12:00:00Z'), -offset), 'yyyy-MM-dd');

          // Obsolete filter rules:
          // If today > due_date: pre-due (offset > 0) or due-day (offset == 0) reminders are obsolete.
          if (offset > 0 && todayStr > invoice.due_date) {
            log(`[Cron Skip] Invoice ${invoice.id}: '${kind}' reminder is obsolete (pre-due but invoice is past due).`);
            continue;
          }
          if (offset === 0 && todayStr > invoice.due_date) {
            log(`[Cron Skip] Invoice ${invoice.id}: '${kind}' reminder is obsolete (due today but invoice is past due).`);
            continue;
          }

          // If dispatch date is in the future, it's not due yet
          if (todayStr < dispatchDate) {
            log(`[Cron Skip] Invoice ${invoice.id}: '${kind}' reminder scheduled for ${dispatchDate} (today is ${todayStr}).`);
            continue;
          }

          eligibleReminders.push({
            kind,
            offset,
            dispatchDate,
            text: templateInfo.text,
          });
        }

        if (eligibleReminders.length === 0) {
          log(`[Cron Skip] Invoice ${invoice.id}: No eligible unsent reminders found.`);
          results.ignored++;
          continue;
        }

        // 3. Select the single best reminder to send (the one with the latest dispatchDate closest to today)
        // Sort descending: latest first
        eligibleReminders.sort((a, b) => b.dispatchDate.localeCompare(a.dispatchDate));
        const selectedReminder = eligibleReminders[0];

        log(`[Cron Processing] Invoice ${invoice.id}: Selected reminder '${selectedReminder.kind}' (Dispatch Date: ${selectedReminder.dispatchDate})`);

        // 4. Prepare message content
        const variables = {
          nome: invoice.customers.name,
          descricao: invoice.description,
          valor: Number(invoice.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
          data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
        };

        const message = replaceVariables(selectedReminder.text, variables);

        // 5. Anti-spam delay between individual dispatches
        if (results.sent > 0) {
          const delayMs = Math.floor(Math.random() * (5000 - 2000 + 1)) + 2000;
          log(`[Cron Anti-Spam] Aguardando ${delayMs}ms antes de enviar a próxima mensagem...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }

        // 6. Send message via WhatsApp API
        log(`[Cron Sending] Invoice ${invoice.id} to ${invoice.customers.phone} via ${instanceName}`);
        const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message, instanceName);

        // 7. Log result to database
        const { error: insertError } = await safeInsertMessageLog(supabaseAdmin, {
          account_id: accountId,
          invoice_id: invoice.id,
          customer_id: invoice.customer_id,
          kind: selectedReminder.kind,
          phone: invoice.customers.phone,
          message,
          status: sendResult.status,
          error: sendResult.error || null,
          response: sendResult.response,
        });

        if (insertError) {
          log(`[Cron Insert Log Warning] Falha ao gravar log no banco: ${insertError.message}`);
        } else {
          log(`[Cron Insert Log Success] Log gravado com sucesso no banco para faturamento!`);
        }

        if (sendResult.status === 'SENT') {
          results.sent++;
          log(`[Cron Success] Invoice ${invoice.id} sent`);
        } else {
          results.errors++;
          log(`[Cron Send Warning] Invoice ${invoice.id}: ${sendResult.error}`);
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
  console.log('[Cron] Request received at /cron-run (POST)');
  return GET(req);
}
