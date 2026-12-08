Feature: Campus Resource Reservation Engine
  As a student signed in to CampusHub
  I want to reserve campus resources for a time slot
  So that I can rely on the room or equipment being mine when I arrive

  Background:
    Given the CampusHub catalogue is seeded with "Study Room 302", "3D Printer A" and the unavailable "Study Room 118"
    And the signed-in student is "user-456"

  Scenario: Student successfully reserves an available study room
    Given a student is on the CampusHub home page
    When they filter resources by type "Study Rooms"
    And they select "Study Room 302"
    And they submit a reservation for tomorrow from "10:00" to "11:00"
    Then they should see the success message "Booked Study Room 302 from"
    And the reservation should appear in their "My Bookings" list

  Scenario: Student receives conflict alert on double-booking
    Given a resource "3D Printer A" is already reserved by "user-789" tomorrow from "14:00" to "15:00"
    And a student is on the CampusHub home page
    When they select "3D Printer A"
    And they submit a reservation for tomorrow from "14:00" to "15:00"
    Then the system should display the conflict alert "This resource is already reserved for the selected time window."
    And the reservation request should not be created

  Scenario: Student cancels an existing reservation
    Given the student has reserved "Study Room 302" tomorrow from "16:00" to "17:00"
    And a student is on the CampusHub home page
    When they cancel the "Study Room 302" reservation in their "My Bookings" list
    Then the "My Bookings" list should show "You have no active reservations."

  Scenario: Student cannot submit a booking that ends before it starts
    Given a student is on the CampusHub home page
    When they select "Study Room 302"
    And they submit a reservation for tomorrow from "12:00" to "11:00"
    Then the "End time" field should show the error "End time must be later than the start time."
    And the reservation request should not be created

  Scenario: Student cannot select an unavailable resource
    Given a student is on the CampusHub home page
    When they filter resources by type "Study Rooms"
    Then the "Study Room 118" resource should be marked "Unavailable"
    And it should not be selectable
