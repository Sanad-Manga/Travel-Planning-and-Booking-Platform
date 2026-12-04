import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, ErrorResponseDto, Role, Roles } from '../common';
import { CancelHotelBookingDto, HotelCancellationPreviewDto, HotelCancellationResultDto } from './dto/hotel-cancellation.dto';
import { HotelBookingCancellationService } from './hotel-booking-cancellation.service';

/** HTL-21: cancel a whole hotel reservation with a tier-based refund (owner only). */
@ApiTags('hotel-bookings')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Not logged in' })
@Controller('hotel-bookings')
export class HotelBookingCancellationController {
  constructor(private readonly cancellation: HotelBookingCancellationService) {}

  @Get(':id/cancel-preview')
  @Roles(Role.USER)
  @ApiOperation({
    summary: 'Refund preview before cancelling a hotel reservation (HTL-21)',
    description:
      'Shows what cancelling the reservation would refund right now: the hotel cancellation tiers (HTL-10) applied to the full total, ' +
      'counted from now to the check-in moment (the check-in date at the hotel check-in time, in the hotel city’s time zone). Nothing is changed. ' +
      'Only a CONFIRMED reservation before check-in can be cancelled.',
  })
  @ApiOkResponse({ type: HotelCancellationPreviewDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto, description: 'Only a registered traveler can cancel a hotel reservation' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: "No such reservation of yours (someone else's reservation answers 404 too)" })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'The reservation is not CONFIRMED, or its check-in time has passed' })
  preview(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<HotelCancellationPreviewDto> {
    return this.cancellation.preview(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.USER)
  @ApiOperation({
    summary: 'Cancel a whole hotel reservation with a tier-based refund (HTL-21)',
    description:
      'Cancels the traveler’s own CONFIRMED reservation as a whole, before check-in (no partial cancellation). The reservation becomes CANCELLED and ' +
      'all its rooms are free again for those dates. The refund is the hotel tier percentage of the full total (the same amount as the preview) and is ' +
      'created through the payments refund service; when no tier applies nothing is refunded and `refund` is null. ' +
      'If the refund cannot be issued (for example Stripe is down) the reservation stays CANCELLED, its rooms stay released and the answer is 503: send the same request again to complete the refund with the amount worked out at the first cancel.',
  })
  @ApiBody({ type: CancelHotelBookingDto, required: false })
  @ApiOkResponse({ type: HotelCancellationResultDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto, description: 'Only a registered traveler can cancel a hotel reservation' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: "No such reservation of yours (someone else's reservation answers 404 too)" })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'The reservation is not CONFIRMED, its check-in time has passed, or it was cancelled by another request' })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'The reservation is cancelled but its refund could not be issued yet (the payment provider is unavailable). Send the cancel request again to complete the refund.',
  })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CancelHotelBookingDto,
  ): Promise<HotelCancellationResultDto> {
    return this.cancellation.cancel(user, id, dto?.expectedRefundAmountCents);
  }
}
