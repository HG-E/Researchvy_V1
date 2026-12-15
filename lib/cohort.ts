import { digitalVisibilityClinic } from "@/constants/clinics";

/**
 * True while the cohort in `nextCohort` can still be joined. Goes false on its
 * own once the registration deadline passes, so pages stop advertising it.
 * To open a new cohort, update `nextCohort` in constants/clinics.ts.
 */
export function isRegistrationOpen(now: number = Date.now()): boolean {
  const { status, registrationDeadline } = digitalVisibilityClinic.nextCohort;
  if (status === "tba") return false;
  return now <= new Date(`${registrationDeadline}T23:59:59`).getTime();
}
