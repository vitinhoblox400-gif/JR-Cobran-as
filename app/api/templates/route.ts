import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase/admin';

export async function PATCH(req: NextRequest) {
  try {
    const { id, text, offset_days } = await req.json();

    if (!id || text === undefined) {
      return NextResponse.json({ error: 'ID and text are required' }, { status: 400 });
    }

    const updateData: any = { text, updated_at: new Date().toISOString() };
    if (offset_days !== undefined) {
      updateData.offset_days = offset_days;
    }

    const { error } = await supabase
      .from('message_templates')
      .update(updateData)
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
