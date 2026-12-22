import { padToken } from '@/lib/domain';

/** Pure WhatsApp message/action logic (client-safe, unit-tested). */

export type TokenStatus = 'WAITING' | 'SERVING' | 'DONE' | 'SKIPPED' | 'CANCELLED';

/**
 * Which WhatsApp button a patient-list row shows.
 * Welcome-send is recovery only (welcome never opened/sent for this token);
 * once sent, only Reminder. Serving/done/cancelled: no button.
 */
export function waActionForToken(status: TokenStatus, welcomeSent: boolean): 'welcome' | 'reminder' | null {
  if (status !== 'WAITING' && status !== 'SKIPPED') return null;
  return welcomeSent ? 'reminder' : 'welcome';
}

export type ReminderContext = 'called-next' | 'on-hold' | 'waiting';

/** Truthful reminder context: "calling you next" only for the first waiting token. */
export function reminderContextFor(status: TokenStatus, isFirstWaiting: boolean): ReminderContext {
  if (status === 'SKIPPED') return 'on-hold';
  return isFirstWaiting ? 'called-next' : 'waiting';
}

export interface WaMessageParams {
  clinicName: string;
  patientName: string;
  tokenNumber: number;
  trackLink: string;
}

/** First message: exactly 4 short lines, never repeated by Reminder. */
export function welcomeMessage(p: WaMessageParams): string {
  return [
    `Thank you for booking appointment in ${p.clinicName}`,
    `Name: ${p.patientName}`,
    `Token: #${padToken(p.tokenNumber)}`,
    `Link: ${p.trackLink}`,
  ].join('\n');
}

export function reminderMessage(p: WaMessageParams & { context: ReminderContext; othersOnHold?: boolean }): string {
  const head =
    p.context === 'called-next'
      ? `Reception is calling you next at ${p.clinicName}.${p.othersOnHold ? ' Other patients are on hold.' : ''} Please come to OPD now, or your token may be put on hold.`
      : p.context === 'on-hold'
        ? `Your token is on hold at ${p.clinicName}. Please come to OPD now so reception can call you.`
        : `Reminder from ${p.clinicName}: your token is in the queue. Please reach OPD soon and check your live token link.`;
  return [head, `Name: ${p.patientName}`, `Token: #${padToken(p.tokenNumber)}`, `Link: ${p.trackLink}`].join('\n');
}

export function waMeUrl(countryCode: string, phone: string, message: string): string {
  const digits = `${countryCode.replace(/\D/g, '') || '91'}${phone.replace(/\D/g, '')}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
