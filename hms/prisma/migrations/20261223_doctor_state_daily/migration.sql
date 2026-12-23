-- Doctor status resets daily (IST/clinic timezone): status only counts
-- when doctorStateDateKey is today, else Not Started.
ALTER TABLE "Doctor" ADD COLUMN IF NOT EXISTS "doctorStateDateKey" TEXT;
