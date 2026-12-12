-- =============================================================================
-- DEMO DATA — aluminium catalogue
-- -----------------------------------------------------------------------------
-- These items and sizes are PLACEHOLDERS so the order entry screen can be used
-- immediately. They are flagged with is_demo = true. The real catalogue
-- (about 45 items and 6 sizes) must be configured by the Super Admin under
-- Admin -> Catalogue, after which demo rows can be deactivated or deleted:
--   update public.section_master set is_active = false where is_demo;
--   update public.size_master    set is_active = false where is_demo;
-- "2 Track Bottom", "2 Track Top", "Outer Frame", 60 mm and 75 mm are taken
-- from the sample bill in the project brief; everything else is generic.
-- =============================================================================

insert into public.size_master (size_mm, label, is_demo, sort_order) values
  (45,  '45 mm (DEMO)', true, 10),
  (50,  '50 mm (DEMO)', true, 20),
  (60,  '60 mm (DEMO)', true, 30),
  (75,  '75 mm (DEMO)', true, 40),
  (90,  '90 mm (DEMO)', true, 50),
  (100, '100 mm (DEMO)', true, 60)
on conflict (size_mm) do nothing;

insert into public.section_master (name, code, description, is_demo, sort_order) values
  ('2 Track Bottom', 'DEMO-01', 'DEMO DATA – replace with the real catalogue', true, 10),
  ('2 Track Top',    'DEMO-02', 'DEMO DATA – replace with the real catalogue', true, 20),
  ('Outer Frame',    'DEMO-03', 'DEMO DATA – replace with the real catalogue', true, 30),
  ('Demo Item 04',   'DEMO-04', 'DEMO DATA – replace with the real catalogue', true, 40),
  ('Demo Item 05',   'DEMO-05', 'DEMO DATA – replace with the real catalogue', true, 50),
  ('Demo Item 06',   'DEMO-06', 'DEMO DATA – replace with the real catalogue', true, 60),
  ('Demo Item 07',   'DEMO-07', 'DEMO DATA – replace with the real catalogue', true, 70),
  ('Demo Item 08',   'DEMO-08', 'DEMO DATA – replace with the real catalogue', true, 80),
  ('Demo Item 09',   'DEMO-09', 'DEMO DATA – replace with the real catalogue', true, 90),
  ('Demo Item 10',   'DEMO-10', 'DEMO DATA – replace with the real catalogue', true, 100)
on conflict do nothing;

-- Demo mapping: not every item is available in every size.
insert into public.section_size_mapping (section_id, size_id)
select s.id, z.id
  from public.section_master s
  join public.size_master z on true
 where s.is_demo and z.is_demo
   and (
     (s.code in ('DEMO-01', 'DEMO-02') and z.size_mm in (60, 75, 90))
     or (s.code = 'DEMO-03' and z.size_mm in (60, 75, 100))
     or (s.code in ('DEMO-04', 'DEMO-05', 'DEMO-06') and z.size_mm in (45, 50, 60))
     or (s.code in ('DEMO-07', 'DEMO-08', 'DEMO-09', 'DEMO-10'))
   )
on conflict (section_id, size_id) do nothing;
