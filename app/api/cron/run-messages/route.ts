import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendWhatsAppMessage, replaceVariables } from '@/lib/whatsapp';
import { format, addDays, subDays } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TIMEZONE = 'America/Sao_Paulo';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const secret = searchParams.get('secret') || req.headers.get('x-cron-secret');

  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = toZonedTime(new Date(), TIMEZONE);
  const todayStr = format(now, 'yyyy-MM-dd');

  // Dates for triggers
  const beforeDueTarget = format(addDays(now, 2), 'yyyy-MM-dd'); // Invoices due in 2 days
  const afterDueTarget = format(subDays(now, 2), 'yyyy-MM-dd');  // Invoices due 2 days ago

  const results = {
    analyzed: 0,
    sent: 0,
    ignored: 0,
    errors: 0,
    details: [] as any[],
  };

  try {
    // 1. Fetch templates
    const { data: templates } = await supabase.from('message_templates').select('*');
    const templateMap = (templates || []).reduce((acc, t) => ({ ...acc, [t.key]: t.text }), {} as Record<string, string>);

    // 2. Fetch relevant invoices
    // We need invoices where due_date is beforeDueTarget OR afterDueTarget
    const { data: invoices, error: invError } = await supabase
      .from('invoices')
      .select('*, customers(*)')
      .or(`due_date.eq.${beforeDueTarget},due_date.eq.${afterDueTarget}`)
      .eq('status', 'pending');

    if (invError) throw invError;

    results.analyzed = invoices?.length || 0;

    for (const invoice of (invoices || [])) {
      const kind = invoice.due_date === beforeDueTarget ? 'before_due' : 'after_due';
      const templateText = templateMap[kind];

      if (!templateText) {
        results.ignored++;
        continue;
      }

      // 3. Idempotency check: Has this kind been sent for this invoice today?
      const { data: existingLog } = await supabase
        .from('message_logs')
        .select('id')
        .eq('invoice_id', invoice.id)
        .eq('kind', kind)
        .gte('created_at', todayStr + 'T00:00:00Z')
        .limit(1)
        .single();

      if (existingLog) {
        results.ignored++;
        continue;
      }

      // 4. Prepare message
      const variables = {
        nome: invoice.customers.name,
        descricao: invoice.description,
        valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        data_vencimento: format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy'),
      };

      const message = replaceVariables(templateText, variables);

      // 5. Send message
      const sendResult = await sendWhatsAppMessage(invoice.customers.phone, message);

      // 6. Log result
      await supabase.from('message_logs').insert({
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
      } else {
        results.errors++;
      }
    }

    return NextResponse.json(results);
  } catch (error: any) {
    console.error('[Cron Error]:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
