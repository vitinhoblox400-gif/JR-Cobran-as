import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getAccount } from '@/lib/supabase/account';

const DEFAULT_TEMPLATES = [
  { key: 'before_due', text: 'Olá {{nome}}, passando para lembrar que sua cobrança de {{descricao}} no valor de R$ {{valor}} vence em {{data_vencimento}}.', offset_days: 3 },
  { key: 'after_due', text: 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_vencimento}} e ainda consta em aberto. Assim que pagar, me avise.', offset_days: -1 },
  { key: 'before_due_2d', text: 'Olá {{nome}}, sua fatura de {{descricao}} no valor de {{valor}} vence em 2 dias ({{data_vencimento}}). Evite multas pagando em dia!', offset_days: 2 },
  { key: 'before_due_1d', text: 'Olá {{nome}}, lembrete: sua fatura de {{descricao}} vence amanhã, dia {{data_vencimento}}. Valor: {{valor}}.', offset_days: 1 },
  { key: 'due_today', text: 'Olá {{nome}}, sua fatura de {{descricao}} vence HOJE ({{data_vencimento}}). Valor: {{valor}}. Já realizou o pagamento?', offset_days: 0 },
  { key: 'after_due_1d', text: 'Olá {{nome}}, notamos que sua fatura de {{descricao}} ({{valor}}) venceu ontem. Caso já tenha pago, desconsidere.', offset_days: -1 },
  { key: 'after_due_3d', text: 'Olá {{nome}}, sua fatura de {{descricao}} está atrasada há 3 dias. Por favor, regularize seu débito de {{valor}} para evitar suspensão dos serviços.', offset_days: -3 },
  { key: 'after_due_7d', text: 'ATENÇÃO {{nome}}: Sua fatura de {{descricao}} está com 7 dias de atraso. Entre em contato urgente para negociar seu débito de {{valor}}.', offset_days: -7 },
  { key: 'paid_confirmation', text: 'Obrigado {{nome}}! Confirmamos o recebimento do seu pagamento referente a {{descricao}} no valor de {{valor}}. Tenha um ótimo dia!', offset_days: 0 },
];

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { account } = await getAccount(supabase);
    
    if (!account) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = account.id;

    // Clean up any old templates with NULL account_id to avoid duplicates and .single() errors
    // These are usually from the initial setup.sql and should be replaced by account-specific ones.
    await supabaseAdmin
      .from('message_templates')
      .delete()
      .is('account_id', null);

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY.includes('placeholder')) {
      console.error('[Seed] SUPABASE_SERVICE_ROLE_KEY is missing or placeholder');
      return NextResponse.json({ error: 'Configuração do servidor incompleta (Service Role Key)' }, { status: 500 });
    }

    console.log(`[Seed] Starting template initialization for account ${accountId}...`);
    
    const { data, error } = await supabaseAdmin
      .from('message_templates')
      .upsert(
        DEFAULT_TEMPLATES.map(t => ({
          account_id: accountId,
          key: t.key,
          text: t.text,
          offset_days: t.offset_days,
          updated_at: new Date().toISOString()
        })),
        { onConflict: 'account_id,key' }
      )
      .select();

    if (error) {
      console.error('[Seed] Error during upsert:', error);
      throw error;
    }

    return NextResponse.json({ 
      success: true, 
      count: data?.length || 0,
      message: 'Templates inicializados com sucesso' 
    });
  } catch (error: any) {
    console.error('[Seed] Fatal error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
