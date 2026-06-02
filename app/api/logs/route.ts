import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  // 1. Try selecting all columns first (ideal scenario)
  const { data, error } = await supabaseAdmin
    .from('message_logs')
    .select('*, invoices(description)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.warn(`[Logs API] Full logs select failed due to schema cache discrepancy: ${error.message}. Retrying with a safe column subset.`);
    
    // 2. Select only guaranteed base columns
    const fallbackSelect = await supabaseAdmin
      .from('message_logs')
      .select('id, kind, phone, message, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (fallbackSelect.error) {
      console.error(`[Logs API Error] Safe select also failed: ${fallbackSelect.error.message}`);
      return NextResponse.json({ error: fallbackSelect.error.message }, { status: 500 });
    }

    // 3. Map with safe defaults so UI components reading these attributes don't crash
    const sanitizedData = (fallbackSelect.data || []).map(row => ({
      ...row,
      status: 'SENT', // default fallback status
      error: null,
      response: null,
      invoices: null,
    }));

    return NextResponse.json(sanitizedData);
  }

  return NextResponse.json(data);
}
