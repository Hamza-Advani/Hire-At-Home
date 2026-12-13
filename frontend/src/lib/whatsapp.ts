import { config } from './env'

/** WhatsApp click-to-chat link for HireAtHome support. */
export const WHATSAPP_URL = `https://wa.me/${config.whatsappNumber}`

export function whatsappLink(message?: string): string {
  return message ? `${WHATSAPP_URL}?text=${encodeURIComponent(message)}` : WHATSAPP_URL
}
