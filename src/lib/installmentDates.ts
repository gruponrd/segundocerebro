import { calendarDate } from "./calendarDate";

export const INSTALLMENT_CLOSING_DAY = 11;

/** The cash flow period can differ from the actual date used for reminders and arrears. */
export function installmentPeriods(dueDate: string) {
  const parsed = calendarDate(dueDate);
  if (!parsed) return null;
  const due = parsed.getUTCFullYear() * 12 + parsed.getUTCMonth();
  const day = parsed.getUTCDate();
  return { due, day, reference: day <= INSTALLMENT_CLOSING_DAY ? due - 1 : due };
}
