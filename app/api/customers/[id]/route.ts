import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    
    // Clean phone number to contain only digits if provided
    if (body.phone) {
      body.phone = body.phone.replace(/\D/g, '');
    }

    const { data, error } = await supabaseAdmin
      .from('customers')
      .update(body)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('[API] Supabase error updating customer:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (err: any) {
    console.error('[API] Unexpected error updating customer:', err);
    return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  console.log(`[API] Deleting customer: ${id}`);
  try {
    // First, delete all invoices related to this customer to avoid foreign key constraints
    const { error: invError } = await supabaseAdmin
      .from('invoices')
      .delete()
      .eq('customer_id', id);

    if (invError) {
      console.error('[API] Error deleting customer invoices:', invError);
      return NextResponse.json({ error: 'Erro ao excluir faturas do cliente: ' + invError.message }, { status: 500 });
    }

    const { error } = await supabaseAdmin
      .from('customers')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[API] Supabase error deleting customer:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[API] Unexpected error deleting customer:', err);
    return NextResponse.json({ error: 'Erro interno no servidor: ' + err.message }, { status: 500 });
  }
}
