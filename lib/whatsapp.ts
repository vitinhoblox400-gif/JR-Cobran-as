import axios from 'axios';

const API_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.EVOLUTION_INSTANCE;

/**
 * Envia uma mensagem de texto via Evolution API
 * @param phone Número no formato E.164 ou apenas dígitos (ex: 5511999999999)
 * @param message Texto da mensagem
 */
export async function sendWhatsAppMessage(phone: string, message: string) {
  if (!API_URL || !API_KEY || !INSTANCE) {
    console.warn('[Evolution API] Missing credentials. Falling back to log-only mode.');
    return { status: 'DRAFT', response: { message: 'Evolution API credentials missing' } };
  }

  // Normalize API_URL: remove trailing slash and ensure it's trimmed
  let baseUrl = API_URL.trim().replace(/\/+$/, '');
  
  // Ensure protocol is present
  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    baseUrl = `https://${baseUrl}`;
  }
  
  const instanceName = INSTANCE.trim();

  // Limpa o número para conter apenas dígitos
  const cleanNumber = phone.replace(/\D/g, '');

  try {
    const url = `${baseUrl}/message/sendText/${instanceName}`;
    const response = await axios.post(
      url,
      {
        number: cleanNumber,
        text: message,
      },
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
    const url = `${baseUrl}/message/sendText/${instanceName}`;
    console.error('[Evolution API] Error sending message to', cleanNumber, 'at', url, ':', errorData);
    return { status: 'FAILED', response: errorData };
  }
}

// Mantendo compatibilidade com os nomes antigos para facilitar a refatoração, 
// mas agora ambos usam a Evolution API como texto livre.
export async function sendTemplateMessage({ to, templateName, components }: any) {
  // Como a Evolution API não usa templates da Meta, vamos apenas logar ou enviar o texto se disponível.
  // Em um sistema real, você poderia mapear o templateName para um texto pré-definido.
  console.warn('[Evolution API] sendTemplateMessage called. Using text fallback.');
  return { status: 'DRAFT', response: { message: 'Templates are not supported in Evolution API mode. Use sendWhatsAppMessage instead.' } };
}

export async function sendFreeTextMessage(to: string, text: string) {
  return sendWhatsAppMessage(to, text);
}
