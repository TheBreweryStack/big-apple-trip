-- Trailhead: private storage for booking confirmations (PDF or photo). Safe to run more than once.
-- Each person can only read and write files inside their own folder (named after their account id).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-bookings', 'trip-bookings', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

drop policy if exists trip_bookings_own on storage.objects;
create policy trip_bookings_own on storage.objects for all to authenticated
  using (bucket_id = 'trip-bookings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'trip-bookings' and (storage.foldername(name))[1] = (select auth.uid())::text);
