/* LoopShift Commerce settings shared by every edition.
   Leave both empty and the app is the plain demo with sample data, kept only in the browser.
   Fill both in to turn on sign-in and the shared database (Supabase):
     supabaseUrl      Project URL, from Supabase > Project Settings > API (looks like https://abcd.supabase.co)
     supabaseAnonKey  the "anon public" key from the same page. It is meant to be public: the database's
                      access rules decide what each signed-in person can see. Never put the service_role key here. */
window.LS_CONFIG = {
  supabaseUrl: 'https://uxzqfftvfuxuouixacxl.supabase.co',
  supabaseAnonKey: ''
};
