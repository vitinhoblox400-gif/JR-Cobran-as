import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await supabaseAdmin.from('customers').select('*').order('created_at', { ascending: false });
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
    console.log('[API] Creating customer request body:', body);
    
    if (!body.name || !body.phone) {
      return NextResponse.json({ error: 'Nome e telefone são obrigatórios' }, { status: 400 });
    }

    // Clean phone number to contain only digits
    const cleanPhone = body.phone.replace(/\D/g, '');
    
    if (!cleanPhone || cleanPhone.length < 10) {
      return NextResponse.json({ error: 'Telefone inválido. Informe o DDD e o número (mínimo 10 dígitos).' }, { status: 400 });
    }

    const customerData = {
      name: body.name.trim(),
      phone: cleanPhone,
      opt_in: body.opt_in === true || body.opt_in === 'true' || body.opt_in === 'on',
      timezone: body.timezone || 'America/Sao_Paulo'
    };

    console.log('[API] Inserting customer data into Supabase:', customerData);

    const { data, error } = await supabaseAdmin.from('customers').insert([customerData]).select();
    
    if (error) {
      console.error('[API] Supabase error creating customer:');
      console.error('Full Error Object:', JSON.stringify(error, null, 2));
      
      let errorMessage = error.message;
      if (error.code === '23505') {
        errorMessage = 'Este número de telefone já está cadastrado.';
      } else if (error.code === '42P01') {
        errorMessage = 'A tabela "customers" não existe no seu banco de dados Supabase. Por favor, crie a tabela com as colunas: id (uuid), name (text), phone (text, unique), opt_in (boolean), timezone (text), created_at (timestamp).';
      } else if (error.code === '42703') {
        errorMessage = `Coluna inexistente no banco de dados: ${error.message}`;
      } else if (error.code === 'PGRST301') {
        errorMessage = 'Erro de autenticação com o Supabase. Verifique sua SERVICE_ROLE_KEY.';
      }
      
      return NextResponse.json({ 
        error: errorMessage, 
        code: error.code,
        details: error.details,
        hint: error.hint
      }, { status: 500 });
    }
    
    if (!data || data.length === 0) {
      console.error('[API] No data returned after customer creation');
      return NextResponse.json({ error: 'O cliente foi criado mas o banco não retornou os dados. Verifique as permissões de RLS.' }, { status: 500 });
    }

    console.log('[API] Customer created successfully:', data[0].id);
    return NextResponse.json(data[0]);
  } catch (err: any) {
    console.error('[API] Unexpected error creating customer:', err);
    return NextResponse.json({ error: 'Erro inesperado: ' + err.message }, { status: 500 });
  }
}
