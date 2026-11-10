export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://api.stokeya.com/api/v1' : 'http://localhost:8000/api/v1');
