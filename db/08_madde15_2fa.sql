-- Madde 15: Istege bagli 2FA (TOTP) - veritabani tarafi zorlamasi
-- 2FA'yi acmis kullanici kod girmeden (aal2) hicbir yetki almaz. 2FA acmayan kullanicilar (ornegin demo hesaplari) etkilenmez.
-- Supabase panelinde: Authentication > Sign In / Providers > Multi-Factor: TOTP (Enroll + Verify) acik olmalidir.
create or replace function public.app_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
    and ( coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') )
$$;
