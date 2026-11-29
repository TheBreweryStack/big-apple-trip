// Backend for accounts and saved trips. Both values are public by design (access is enforced by the database rules).
// Leave empty to run the app without accounts: everything then stays on the device.
window.BIGAPPLE_CONFIG = {
  supabaseUrl: '',
  supabaseKey: '',
  // Optional Google Maps browser key. On Vercel, leave this empty and set GOOGLE_MAPS_API_KEY in the project's environment variables.
  googleKey: ''
};
