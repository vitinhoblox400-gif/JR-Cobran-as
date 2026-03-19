import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('invoices')
    .select('*, customers(name)')
    .order('due_date', { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  try {
    // Check if Supabase is properly configured
    const isConfigured = process.env.NEXT_PUBLIC_SUPABASE_URL && 
                         process.env.SUPABASE_SERVICE_ROLE_KEY &&
                         !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder');
    
    if (!isConfigured) {
      console.error('[API] Supabase is not configured. Check your environment variables.');
      return NextResponse.json({ 
        error: 'O banco de dados não está configurado. Por favor, configure as variáveis de ambiente do Supabase.' 
      }, { status: 500 });
    }

    const body = await request.json();
    console.log('[API] Creating invoice request body:', body);

    if (!body.customer_id || !body.amount || !body.due_date) {
      return NextResponse.json({ error: 'Cliente, valor e vencimento são obrigatórios' }, { status: 400 });
    }

    const invoiceData = {
      customer_id: body.customer_id,
      description: body.description?.trim() || 'Fatura sem descrição',
      amount: Number(body.amount),
      due_date: body.due_date,
      status: body.status || 'pending'
    };

    console.log('[API] Inserting invoice data into Supabase:', invoiceData);

    const { data, error } = await supabaseAdmin.from('invoices').insert([invoiceData]).select();
    
    if (error) {
      console.error('[API] Supabase error creating invoice:');
      console.error('Full Error Object:', JSON.stringify(error, null, 2));
      
      let errorMessage = error.message;
      if (error.code === '42P01') {
        errorMessage = 'A tabela "invoices" não existe no seu banco de dados Supabase. Por favor, crie a tabela com as colunas: id (uuid), customer_id (uuid, foreign key), description (text), amount (numeric), due_date (date), status (text), created_at (timestamp).';
      } else if (error.code === '23503') {
        errorMessage = 'O cliente selecionado não foi encontrado no banco de dados.';
      } else if (error.code === '42703') {
        errorMessage = `Coluna inexistente no banco de dados: ${error.message}`;
      }
      
      return NextResponse.json({ 
        error: errorMessage, 
        code: error.code,
        details: error.details,
        hint: error.hint
      }, { status: 500 });
    }

    if (!data || data.length === 0) {
      console.error('[API] No data returned after invoice creation');
      return NextResponse.json({ error: 'A fatura foi criada mas o banco não retornou os dados. Verifique as permissões de RLS.' }, { status: 500 });
    }

    console.log('[API] Invoice created successfully:', data[0].id);
    return NextResponse.json(data[0]);
  } catch (err: any) {
    console.error('[API] Unexpected error creating invoice:', err);
    return NextResponse.json({ error: 'Erro inesperado: ' + err.message }, { status: 500 });
  }
}
