-- Order tracking: where each order came from, and the stages from print to delivery.
-- Run this once in Supabase > SQL Editor.

-- website, whatsapp, instagram, facebook, phone or other.
alter table orders add column if not exists source text not null default 'website';

-- Stages: new -> in_stock (already made) or printing -> printed -> packed
--   -> awaiting_pickup (waiting for the delivery company) -> picked_up -> delivered (or cancelled).
alter table orders drop constraint if exists orders_status_check;
update orders set status = 'new' where status = 'confirmed';
update orders set status = 'picked_up' where status = 'shipped';
alter table orders add constraint orders_status_check
  check (status in ('new','in_stock','printing','printed','packed','awaiting_pickup','picked_up','delivered','cancelled'));
