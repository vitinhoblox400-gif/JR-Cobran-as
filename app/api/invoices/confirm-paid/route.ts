import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendWhatsAppMessage, sendWhatsAppMedia, replaceVariables } from '@/lib/whatsapp';
import { format } from 'date-fns';
import { getAccount } from '@/lib/supabase/account';
import { getWhatsAppInstance } from '@/lib/supabase/whatsapp';
import { safeInsertMessageLog } from '@/lib/supabase/safe-log';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { account, user } = await getAccount(supabase);
    if (!account) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { 
      invoiceId, 
      paymentMethod, 
      paymentDetails, 
      paymentDate, 
      paymentProofUrl 
    } = await req.json();

    if (!invoiceId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }

    // 1. Fetch invoice and customer
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    const { data: invoice, error: invError } = await supabaseAdmin
      .from('invoices')
      .select('*, customers(*)')
      .eq('id', invoiceId)
      .single();

    if (invError || !invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Security check
    if (invoice.account_id && invoice.account_id !== account.id) {
      console.warn(`[Confirm Paid] Unauthorized access attempt: User ${user?.id || 'unknown'} (Account ${account.id}) tried to access Invoice ${invoiceId} (Account ${invoice.account_id})`);
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    if (invoice.status === 'paid') {
      return NextResponse.json({ message: 'Invoice already paid' });
    }

    // 2. Update status and payment details
    // We wrap this in a try-catch to provide a better error message if columns are missing
    try {
      const updateData: any = { status: 'paid' };
      
      // Only add these if they are provided
      if (paymentMethod) updateData.payment_method = paymentMethod;
      if (paymentDetails) updateData.payment_details = paymentDetails;
      if (paymentDate) updateData.payment_date = paymentDate;
      if (paymentProofUrl) updateData.payment_proof_url = paymentProofUrl;

      const { error: updateError } = await supabase
        .from('invoices')
        .update(updateData)
        .eq('id', invoiceId);

      if (updateError) {
        console.error('[Confirm Paid] Update Error (Full):', JSON.stringify(updateError));
        
        // Fallback: Try to update ONLY the status if the full update failed
        // This handles cases where the new columns don't exist yet
        console.log('[Confirm Paid] Attempting fallback status-only update...');
        const { error: fallbackError } = await supabase
          .from('invoices')
          .update({ status: 'paid' })
          .eq('id', invoiceId);

        if (fallbackError) {
          console.error('[Confirm Paid] Fallback Update Error:', JSON.stringify(fallbackError));
          return NextResponse.json({ 
            error: `Erro ao atualizar fatura: ${fallbackError.message}` 
          }, { status: 500 });
        }
        
        console.log('[Confirm Paid] Fallback successful. Invoice marked as paid (metadata skipped).');
      }
    } catch (err: any) {
      console.error('[Confirm Paid] Update Exception:', err);
      return NextResponse.json({ error: 'Erro interno ao atualizar fatura.' }, { status: 500 });
    }

    // 3. Send confirmation message
    const { data: template } = await supabase
      .from('message_templates')
      .select('text')
      .eq('key', 'paid_confirmation')
      .eq('account_id', account.id)
      .single();

    if (template) {
      const customerName = invoice.customers?.name || 'Cliente';
      const customerPhone = invoice.customers?.phone;

      if (!customerPhone) {
        console.warn(`[Confirm Paid] Customer ${invoice.customer_id} has no phone number. Skipping WhatsApp.`);
      } else {
        const variables = {
          nome: customerName,
          descricao: invoice.description,
          valor: invoice.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
          data_vencimento: invoice.due_date ? format(new Date(invoice.due_date + 'T12:00:00Z'), 'dd/MM/yyyy') : 'N/A',
          forma_pagamento: paymentMethod === 'pix' ? 'PIX' : 'Dinheiro',
          data_pagamento: paymentDate ? format(new Date(paymentDate + 'T12:00:00Z'), 'dd/MM/yyyy') : format(new Date(), 'dd/MM/yyyy'),
        };

        const message = replaceVariables(template.text, variables);
        
        // Get instance name for this account
        const instanceName = await getWhatsAppInstance(supabase, account.id);
        
        let sendResult;
        if (paymentProofUrl) {
          // Send as media with caption
          sendResult = await sendWhatsAppMedia(customerPhone, paymentProofUrl, message, instanceName);
        } else {
          // Send as text
          sendResult = await sendWhatsAppMessage(customerPhone, message, instanceName);
        }

        // 4. Log result
        const { error: insertError } = await safeInsertMessageLog(supabase, {
          account_id: account.id,
          invoice_id: invoice.id,
          customer_id: invoice.customer_id,
          kind: 'paid_confirmation',
          phone: customerPhone,
          message,
          status: sendResult.status,
          error: sendResult.error || null,
          response: sendResult.response,
        });

        if (insertError) {
          console.error(`[Confirm Paid DB Error] Failed to write log: ${insertError.message}`);
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Confirm Paid Error]:', error);
    return NextResponse.json({ error: error.message || 'Erro interno do servidor' }, { status: 500 });
  }
}
