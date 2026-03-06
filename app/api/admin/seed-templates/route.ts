import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const DEFAULT_TEMPLATES = [
  { key: 'before_due_2d', text: 'Olá {{nome}}, sua fatura de {{descricao}} no valor de {{valor}} vence em 2 dias ({{data_vencimento}}). Evite multas pagando em dia!' },
  { key: 'before_due_1d', text: 'Olá {{nome}}, lembrete: sua fatura de {{descricao}} vence amanhã, dia {{data_vencimento}}. Valor: {{valor}}.' },
  { key: 'due_today', text: 'Olá {{nome}}, sua fatura de {{descricao}} vence HOJE ({{data_vencimento}}). Valor: {{valor}}. Já realizou o pagamento?' },
  { key: 'after_due_1d', text: 'Olá {{nome}}, notamos que sua fatura de {{descricao}} ({{valor}}) venceu ontem. Caso já tenha pago, desconsidere.' },
  { key: 'after_due_3d', text: 'Olá {{nome}}, sua fatura de {{descricao}} está atrasada há 3 dias. Por favor, regularize seu débito de {{valor}} para evitar suspensão dos serviços.' },
  { key: 'after_due_7d', text: 'ATENÇÃO {{nome}}: Sua fatura de {{descricao}} está com 7 dias de atraso. Entre em contato urgente para negociar seu débito de {{valor}}.' },
  { key: 'paid_confirmation', text: 'Obrigado {{nome}}! Confirmamos o recebimento do seu pagamento referente a {{descricao}} no valor de {{valor}}. Tenha um ótimo dia!' },
];

export async function POST(req: NextRequest) {
  try {
    let created = 0;
    let updated = 0;

    for (const template of DEFAULT_TEMPLATES) {
      console.log(`[Seed] Processing template: ${template.key}`);
      const { data: existing, error: fetchError } = await supabase
        .from('message_templates')
        .select('id')
        .eq('key', template.key)
        .limit(1);

      if (fetchError) {
        console.error(`[Seed] Error fetching ${template.key}:`, fetchError);
        continue;
      }

      if (existing && existing.length > 0) {
        console.log(`[Seed] Updating existing template: ${template.key}`);
        const { error: updateError } = await supabase
          .from('message_templates')
          .update({
            text: template.text,
            updated_at: new Date().toISOString()
          })
          .eq('key', template.key);
        
        if (updateError) console.error(`[Seed] Update error for ${template.key}:`, updateError);
        else updated++;
      } else {
        console.log(`[Seed] Inserting new template: ${template.key}`);
        const { error: insertError } = await supabase
          .from('message_templates')
          .insert({
            key: template.key,
            text: template.text,
            updated_at: new Date().toISOString()
          });
        
        if (insertError) console.error(`[Seed] Insert error for ${template.key}:`, insertError);
        else created++;
      }
    }

    return NextResponse.json({ success: true, created, updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
