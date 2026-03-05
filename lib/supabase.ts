import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder';

// Client for public use (browser)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Client for server use (bypasses RLS, use in API routes)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
