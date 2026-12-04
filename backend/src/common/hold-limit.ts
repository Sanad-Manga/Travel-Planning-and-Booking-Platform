import { ConflictException } from '@nestjs/common';
import { ClientSession, Connection, Types } from 'mongoose';
import { BookingStatus } from './enums';

/** One traveler may not tie up seats and rooms without paying: flights and hotels count together. */
export const MAX_UNPAID_HOLDS = 3;

/**
 * Call first inside the booking transaction. The write on the user's document makes two concurrent
 * bookings of one user conflict, so the second is retried and counts the first.
 */
export async function assertHoldAllowed(
  connection: Connection,
  userId: string,
  now: Date,
  session: ClientSession,
): Promise<void> {
  const id = new Types.ObjectId(userId);
  await connection.collection('users').updateOne({ _id: id }, { $inc: { holdSequence: 1 } }, { session });
  const live = { userId: id, status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } };
  let holds = 0;
  for (const model of ['FlightBooking', 'HotelBooking']) {
    const collection = connection.models[model]?.collection.name;
    if (collection) holds += await connection.collection(collection).countDocuments(live, { session });
  }
  if (holds >= MAX_UNPAID_HOLDS) {
    throw new ConflictException(
      `You already have ${MAX_UNPAID_HOLDS} bookings waiting for payment. Pay one or wait for its hold to end.`,
    );
  }
}
