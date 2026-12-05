import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { BookingType, RefundStatus } from '../../common';
import { HotelBookingResponseDto } from './hotel-booking-response.dto';

export class CancelHotelBookingDto {
  @ApiPropertyOptional({
    example: 12750,
    description: 'The refund the preview showed. When sent and the refund is no longer that amount, nothing is cancelled and the answer is 409.',
  })
  @IsOptional()
  @IsInt({ message: 'expectedRefundAmountCents must be a whole number of cents' })
  @Min(0, { message: 'expectedRefundAmountCents must be 0 or more' })
  expectedRefundAmountCents?: number;
}

/** HTL-21: what cancelling a reservation would refund right now. Nothing is changed by asking. */
export class HotelCancellationPreviewDto {
  @ApiProperty({ example: '6730a1f2c3d4e5f607182950' })
  bookingId: string;

  @ApiProperty({ example: '2027-03-10' })
  checkIn: string;

  @ApiProperty({
    example: '2027-03-10T15:00:00.000Z',
    description: 'The moment the stay starts, as a UTC timestamp: the check-in date at the hotel check-in time (00:00 when the hotel set none) in the hotel city’s time zone. Cancelling is only possible before it.',
  })
  checkInAt: string;

  @ApiProperty({ example: 12.5, description: 'Days from now to checkInAt, fractional. The hotel cancellation tiers are applied to this number.' })
  daysBeforeCheckIn: number;

  @ApiProperty({ example: 25500, description: 'The full reservation total, in cents.' })
  totalCents: number;

  @ApiProperty({ example: 'USD' })
  currency: string;

  @ApiProperty({ example: 12750, description: 'What the traveler gets back: the tier percentage of the full total, in cents. 0 when no tier applies.' })
  refundCents: number;

  @ApiProperty({ example: 12750, description: 'totalCents minus refundCents.' })
  nonRefundableCents: number;
}

/** The refund PAY-03 created for the cancellation (the fields the traveler needs). */
export class HotelCancellationRefundDto {
  @ApiProperty({ example: '6730a1f2c3d4e5f607182960' })
  id: string;

  @ApiProperty({ enum: BookingType, example: BookingType.HOTEL })
  bookingType: BookingType;

  @ApiProperty({ example: '6730a1f2c3d4e5f607182950' })
  bookingId: string;

  @ApiProperty({ enum: RefundStatus, example: RefundStatus.REFUNDED })
  status: RefundStatus;

  @ApiProperty({ example: 12750, description: 'Integer cents.' })
  amountCents: number;

  @ApiProperty({ example: 'USD' })
  currency: string;

  @ApiProperty({ example: '2026-11-19T10:00:00.000Z' })
  createdAt: Date;
}

/** HTL-21: the cancelled reservation and its refund. */
export class HotelCancellationResultDto {
  @ApiProperty({ type: HotelBookingResponseDto, description: 'The reservation, now CANCELLED. Its rooms are free again.' })
  booking: HotelBookingResponseDto;

  @ApiProperty({
    type: HotelCancellationRefundDto,
    nullable: true,
    description: 'The refund created through PAY-03, or null when no hotel tier applied (nothing is refunded).',
  })
  refund: HotelCancellationRefundDto | null;
}
