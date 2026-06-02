import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    // Fetch PostgREST schema definitions
    const res = await fetch(`${supabaseUrl}/rest/v1/`, {
      headers: {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
      },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch schema: ${res.statusText}`);
    }

    const schema = await res.json();
    const messageLogsSchema = schema?.definitions?.message_logs || null;

    // Check what columns actually can be retrieved
    const testSelectResult = await supabaseAdmin.from('message_logs').select('*').limit(1);

    return NextResponse.json({
      status: 'ok',
      messageLogsProperties: messageLogsSchema ? Object.keys(messageLogsSchema.properties || {}) : [],
      testSelect: {
        success: !testSelectResult.error,
        error: testSelectResult.error ? testSelectResult.error.message : null,
        data: testSelectResult.data,
      }
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message });
  }
}
