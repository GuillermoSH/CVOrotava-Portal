-- Tallas de calcetines (tramos de número de pie) en el enum de tallas de ropa.
alter type public.clothing_size add value if not exists 'sock_32_36';
alter type public.clothing_size add value if not exists 'sock_36_40';
alter type public.clothing_size add value if not exists 'sock_41_45';
alter type public.clothing_size add value if not exists 'sock_46_48';

notify pgrst, 'reload schema';
