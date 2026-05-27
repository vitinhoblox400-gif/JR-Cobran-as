import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  
  const { data: usersData } = await supabase.auth.admin.listUsers();
  const existingUser = usersData.users.find(u => u.email === 'jrsistema20@gmail.com');
  
  if (!existingUser) {
    const { data: user, error } = await supabase.auth.admin.createUser({
      email: 'jrsistema20@gmail.com',
      password: '99448270Jr.',
      email_confirm: true
    });
    
    if (user?.user) {
      await supabase.from('accounts').insert({ user_id: user.user.id, name: 'JR Sistema', status: 'active' });
    }
    return NextResponse.json({ action: 'created', user, error });
  } else {
    const { data: updateData, error: updateError } = await supabase.auth.admin.updateUserById(existingUser.id, { 
      password: '99448270Jr.',
      email_confirm: true 
    });
    
    const { data: act } = await supabase.from('accounts').select('*').eq('user_id', existingUser.id).single();
    if (!act) {
       await supabase.from('accounts').insert({ user_id: existingUser.id, name: 'JR Sistema', status: 'active' });
    }
    
    return NextResponse.json({ action: 'updated', user: existingUser, existingAccounts: act, updateError });
  }
}
