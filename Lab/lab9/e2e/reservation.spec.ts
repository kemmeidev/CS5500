import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import {
  OTHER_STUDENT,
  SIGNED_IN_USER,
  activeReservations,
  cancelAllReservations,
  createReservation,
  findResource,
} from './support/api.ts'
import { toIso, tomorrowAt } from './support/time.ts'

// Acceptance criteria: e2e/scenarios/reservation.feature. Each test.step carries
// the Gherkin line it automates, so the HTML report reads like the feature file.

const CONFLICT_MESSAGE =
  'This resource is already reserved for the selected time window.'

function resourceCard(page: Page, name: string): Locator {
  return page
    .getByRole('region', { name: 'Campus Resources' })
    .getByRole('button', { name: new RegExp(`^${name}\\b`) })
}

function myBookings(page: Page): Locator {
  return page.getByRole('region', { name: 'My Bookings' })
}

async function openHomePage(page: Page): Promise<void> {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { level: 1, name: 'CampusHub' }),
  ).toBeVisible()
  await expect(page.getByText('Loading resources…')).toBeHidden()
}

async function selectResource(page: Page, name: string): Promise<void> {
  await resourceCard(page, name).click()
  await expect(resourceCard(page, name)).toHaveAttribute('aria-pressed', 'true')
  await expect(
    page.getByRole('heading', { level: 2, name: `Book ${name}` }),
  ).toBeVisible()
}

async function submitReservation(
  page: Page,
  start: string,
  end: string,
): Promise<void> {
  const form = page.getByRole('region', { name: /^Book / })
  await form.getByLabel('Start time').fill(tomorrowAt(start))
  await form.getByLabel('End time').fill(tomorrowAt(end))
  await form.getByRole('button', { name: 'Book Reservation' }).click()
}

test.describe('Feature: Campus Resource Reservation Engine', () => {
  test.afterEach(async ({ request }) => {
    await cancelAllReservations(request, [SIGNED_IN_USER, OTHER_STUDENT])
  })

  test('Scenario: Student successfully reserves an available study room', async ({
    page,
  }) => {
    await test.step('Given a student is on the CampusHub home page', async () => {
      await openHomePage(page)
    })

    await test.step('When they filter resources by type "Study Rooms"', async () => {
      const filter = page
        .getByRole('group', { name: 'Filter by type' })
        .getByRole('button', { name: 'Study Rooms' })
      await filter.click()
      await expect(filter).toHaveAttribute('aria-pressed', 'true')
      await expect(resourceCard(page, 'Study Room 302')).toBeVisible()
      await expect(resourceCard(page, '3D Printer A')).toHaveCount(0)
    })

    await test.step('And they select "Study Room 302"', async () => {
      await selectResource(page, 'Study Room 302')
    })

    await test.step('And they submit a reservation for tomorrow from "10:00" to "11:00"', async () => {
      await submitReservation(page, '10:00', '11:00')
    })

    await test.step('Then they should see the success message "Booked Study Room 302 from"', async () => {
      await expect(page.getByRole('status')).toContainText(
        'Booked Study Room 302 from',
      )
    })

    await test.step('And the reservation should appear in their "My Bookings" list', async () => {
      const booking = myBookings(page).getByRole('listitem').filter({
        has: page.getByRole('heading', { name: 'Study Room 302' }),
      })
      await expect(booking).toHaveCount(1)
      await expect(booking).toContainText('Status: CONFIRMED')
    })
  })

  test('Scenario: Student receives conflict alert on double-booking', async ({
    page,
    request,
  }) => {
    await test.step('Given a resource "3D Printer A" is already reserved by "user-789" tomorrow from "14:00" to "15:00"', async () => {
      const printer = await findResource(request, '3D Printer A')
      await createReservation(request, {
        resourceId: printer.id,
        userId: OTHER_STUDENT,
        startTime: toIso(tomorrowAt('14:00')),
        endTime: toIso(tomorrowAt('15:00')),
      })
    })

    await test.step('And a student is on the CampusHub home page', async () => {
      await openHomePage(page)
    })

    await test.step('When they select "3D Printer A"', async () => {
      await selectResource(page, '3D Printer A')
    })

    await test.step('And they submit a reservation for tomorrow from "14:00" to "15:00"', async () => {
      await submitReservation(page, '14:00', '15:00')
    })

    await test.step(`Then the system should display the conflict alert "${CONFLICT_MESSAGE}"`, async () => {
      await expect(
        page.getByRole('region', { name: 'Book 3D Printer A' }).getByRole('alert'),
      ).toHaveText(CONFLICT_MESSAGE)
      await expect(page.getByRole('status')).toHaveCount(0)
    })

    await test.step('And the reservation request should not be created', async () => {
      await expect(
        myBookings(page).getByText('You have no active reservations.'),
      ).toBeVisible()
      expect(await activeReservations(request, SIGNED_IN_USER)).toEqual([])
    })
  })

  test('Scenario: Student cancels an existing reservation', async ({
    page,
    request,
  }) => {
    await test.step('Given the student has reserved "Study Room 302" tomorrow from "16:00" to "17:00"', async () => {
      const room = await findResource(request, 'Study Room 302')
      await createReservation(request, {
        resourceId: room.id,
        userId: SIGNED_IN_USER,
        startTime: toIso(tomorrowAt('16:00')),
        endTime: toIso(tomorrowAt('17:00')),
      })
    })

    await test.step('And a student is on the CampusHub home page', async () => {
      await openHomePage(page)
    })

    await test.step('When they cancel the "Study Room 302" reservation in their "My Bookings" list', async () => {
      await myBookings(page)
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading', { name: 'Study Room 302' }) })
        .getByRole('button', { name: 'Cancel Reservation' })
        .click()
    })

    await test.step('Then the "My Bookings" list should show "You have no active reservations."', async () => {
      await expect(
        myBookings(page).getByText('You have no active reservations.'),
      ).toBeVisible()
      expect(await activeReservations(request, SIGNED_IN_USER)).toEqual([])
    })
  })

  test('Scenario: Student cannot submit a booking that ends before it starts', async ({
    page,
    request,
  }) => {
    await test.step('Given a student is on the CampusHub home page', async () => {
      await openHomePage(page)
    })

    await test.step('When they select "Study Room 302"', async () => {
      await selectResource(page, 'Study Room 302')
    })

    await test.step('And they submit a reservation for tomorrow from "12:00" to "11:00"', async () => {
      await submitReservation(page, '12:00', '11:00')
    })

    await test.step('Then the "End time" field should show the error "End time must be later than the start time."', async () => {
      const endTime = page.getByLabel('End time')
      await expect(endTime).toHaveAttribute('aria-invalid', 'true')
      await expect(endTime).toHaveAccessibleDescription(
        'End time must be later than the start time.',
      )
    })

    await test.step('And the reservation request should not be created', async () => {
      await expect(page.getByRole('status')).toHaveCount(0)
      expect(await activeReservations(request, SIGNED_IN_USER)).toEqual([])
    })
  })

  test('Scenario: Student cannot select an unavailable resource', async ({
    page,
  }) => {
    await test.step('Given a student is on the CampusHub home page', async () => {
      await openHomePage(page)
    })

    await test.step('When they filter resources by type "Study Rooms"', async () => {
      await page
        .getByRole('group', { name: 'Filter by type' })
        .getByRole('button', { name: 'Study Rooms' })
        .click()
    })

    await test.step('Then the "Study Room 118" resource should be marked "Unavailable"', async () => {
      await expect(resourceCard(page, 'Study Room 118')).toContainText(
        'Unavailable',
      )
    })

    await test.step('And it should not be selectable', async () => {
      await expect(resourceCard(page, 'Study Room 118')).toBeDisabled()
      await expect(
        page.getByText('Select an available resource above to book a time slot.'),
      ).toBeVisible()
    })
  })
})
