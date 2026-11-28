-- Fake demo data — run AFTER schema.sql. All names and details are invented.

insert into public.patients (id, full_name, dob, phone, email) values
  ('11111111-1111-1111-1111-111111111111', 'Amira Khan',   '1990-04-12', '07700900001', 'amira.demo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'James Turner', '1958-11-03', '07700900002', 'james.demo@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'Sofia Rossi',  '2001-07-28', '07700900003', 'sofia.demo@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'David Okafor', '1975-02-17', '07700900004', 'david.demo@example.com')
on conflict (id) do nothing;

insert into public.submissions
  (patient_id, request_type, channel, answers, transcript, ai_summary, structured, urgency, red_flag, red_flag_reasons,
   preferred_contact, availability, status, created_at)
values
  ('22222222-2222-2222-2222-222222222222', 'new_problem', 'voice',
   '{"main_problem":"Tight pain in my chest for about an hour, it goes down my left arm and I feel sweaty.","started":"Today","change":"Getting worse","severity":8}',
   'Main problem: Tight pain in my chest for about an hour, it goes down my left arm and I feel sweaty.',
   '67M, 1hr central chest tightness radiating to left arm with sweating.',
   '{"symptoms":["chest tightness","left arm pain","sweating"],"duration":"1 hour","severity":8}',
   'urgent', true, array['Chest pain or tightness'], 'phone', 'Any time', 'new', now() - interval '5 minutes'),

  ('11111111-1111-1111-1111-111111111111', 'new_problem', 'voice',
   '{"main_problem":"Sore throat and a temperature for three days, it hurts to swallow.","started":"1–3 days ago","change":"Staying the same","tried":"Paracetamol","severity":6}',
   'Main problem: Sore throat and a temperature for three days, it hurts to swallow. Tried: Paracetamol.',
   '35F, 3 days sore throat, fever, painful swallowing. No breathing difficulty.',
   '{"symptoms":["sore throat","fever","painful swallowing"],"duration":"3 days","severity":6}',
   'soon', false, '{}', 'text', 'Mornings', 'new', now() - interval '20 minutes'),

  ('33333333-3333-3333-3333-333333333333', 'new_problem', 'mixed',
   '{"main_problem":"Itchy red rash on my forearm for about a week. Photo attached.","started":"4–7 days ago","change":"Staying the same","severity":3}',
   'Main problem: Itchy red rash on my forearm for about a week. Photo attached.',
   '25F, 1 week itchy red rash on forearm. Photo attached.',
   '{"symptoms":["itchy rash","redness"],"duration":"1 week","severity":3}',
   'routine', false, '{}', 'email', 'Afternoons', 'new', now() - interval '45 minutes'),

  ('44444444-4444-4444-4444-444444444444', 'medication', 'text',
   '{"medication_request":"Repeat prescription for ramipril 5mg, running out on Monday."}',
   'Medication request: Repeat prescription for ramipril 5mg, running out on Monday.',
   '51M requesting repeat ramipril 5mg, runs out Monday.',
   '{"medications":["ramipril 5mg"]}',
   'routine', false, '{}', 'text', 'Any time', 'in_review', now() - interval '2 hours');
