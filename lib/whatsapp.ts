import axios from 'axios';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;

function normalizeUrl(url: string | undefined) {
  if (!url) return '';
  let normalized = url.trim().replace(/\/+$/, '');
  if (!normalized.startsWith('http')) {
    normalized = 'https://' + normalized;
  }
  return normalized;
}

/**
 * Formata o telefone para o padrão Evolution API (apenas dígitos)
 */
export function formatPhone(phone: string) {
  let clean = phone.replace(/\D/g, '');
  // Se não começar com 55 e tiver 10 ou 11 dígitos, adiciona 55 (Brasil)
  if (clean.length >= 10 && clean.length <= 11 && !clean.startsWith('55')) {
    clean = '55' + clean;
  }
  return clean;
}

/**
 * Substitui variáveis no template
 */
export function replaceVariables(text: string, variables: Record<string, string>) {
  let result = text;
  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`{{${key}}}`, 'g');
    result = result.replace(regex, value || '');
  }
  return result;
}

/**
 * Envia uma mensagem de texto via Evolution API
 * @param phone Número no formato E.164 ou apenas dígitos
 * @param message Texto da mensagem
 * @param instanceName Nome da instância (opcional, se não passado usa a global se existir)
 */
export async function sendWhatsAppMessage(phone: string, message: string, instanceName?: string) {
  const baseUrl = normalizeUrl(API_URL);
  const targetInstance = instanceName || process.env.EVOLUTION_INSTANCE;
  
  if (!baseUrl || !API_KEY || !targetInstance) {
    const missing = [];
    if (!baseUrl) missing.push('EVOLUTION_API_URL');
    if (!API_KEY) missing.push('EVOLUTION_API_KEY');
    if (!targetInstance) missing.push('INSTANCE_NAME');
    console.warn(`[WhatsApp] Missing credentials: ${missing.join(', ')}`);
    return { status: 'FAILED', error: `Configuração incompleta: faltam ${missing.join(', ')}`, response: null };
  }

  const sanitizedInstance = targetInstance.trim().replace(/\s+/g, '_');
  const cleanNumber = formatPhone(phone);

  if (!message || message.trim() === '') {
    return { status: 'FAILED', error: 'Mensagem vazia', response: null };
  }

  console.log(`[WhatsApp] Sending to ${cleanNumber} via ${baseUrl}/message/sendText/${sanitizedInstance}`);

  try {
    const url = `${baseUrl}/message/sendText/${sanitizedInstance}`;
    
    // Payload simplificado para maior compatibilidade
    const payload = {
      number: cleanNumber,
      text: message
    };

    console.log(`[WhatsApp] Payload:`, JSON.stringify(payload));

    const response = await axios.post(
      url,
      payload,
      {
        headers: {
          apikey: API_KEY,
          'Content-Type': 'application/json',
        },
      }
    );
    console.log(`[WhatsApp] Success:`, response.data);
    return { status: 'SENT', response: response.data };
  } catch (error: any) {
    const errorData = error.response?.data || error.message;
    console.error('[WhatsApp] Error Details:', JSON.stringify(errorData));
    
    // Se falhou com 400, tenta o formato alternativo (textMessage)
    if (error.response?.status === 400) {
      console.log('[WhatsApp] Attempting alternative payload format...');
      try {
        const altUrl = `${baseUrl}/message/sendText/${sanitizedInstance}`;
        const altPayload = {
          number: cleanNumber,
          textMessage: {
            text: message
          }
        };
        const altResponse = await axios.post(
          altUrl,
          altPayload,
          {
            headers: {
              apikey: API_KEY,
              'Content-Type': 'application/json',
            },
          }
        );
        console.log(`[WhatsApp] Success (alt format):`, altResponse.data);
        return { status: 'SENT', response: altResponse.data };
      } catch (altError: any) {
        const altErrorData = altError.response?.data || altError.message;
        console.error('[WhatsApp] Alternative format also failed:', altErrorData);
      }
    }

    return { status: 'FAILED', error: typeof errorData === 'string' ? errorData : JSON.stringify(errorData), response: errorData };
  }
}

/**
 * Envia uma mídia (imagem, pdf, etc) via Evolution API
 */
export async function sendWhatsAppMedia(phone: string, mediaUrl: string, caption: string = '', instanceName?: string) {
  const baseUrl = normalizeUrl(API_URL);
  const targetInstance = instanceName || process.env.EVOLUTION_INSTANCE;
  
  if (!baseUrl || !API_KEY || !targetInstance) {
    return { status: 'FAILED', error: 'Configuração incompleta', response: null };
  }

  const sanitizedInstance = targetInstance.trim().replace(/\s+/g, '_');
  const cleanNumber = formatPhone(phone);

  try {
    const url = `${baseUrl}/message/sendMedia/${sanitizedInstance}`;
    
    const payload = {
      number: cleanNumber,
      mediaMessage: {
        mediatype: 'image',
        caption: caption,
        media: mediaUrl
      }
    };

    const response = await axios.post(
      url,
      payload,
      {
        headers: {
          apikey: API_KEY,
          'Content-Type': 'application/json',
        },
      }
    );
    return { status: 'SENT', response: response.data };
  } catch (error: any) {
    const errorData = error.response?.data || error.message;
    console.error('[WhatsApp Media] Error:', errorData);
    return { status: 'FAILED', error: JSON.stringify(errorData), response: errorData };
  }
}
