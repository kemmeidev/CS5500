import { AUTH_TOKEN } from './env.ts'

// The signed-in student is the access token's subject. The client only reads the
// claim to label its own requests; the backend verifies the signature and decides
// what this user may see or cancel.
function subjectOf(token: string | undefined): string {
  if (!token) {
    throw new Error(
      'VITE_AUTH_TOKEN is not set. In campushub-backend run `npm run token -- user-456` and put the output in client/.env.local.',
    )
  }
  const payload = token.split('.')[1] ?? ''
  const json: unknown = JSON.parse(
    atob(payload.replaceAll('-', '+').replaceAll('_', '/')),
  )
  if (
    typeof json !== 'object' ||
    json === null ||
    !('sub' in json) ||
    typeof json.sub !== 'string'
  ) {
    throw new Error('VITE_AUTH_TOKEN has no string `sub` claim.')
  }
  return json.sub
}

export const CURRENT_USER_ID: string = subjectOf(AUTH_TOKEN)
