-- Add business/operational fields to app_ads for real ad management dashboard
ALTER TABLE app_ads
  ADD COLUMN IF NOT EXISTS advertiser_name    text,
  ADD COLUMN IF NOT EXISTS advertiser_contact text,
  ADD COLUMN IF NOT EXISTS revenue_amount     integer,
  ADD COLUMN IF NOT EXISTS paid_at            timestamptz;

-- starts_at and ends_at already exist; ad display now respects them (client-side filtering)
