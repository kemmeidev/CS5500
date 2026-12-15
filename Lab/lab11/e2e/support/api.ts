import { expect } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import type {
  CreateReservationRequest,
  Reservation,
  Resource,
} from '@campushub/shared'
import { bearer } from './auth.ts'

// Test data goes straight to the API server (booted by playwright.config.ts, or the
// deployed one under playwright.live.config.ts) through the public endpoints the
// client uses.
const API_BASE_URL: string =
  process.env['E2E_API_URL'] ?? 'http://localhost:3000/api/v1'

export const SIGNED_IN_USER = 'user-456'
export const OTHER_STUDENT = 'user-789'
// Cleanup acts across users, which only an ADMIN token may do.
const TEST_ADMIN = 'e2e-admin'

export async function findResource(
  request: APIRequestContext,
  name: string,
): Promise<Resource> {
  const response = await request.get(`${API_BASE_URL}/resources`)
  expect(response.ok()).toBe(true)
  const resources = (await response.json()) as Resource[]
  const resource = resources.find((candidate) => candidate.name === name)
  if (!resource) {
    throw new Error(`Seed data has no resource named "${name}"`)
  }
  return resource
}

export async function createReservation(
  request: APIRequestContext,
  body: CreateReservationRequest,
): Promise<Reservation> {
  // Booked as the reservation's own user, as the API requires.
  const response = await request.post(`${API_BASE_URL}/reservations`, {
    data: body,
    headers: bearer(body.userId),
  })
  expect(response.status()).toBe(201)
  return (await response.json()) as Reservation
}

export async function activeReservations(
  request: APIRequestContext,
  userId: string,
  headers: { Authorization: string } = bearer(userId),
): Promise<Reservation[]> {
  const response = await request.get(
    `${API_BASE_URL}/reservations/user/${userId}`,
    { headers },
  )
  expect(response.ok()).toBe(true)
  const reservations = (await response.json()) as Reservation[]
  return reservations.filter(
    (reservation) => reservation.status !== 'CANCELLED',
  )
}

/** Cancels every active reservation of `userIds`, so each test starts with free slots. */
export async function cancelAllReservations(
  request: APIRequestContext,
  userIds: readonly string[],
): Promise<void> {
  const admin = bearer(TEST_ADMIN, 'ADMIN')
  for (const userId of userIds) {
    for (const reservation of await activeReservations(
      request,
      userId,
      admin,
    )) {
      const response = await request.patch(
        `${API_BASE_URL}/reservations/${reservation.id}/cancel`,
        { headers: admin },
      )
      expect(response.ok()).toBe(true)
    }
  }
}
