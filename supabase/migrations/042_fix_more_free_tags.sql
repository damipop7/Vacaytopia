-- 042: two more places tagged free that charge admission (checked 2026-12-27).
--   Johnson County Historical Museum — about $6 adult / $4 child (Visit Overland Park)
--   Thomas Hart Benton Home and Studio — $5 per guest tour (KCUR, Missouri State Parks)
-- Checked and genuinely free, so left alone: Truman National Historic Site (fee-free
-- since 2019, timed ticket), Shawnee Indian Mission and Grinter Place (Kansas state
-- sites, free since 2023), Clay County Historical Museum.

UPDATE experiences
SET experience_type = 'cultural_paid',
    tags = array_remove(tags, 'free')
WHERE experience_type = 'cultural_free'
  AND title IN (
    'Johnson County Historical Museum',
    'Thomas Hart Benton Home and Studio State Historic Site'
  );
