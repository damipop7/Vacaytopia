-- 040: listings tagged free that charge admission (found while making the 2026-12-25 videos).
-- priceInfo() shows "Free" for outdoor_free / cultural_free, so these said "Free" wrongly.
-- Moving them to the *_paid type removes the false label; their price shows as unknown or
-- their price level until a real price is on file. Uncertain ones are listed in TODO.md.

UPDATE experiences
SET experience_type = 'cultural_paid',
    tags = array_remove(tags, 'free')
WHERE experience_type = 'cultural_free'
  AND title IN (
    'National WWI Museum and Memorial',          -- museum galleries are ticketed (grounds are free)
    'Liberty Memorial Tower',                    -- tower is part of the WWI Museum ticket
    'Wonderscope Children Museum',
    'Vaile Mansion',
    'The John Wornall House Museum',
    'Alexander Majors Historic Museum & Barn',
    'Jesse James Bank Museum',
    'Sauer Castle',
    '1855 Harris-Kearney Historical House Museum',
    'Strawberry Hill Museum & Center',
    'Kansas City Fun Tours',                     -- paid tour companies
    'Kansas City Tours'
  );

UPDATE experiences
SET experience_type = 'outdoor_paid',
    tags = array_remove(tags, 'free')
WHERE experience_type = 'outdoor_free'
  AND title IN (
    'Overland Park Arboretum & Botanical Gardens',
    'Powell Gardens, Kansas City''s Botanical Garden',
    'Marty Pool',                                -- pool admission
    'KC Barbecue Tours',                         -- paid tour companies
    'Pioneer Trails Adventures',
    'Kansas City Walking Tours'
  );
