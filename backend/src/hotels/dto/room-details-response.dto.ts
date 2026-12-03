import { ApiProperty } from '@nestjs/swagger';
import { RoomDocument } from '../schemas/room.schema';
import { AvailabilityResponseDto } from './availability-response.dto';
import { BlockedRangeResponseDto } from './blocked-range-response.dto';
import { RoomResponseDto } from './room-response.dto';

/** HTL-03..06: one room with everything the moderator edits: its fields, availability ranges and blocks. */
export class RoomDetailsResponseDto extends RoomResponseDto {
  @ApiProperty({
    type: [AvailabilityResponseDto],
    description: 'When the room is bookable (HTL-04), oldest first. Use an `id` as `rangeId` to change a range (HTL-05).',
  })
  availability: AvailabilityResponseDto[];

  @ApiProperty({
    type: [BlockedRangeResponseDto],
    description: 'Blocked dates (HTL-06), oldest first. A night inside a block is not bookable even if a range covers it.',
  })
  blockedRanges: BlockedRangeResponseDto[];

  static fromRoom(room: RoomDocument): RoomDetailsResponseDto {
    const roomId = room._id.toString();
    const hotelId = room.hotelId.toString();
    const range = (r: { _id: { toString(): string }; startDate: string; endDate: string }) =>
      ({ id: r._id.toString(), roomId, hotelId, startDate: r.startDate, endDate: r.endDate });
    return {
      ...RoomResponseDto.from(room),
      availability: (room.availability ?? []).map(range),
      blockedRanges: (room.blockedRanges ?? []).map(range),
    };
  }
}
