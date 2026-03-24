import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { format, addDays, isSameDay, parseISO } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return NextResponse.json({ message: 'This endpoint is deprecated in favor of /api/cron/run-messages' });
}
