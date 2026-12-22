-- Family members share one phone: drop phone-only uniqueness.
DROP INDEX IF EXISTS "Patient_clinicId_phone_key";
CREATE INDEX IF NOT EXISTS "Patient_clinicId_phone_idx" ON "Patient"("clinicId", "phone");
-- Cancelled paid tokens keep their invoice record as VOID (refund audit).
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'VOID';
