import axios from 'axios';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.EVOLUTION_INSTANCE;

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
 */
export async function sendWhatsAppMessage(phone: string, message: string) {
  const baseUrl = normalizeUrl(API_URL);
  
  if (!baseUrl || !API_KEY || !INSTANCE) {
    const missing = [];
    if (!baseUrl) missing.push('EVOLUTION_API_URL');
    if (!API_KEY) missing.push('EVOLUTION_API_KEY');
    if (!INSTANCE) missing.push('EVOLUTION_INSTANCE');
    console.warn(`[WhatsApp] Missing credentials: ${missing.join(', ')}`);
    return { status: 'FAILED', error: `Configuração incompleta: faltam ${missing.join(', ')}`, response: null };
  }

  const instanceName = INSTANCE.trim().replace(/\s+/g, '_');
  const cleanNumber = formatPhone(phone);

  if (!message || message.trim() === '') {
    return { status: 'FAILED', error: 'Mensagem vazia', response: null };
  }

  console.log(`[WhatsApp] Sending to ${cleanNumber} via ${baseUrl}/message/sendText/${instanceName}`);

  try {
    const url = `${baseUrl}/message/sendText/${instanceName}`;
    const response = await axios.post(
      url,
      {
        number: cleanNumber,
        text: message,
        // Some versions of Evolution API prefer textMessage object
        textMessage: {
          text: message
        },
        options: {
          delay: 1200,
          presence: 'composing',
          linkPreview: false
        }
      },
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
    console.error('[WhatsApp] Error:', errorData);
    return { status: 'FAILED', error: typeof errorData === 'string' ? errorData : JSON.stringify(errorData), response: errorData };
  }
}
