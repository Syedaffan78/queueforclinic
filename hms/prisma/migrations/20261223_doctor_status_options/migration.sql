-- Super Admin editable doctor status options per clinic (label + on/off,
-- e.g. disable "In Ward" for a clinic with no ward). Existing clinics get
-- the defaults; 'away' stays off by default, paused/out keep working.
ALTER TABLE "Clinic"
  ADD COLUMN IF NOT EXISTS "doctorStatusOptions" JSONB NOT NULL
  DEFAULT '[{"value":"in","label":"In OPD","enabled":true},{"value":"ward","label":"In Ward","enabled":true},{"value":"break","label":"On Break","enabled":true},{"value":"not-started","label":"Not Started","enabled":true},{"value":"paused","label":"Paused","enabled":true},{"value":"away","label":"Away","enabled":false},{"value":"out","label":"Out","enabled":true}]'::jsonb;
