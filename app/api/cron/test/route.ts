import { NextResponse } from 'next/server';

export async function GET() {
  console.log('[Cron Test] GET request received');
  return NextResponse.json({ status: 'ok', message: 'Cron API is working' });
}

export async function POST() {
  console.log('[Cron Test] POST request received');
  return NextResponse.json({ status: 'ok', message: 'Cron API is working' });
}
