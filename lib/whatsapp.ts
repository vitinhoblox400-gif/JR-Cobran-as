import axios from 'axios';

const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const API_VERSION = 'v21.0';

interface SendTemplateParams {
  to: string;
  templateName: string;
  languageCode?: string;
  components: any[];
}

export async function sendTemplateMessage({ to, templateName, languageCode = 'pt_BR', components }: SendTemplateParams) {
  if (!PHONE_NUMBER_ID || !ACCESS_TOKEN) {
    console.warn('[WhatsApp] Missing credentials. Falling back to log-only mode.');
    return { status: 'DRAFT', response: { message: 'Credentials missing' } };
  }

  try {
    const response = await axios.post(
      `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: to.replace(/\D/g, ''), // Ensure only digits
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode },
          components,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { status: 'SENT', response: response.data };
  } catch (error: any) {
    console.error('[WhatsApp] Error sending template:', error.response?.data || error.message);
    return { status: 'FAILED', response: error.response?.data || error.message };
  }
}

export async function sendFreeTextMessage(to: string, text: string) {
  if (!PHONE_NUMBER_ID || !ACCESS_TOKEN) {
    console.warn('[WhatsApp] Missing credentials. Falling back to log-only mode.');
    return { status: 'DRAFT', response: { message: 'Credentials missing' } };
  }

  try {
    const response = await axios.post(
      `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: to.replace(/\D/g, ''),
        type: 'text',
        text: { body: text },
      },
      {
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { status: 'SENT', response: response.data };
  } catch (error: any) {
    console.error('[WhatsApp] Error sending text:', error.response?.data || error.message);
    return { status: 'FAILED', response: error.response?.data || error.message };
  }
}
