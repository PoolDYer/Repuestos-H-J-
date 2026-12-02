insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-repuestos', 'fotos-repuestos', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;
