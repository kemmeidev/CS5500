export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

// Dev stand-in for a login flow: a token minted with the backend's
// `npm run token -- <userId>`. Anything VITE_* ships in the bundle, so this must
// never hold a production credential.
export const AUTH_TOKEN: string | undefined = import.meta.env.VITE_AUTH_TOKEN
