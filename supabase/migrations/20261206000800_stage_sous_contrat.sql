-- Add "Sous contrat" to the pipeline stages (between Négociation and Gagné),
-- matching the prototype's stage list. The old CHECK is replaced.

alter table public.leads
  drop constraint if exists leads_stage_check;

alter table public.leads
  add constraint leads_stage_check
    check (stage in ('Nouveau','Contacté','Qualifié','Visite','Négociation','Sous contrat','Gagné','Perdu'));
