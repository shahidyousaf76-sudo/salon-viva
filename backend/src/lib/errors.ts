export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found`);
export const forbidden = (message = "You don't have access to this") => new AppError(403, 'forbidden', message);
export const slotTaken = () =>
  new AppError(409, 'slot_taken', 'That time is no longer available. Please pick another time.');
