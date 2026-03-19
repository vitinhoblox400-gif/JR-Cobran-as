import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    
    // Ensure amount is a number if provided
    if (body.amount) {
      body.amount = Number(body.amount);
    }

    const { data, error } = await supabaseAdmin
      .from('invoices')
      .update(body)
      .eq('id', id)
      .select('*, customers(name)')
      .single();

    if (error) {
      console.error('[API] Supabase error updating invoice:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (err: any) {
    console.error('[API] Unexpected error updating invoice:', err);
    return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  console.log(`[API] Deleting invoice: ${id}`);
  try {
    const { error } = await supabaseAdmin
      .from('invoices')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[API] Supabase error deleting invoice:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[API] Unexpected error deleting invoice:', err);
    return NextResponse.json({ error: 'Erro interno no servidor: ' + err.message }, { status: 500 });
  }
}
