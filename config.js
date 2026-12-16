/* LoopShift Commerce settings shared by every edition.
   Leave both empty and the app is the plain demo with sample data, kept only in the browser.
   Fill both in to turn on sign-in and the shared database (Supabase):
     supabaseUrl      Project URL, from Supabase > Project Settings > API (looks like https://abcd.supabase.co)
     supabaseAnonKey  the publishable key (sb_publishable_...) or the older "anon public" key, from
                      Project Settings > API Keys. It is meant to be public: the database's access rules decide
                      what each signed-in person can see. Never put the secret or service_role key here. */
window.LS_CONFIG = {
  supabaseUrl: 'https://uxzqfftvfuxuouixacxl.supabase.co',
  supabaseAnonKey: 'sb_publishable__GiD-wT4s5Ds3R2fZqA8aw_9nzP8SIF'
};
