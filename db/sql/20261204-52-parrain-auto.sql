-- Candidature sans code de parrainage : parrain attribué automatiquement (rotation), modifiable par l'admin.
ALTER TABLE "ConsultantApplication" ADD COLUMN IF NOT EXISTS "sponsorAuto" BOOLEAN NOT NULL DEFAULT false;
