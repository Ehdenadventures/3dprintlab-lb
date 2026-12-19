-- Wakilni wallet: which orders Wakilni delivered, what it keeps per delivery, and when it paid the cash out.
-- Run this once in Supabase > SQL Editor.

-- 'wakilni' or 'self' (delivered by hand). Empty = not said: counts as Wakilni if the order was sent to Wakilni.
alter table orders add column if not exists courier text check (courier in ('wakilni','self'));
-- What Wakilni keeps for this delivery. Empty = the default Wakilni fee.
alter table orders add column if not exists wakilni_fee numeric(10,2);
-- When Wakilni paid this order's cash to the shop. Empty = Wakilni still owes it.
alter table orders add column if not exists wakilni_paid_at timestamptz;

notify pgrst, 'reload schema';
