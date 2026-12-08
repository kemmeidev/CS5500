import jwt from 'jsonwebtoken'

// Shared by playwright.config.ts (which hands it to the E2E API server and mints
// the client's VITE_AUTH_TOKEN) and the API helpers. Test-only, never a real key.
export const E2E_JWT_SECRET = 'e2e-only-jwt-secret-0123456789abcdef'

type Role = 'STUDENT' | 'STAFF' | 'ADMIN'

export function tokenFor(userId: string, role: Role = 'STUDENT'): string {
  return jwt.sign({ role }, E2E_JWT_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: '1h',
  })
}

export function bearer(userId: string, role: Role = 'STUDENT'): {
  Authorization: string
} {
  return { Authorization: `Bearer ${tokenFor(userId, role)}` }
}
