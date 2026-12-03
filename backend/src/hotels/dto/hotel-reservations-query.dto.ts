import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { BookingStatus, PaginationDto } from '../../common';

export class HotelReservationsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: BookingStatus, description: 'Filter reservations by booking status.' })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;
}
