-- =============================================================================
-- DEMO DATA — local development accounts. NEVER run this on production.
-- -----------------------------------------------------------------------------
-- All demo users share the password:  Demo@12345
--   admin@demo.local      Super Admin (no company)
--   maker@demo.local      Window Maker   – "Demo Window Works"
--   supplier1@demo.local  Supplier       – "Demo Aluminium Supplier A"
--   supplier2@demo.local  Supplier       – "Demo Aluminium Supplier B"
--   colour@demo.local     Colour Party   – "Demo Anodizing & Coating"
-- =============================================================================

do $$
declare
  r record;
  v_id uuid;
begin
  for r in
    select * from (values
      ('admin@demo.local',     'Demo Admin',      null::text,                    null::text),
      ('maker@demo.local',     'Demo Maker',      'Demo Window Works',           'WINDOW_MAKER'),
      ('supplier1@demo.local', 'Demo Supplier A', 'Demo Aluminium Supplier A',   'SUPPLIER'),
      ('supplier2@demo.local', 'Demo Supplier B', 'Demo Aluminium Supplier B',   'SUPPLIER'),
      ('colour@demo.local',    'Demo Colour',     'Demo Anodizing & Coating',    'COLOUR_PARTY')
    ) as t(email, full_name, company_name, company_type)
  loop
    if exists (select 1 from auth.users where email = r.email) then
      continue;
    end if;
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
      extensions.crypt('Demo@12345', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_strip_nulls(jsonb_build_object('full_name', r.full_name, 'company_name', r.company_name,
                                           'company_type', r.company_type, 'city', 'Demo City',
                                           'address_line', 'Demo address, ' || coalesce(r.company_name, ''))),
      now(), now(), '', '', '', '', '', '', '', '');
    insert into auth.identities (user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;

  update public.user_profiles set is_super_admin = true where email = 'admin@demo.local';
  update public.companies set status = 'ACTIVE', approved_at = now()
   where name in ('Demo Window Works', 'Demo Aluminium Supplier A', 'Demo Aluminium Supplier B',
                  'Demo Anodizing & Coating');
end $$;
