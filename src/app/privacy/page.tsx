import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy · QueueForClinic' };

const sections: [string, string][] = [
  ['Who is responsible for your data', 'The clinic or hospital you book with is the data controller (Data Fiduciary under India DPDP Act, 2023): it decides why your details are collected. QueueForClinic is only the data processor: we process patient details on the clinic’s instructions, only to run its queue, and never for our own marketing.'],
  ['What we collect', 'Patient details entered by the clinic: name, mobile number, age, gender, blood group, allergies, preferred language, and the MRN (medical record number) the system assigns to identify the patient at that clinic. Queue and visit details: token number, doctor, visit date, time and shift, visit history, token notes entered by clinic staff, and fee and billing details. Clinic staff account details such as name and email. We do not ask patients to create an account or install an app.'],
  ['Why we collect it', 'Only to run the clinic queue: identify the patient and avoid duplicate records, issue tokens, show live waiting status, let reception send the token link on WhatsApp, and keep clinic visit and billing records. We do not sell patient data and we do not use it for advertising.'],
  ['WhatsApp messages', 'On Basic and Pro plans, reception sends the token message from the clinic number using a WhatsApp link. The message contains the hospital name, patient name, token number and tracking link. WhatsApp delivery is governed by WhatsApp’s terms.'],
  ['Who can see it', 'Only the clinic that created the token, through its clinic login. Private clinic data such as patient details (including age, gender, blood group, allergies and MRN), patient history, reports and billing needs the Doctor login. The public tracking page shows only token status: it does not show any patient name, mobile number or health details.'],
  ['How long we keep it', 'Queue and billing records are kept while the clinic account is active, so the clinic can see its history. A clinic can ask us to delete its data when it stops using QueueForClinic.'],
  ['Your rights', 'Patients should first ask their clinic, as data controller, to correct or delete their details; the clinic can instruct us to do it. Clinics can ask us for a copy or deletion of their clinic data. We act on verified requests under India DPDP Act, 2023.'],
  ['Security', 'Passwords are stored hashed, password-reset codes are hashed and expire in 10 minutes, and access is limited by login role. No system is perfect; if we find a data incident affecting a clinic, we will inform that clinic.'],
  ['Contact and grievances', 'For privacy questions, correction or deletion requests, or grievances, email hello@tasweekind.com. Patients: please also tell your clinic, as it controls your data. We reply to verified requests as required under India DPDP Act, 2023.'],
  ['Changes', 'If this policy changes in a material way, the updated version will be posted on this page with a new date.'],
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-neutral-500">QueueForClinic · Updated 23 December 2026 · Contact: <a href="mailto:hello@tasweekind.com" className="underline">hello@tasweekind.com</a></p>
      {sections.map(([title, body]) => (
        <section key={title} className="mt-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-1 leading-7 text-neutral-700">{body}</p>
        </section>
      ))}
      <p className="mt-10 text-sm text-neutral-500">
        <Link href="/terms" className="underline">Terms of Service</Link>
        {' · '}
        <Link href="/login" className="underline">Staff login</Link>
      </p>
    </main>
  );
}
