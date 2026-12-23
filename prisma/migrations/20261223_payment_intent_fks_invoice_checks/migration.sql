-- Referential integrity on PaymentIntent (clinic + doctor) and non-negative Invoice amounts.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PaymentIntent_clinicId_fkey') THEN
    ALTER TABLE "PaymentIntent"
      ADD CONSTRAINT "PaymentIntent_clinicId_fkey"
      FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PaymentIntent_doctorId_fkey') THEN
    ALTER TABLE "PaymentIntent"
      ADD CONSTRAINT "PaymentIntent_doctorId_fkey"
      FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_amounts_non_negative') THEN
    ALTER TABLE "Invoice"
      ADD CONSTRAINT "Invoice_amounts_non_negative"
      CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "total" >= 0);
  END IF;
END $$;
