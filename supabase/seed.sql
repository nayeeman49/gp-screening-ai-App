-- Fake demo data — run AFTER schema.sql
-- All names and details are invented.

insert into patients (id, full_name, dob, phone, email) values
  ('11111111-1111-1111-1111-111111111111', 'Amira Khan',   '1990-04-12', '07700900001', 'amira.demo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'James Turner', '1958-11-03', '07700900002', 'james.demo@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'Sofia Rossi',  '2001-07-28', '07700900003', 'sofia.demo@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'David Okafor', '1975-02-17', '07700900004', 'david.demo@example.com')
on conflict (id) do nothing;

insert into submissions
  (patient_id, channel, transcript, ai_summary, structured, urgency, red_flag, red_flag_reasons, status, created_at)
values
  ('22222222-2222-2222-2222-222222222222', 'voice',
   'I have had a tight pain in my chest for about an hour, it goes down my left arm and I feel sweaty.',
   '67M, 1hr central chest tightness radiating to left arm with sweating.',
   '{"symptoms":["chest tightness","left arm pain","sweating"],"duration":"1 hour","severity":8,"medications":[]}',
   'urgent', true, array['chest pain','arm pain with sweating'], 'new', now() - interval '5 minutes'),

  ('11111111-1111-1111-1111-111111111111', 'voice',
   'I have had a sore throat and a temperature for three days, it hurts to swallow.',
   '35F, 3 days sore throat, fever, painful swallowing. No breathing difficulty.',
   '{"symptoms":["sore throat","fever","painful swallowing"],"duration":"3 days","severity":6,"medications":["paracetamol"]}',
   'soon', false, '{}', 'new', now() - interval '20 minutes'),

  ('33333333-3333-3333-3333-333333333333', 'voice',
   'I have an itchy red rash on my forearm for about a week, I uploaded a photo.',
   '25F, 1 week itchy red rash on forearm. Photo attached.',
   '{"symptoms":["itchy rash","redness"],"duration":"1 week","severity":3,"medications":[]}',
   'routine', false, '{}', 'new', now() - interval '45 minutes'),

  ('44444444-4444-4444-4444-444444444444', 'text',
   'Lower back pain after lifting boxes two days ago, no numbness.',
   '51M, 2 days mechanical lower back pain after lifting. No numbness or weakness.',
   '{"symptoms":["lower back pain"],"duration":"2 days","severity":5,"medications":["ibuprofen"]}',
   'routine', false, '{}', 'in_review', now() - interval '2 hours');
