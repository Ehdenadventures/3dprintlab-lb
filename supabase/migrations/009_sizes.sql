-- Sizes per product (Small, Medium, 10 cm...), each with its own price.
-- Run this once in Supabase > SQL Editor.
-- sizes = list of {"name": "Large", "price": 15}; the size's price replaces the product price.
-- Filament types and colours still add their extra price on top. What each size costs you is kept with the
-- other product costs (in settings), so it needs no database change.

alter table products add column if not exists sizes jsonb not null default '[]'::jsonb;
