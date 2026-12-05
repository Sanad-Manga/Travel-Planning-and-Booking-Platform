import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  assertHoldAllowed,
  AuthenticatedUser,
  BookingStatus,
  BookingType,
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  HOLD_MINUTES,
  isCalendarDate,
  NotificationType,
  PaginatedResponse,
  PLATFORM_CURRENCY,
  Role,
  toPaginated,
} from '../common';
import { NotificationsService } from '../notifications';
import { BookingLifecycle, BookingProviderRegistry } from '../payments';
import { BookingPolicies, BookingProvider, BookingStatusSnapshot } from '../payments/booking-provider.interface';
import { RefundsService } from '../refunds';
import { UsersService } from '../users/users.service';
import { UpcomingBookingsChecker, UpcomingBookingsRegistry } from '../users/upcoming-bookings';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { HotelBookingDetailsDto } from './dto/hotel-booking-details.dto';
import { HotelBookingResponseDto } from './dto/hotel-booking-response.dto';
import { HotelBookingSummaryDto, HotelOfBooking } from './dto/hotel-booking-summary.dto';
import { MyHotelBookingsQueryDto } from './dto/my-hotel-bookings-query.dto';
import { HotelReservationsPageDto } from './dto/hotel-reservation-list.dto';
import { HotelReservationsQueryDto } from './dto/hotel-reservations-query.dto';
import { coversStay, nightsBetween, rangeOverlaps, stayTotalCents, todayUtc } from './hotel-availability.rules';
import { groupFilter, groupSort } from './hotel-booking-groups';
import { HotelsService } from './hotels.service';
import { RoomReservations } from './room-reservations';
import { Hotel } from './schemas/hotel.schema';
import { HotelBooking, HotelBookingLean } from './schemas/hotel-booking.schema';
import { HotelReview } from './schemas/hotel-review.schema';
import { Room } from './schemas/room.schema';

type SelectedRoom = Room & { _id: Types.ObjectId; __v?: number };

interface FieldError {
  field: string;
  message: string;
}

const HOTEL_COMPLETION_BATCH_SIZE = 100;

@Injectable()
export class HotelBookingsService implements RoomReservations, BookingProvider, UpcomingBookingsChecker, OnModuleInit {
  private readonly logger = new Logger(HotelBookingsService.name);

  constructor(
    @InjectModel(HotelBooking.name) private readonly bookings: Model<HotelBooking>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Room.name) private readonly rooms: Model<Room>,
    @InjectModel(HotelReview.name) private readonly reviews: Model<HotelReview>,
    @InjectConnection() private readonly connection: Connection,
    private readonly bookingProviders: BookingProviderRegistry,
    private readonly upcomingBookings: UpcomingBookingsRegistry,
    private readonly notifications: NotificationsService,
    private readonly hotelsService: HotelsService,
    private readonly bookingLifecycle: BookingLifecycle,
    private readonly refunds: RefundsService,
    private readonly users: UsersService,
  ) {}

  onModuleInit(): void {
    this.bookingProviders.register(BookingType.HOTEL, this);
    this.upcomingBookings.register(BookingType.HOTEL, this);
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateHotelBookingDto,
    now: Date = new Date(),
  ): Promise<HotelBookingResponseDto> {
    if (user.role !== Role.USER) {
      throw new ForbiddenException('Only a registered traveler can create a hotel reservation');
    }
    this.assertRequest(dto, now);

    const roomIds = dto.rooms.map((item) => new Types.ObjectId(item.roomId));
    const nights = nightsBetween(dto.checkIn, dto.checkOut);
    const holdExpiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);

    const booking = await this.connection.transaction(async (session) => {
      await assertHoldAllowed(this.connection, user.userId, now, session);
      const selectedRooms = await this.rooms
        // HTL-06: a room whose blocked range overlaps the stay is treated like an inactive one (409 below).
        .find({
          _id: { $in: roomIds },
          isActive: true,
          blockedRanges: { $not: { $elemMatch: rangeOverlaps(dto.checkIn, dto.checkOut) } },
        })
        .select('hotelId name type maxOccupancy pricePerNightCents availability')
        .session(session)
        .lean<SelectedRoom[]>()
        .exec();
      if (selectedRooms.length !== roomIds.length) {
        throw new ConflictException('One or more selected rooms are no longer available');
      }

      const hotelId = selectedRooms[0].hotelId;
      if (selectedRooms.some((room) => !room.hotelId.equals(hotelId))) {
        throw this.inputError('rooms', 'all selected rooms must belong to the same hotel');
      }

      const activeHotel = await this.hotels.exists({ _id: hotelId, isActive: true }).session(session);
      if (!activeHotel) throw new NotFoundException('Hotel not found');

      const roomById = new Map(selectedRooms.map((room) => [room._id.toString(), room]));
      const stayRooms = dto.rooms.map((assignment) => {
        const room = roomById.get(assignment.roomId);
        if (!room || !coversStay(room.availability ?? [], dto.checkIn, dto.checkOut)) {
          throw new ConflictException('One or more selected rooms are not available for the full stay');
        }
        if (assignment.adults + assignment.children > room.maxOccupancy) {
          throw this.inputError(`rooms.${assignment.roomId}`, `guest count exceeds this room's maximum occupancy of ${room.maxOccupancy}`);
        }
        return { assignment, room };
      });

      await this.serializeRoomUpdates(stayRooms.map(({ room }) => room._id), session);

      const reserved = await this.reservedRoomIds(roomIds, dto.checkIn, dto.checkOut, now, session);
      if (roomIds.some((roomId) => reserved.has(roomId.toString()))) {
        throw new ConflictException('One or more selected rooms are already reserved or held for these dates');
      }

      const bookingRooms = stayRooms.map(({ assignment, room }) => ({
        roomId: room._id,
        adults: assignment.adults,
        children: assignment.children,
        name: room.name,
        type: room.type,
        maxOccupancy: room.maxOccupancy,
        pricePerNightCents: room.pricePerNightCents,
        totalCents: stayTotalCents(room.pricePerNightCents, nights),
      }));
      const totalCents = bookingRooms.reduce((sum, room) => sum + room.totalCents, 0);
      if (!Number.isSafeInteger(totalCents)) {
        throw this.inputError('rooms', 'the reservation total exceeds the supported amount');
      }

      const [created] = await this.bookings.create(
        [
          {
            userId: new Types.ObjectId(user.userId),
            hotelId,
            checkIn: dto.checkIn,
            checkOut: dto.checkOut,
            nights,
            rooms: bookingRooms,
            totalCents,
            currency: PLATFORM_CURRENCY,
            status: BookingStatus.PENDING_PAYMENT,
            holdExpiresAt,
          },
        ],
        { session },
      );
      return created;
    });

    return HotelBookingResponseDto.from(booking);
  }

  /**
   * HTL-20: the traveler's own reservations, one page, optionally one group (see hotel-booking-groups.ts).
   * The owner is part of the query, so another traveler's reservation can never be in the page or in the total.
   */
  async findMine(
    user: AuthenticatedUser,
    query: MyHotelBookingsQueryDto,
    now: Date = new Date(),
  ): Promise<PaginatedResponse<HotelBookingSummaryDto>> {
    const filter = { userId: new Types.ObjectId(user.userId), ...(query.group ? groupFilter(query.group, now) : {}) };
    const [rows, total] = await Promise.all([
      this.bookings
        .find(filter)
        .sort(groupSort(query.group))
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean<HotelBookingLean[]>()
        .exec(),
      this.bookings.countDocuments(filter).exec(),
    ]);

    const hotelsById = await this.hotelsOf(rows.map((row) => row.hotelId));
    const items = rows.map((row) => HotelBookingSummaryDto.from(row, hotelsById.get(row.hotelId.toString()), now));
    return toPaginated(items, total, query.page, query.limit);
  }

  /** The hotels of some reservations in one query, hidden (inactive) hotels included: a stay outlives its listing. */
  private async hotelsOf(hotelIds: Types.ObjectId[]): Promise<Map<string, NonNullable<HotelOfBooking>>> {
    if (hotelIds.length === 0) return new Map();
    const hotels = await this.hotels
      .find({ _id: { $in: hotelIds } })
      .select('name address cityId checkInTime checkOutTime')
      .lean<(NonNullable<HotelOfBooking> & { _id: Types.ObjectId })[]>()
      .exec();
    return new Map(hotels.map((hotel) => [hotel._id.toString(), hotel]));
  }

  /** RoomReservations: one query for all rooms that overlap a confirmed stay or a live hold. */
  findReservedRoomIds(roomIds: string[], startDate: string, endDate: string, session?: ClientSession): Promise<Set<string>> {
    const ids = roomIds.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (ids.length === 0) return Promise.resolve(new Set());
    return this.reservedRoomIds(ids, startDate, endDate, new Date(), session);
  }

  /** HTL-06 (deleting a room): any reservation record that mentions the room, whatever its status. */
  async hasAnyReservation(roomId: string, session?: ClientSession): Promise<boolean> {
    if (!Types.ObjectId.isValid(roomId)) return false;
    const query = this.bookings.exists({ 'rooms.roomId': new Types.ObjectId(roomId) });
    if (session) query.session(session);
    return (await query) !== null;
  }

  async hasConfirmedReservation(roomId: string, startDate: string, endDate: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(roomId)) return false;
    const exists = await this.bookings.exists({
      'rooms.roomId': new Types.ObjectId(roomId),
      status: BookingStatus.CONFIRMED,
      checkIn: { $lt: endDate },
      checkOut: { $gt: startDate },
    });
    return exists !== null;
  }

  /** PAY-01: expose the stored reservation total through the documented payable shape. */
  async getPayable(
    id: string,
    userId: string,
  ): Promise<{ amountCents: number; currency: string; status: BookingStatus; holdExpiresAt: Date | null } | null> {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(userId)) return null;
    const booking = await this.bookings
      .findOne({ _id: new Types.ObjectId(id), userId: new Types.ObjectId(userId) })
      .select('totalCents currency status holdExpiresAt')
      .lean<Pick<HotelBookingLean, 'totalCents' | 'currency' | 'status' | 'holdExpiresAt'>>()
      .exec();
    if (!booking) return null;
    return {
      amountCents: booking.totalCents,
      currency: booking.currency,
      status: booking.status,
      holdExpiresAt: booking.holdExpiresAt ?? null,
    };
  }

  async getStatus(id: string): Promise<BookingStatusSnapshot | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const booking = await this.bookings.findById(id).select('status holdExpiresAt').lean().exec();
    if (!booking) return null;
    return { status: booking.status, holdExpiresAt: booking.holdExpiresAt ?? null };
  }

  /** The reservation status is the inventory claim; changing it releases the rooms in this same transaction. */
  async applyStatus(id: string, from: BookingStatus, to: BookingStatus): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    let applied = false;
    await this.connection.transaction(async (session) => {
      applied = false;
      const before = await this.bookings
        .findOneAndUpdate(
          { _id: new Types.ObjectId(id), status: from },
          { $set: { status: to }, $unset: { holdExpiresAt: '' } },
          { session },
        )
        .select('_id')
        .lean()
        .exec();
      applied = before !== null;
    });
    return applied;
  }

  /**
   * Idempotent payment confirmation, also used by BookingLifecycle's late-paid expiry path. A payment that arrives after
   * the hold ran out confirms only if every room is still free; otherwise the reservation expires and the answer is false,
   * which makes Payments refund the money.
   */
  async markConfirmed(id: string, paymentRef: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;

    let outcome: { kind: 'CONFIRMED_NOW' | 'ALREADY' | 'REFUSED'; booking?: HotelBookingLean } = { kind: 'REFUSED' };
    await this.connection.transaction(async (session) => {
      outcome = { kind: 'REFUSED' };
      const now = new Date();
      const lapsed = await this.bookings
        .findOne({ _id: new Types.ObjectId(id), status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: now } })
        .select('rooms.roomId checkIn checkOut')
        .session(session)
        .lean<Pick<HotelBookingLean, 'rooms' | 'checkIn' | 'checkOut'>>()
        .exec();
      if (lapsed) {
        const roomIds = lapsed.rooms.map((room) => room.roomId);
        // Same lock as a new hold, so nobody can take a room between this check and the confirmation.
        await this.serializeRoomUpdates(roomIds, session);
        // This reservation's own hold has lapsed, so only other reservations can count here.
        const taken = await this.reservedRoomIds(roomIds, lapsed.checkIn, lapsed.checkOut, now, session);
        if (taken.size > 0) {
          await this.bookings
            .updateOne(
              { _id: new Types.ObjectId(id), status: BookingStatus.PENDING_PAYMENT },
              { $set: { status: BookingStatus.EXPIRED }, $unset: { holdExpiresAt: '' } },
              { session },
            )
            .exec();
          return;
        }
      }
      const before = await this.bookings
        .findOneAndUpdate(
          { _id: new Types.ObjectId(id), status: BookingStatus.PENDING_PAYMENT },
          {
            $set: {
              status: BookingStatus.CONFIRMED,
              paymentRef,
              bookingReference: `HTL-${randomBytes(8).toString('hex').toUpperCase()}`,
            },
            $unset: { holdExpiresAt: '' },
          },
          { session },
        )
        .lean<HotelBookingLean>()
        .exec();
      if (before) {
        outcome = { kind: 'CONFIRMED_NOW', booking: before };
        return;
      }

      const existing = await this.bookings
        .findById(id)
        .session(session)
        .select('status paymentRef')
        .lean<Pick<HotelBookingLean, 'status' | 'paymentRef'>>()
        .exec();
      if (existing?.status === BookingStatus.CONFIRMED && existing.paymentRef === paymentRef) {
        outcome = { kind: 'ALREADY' };
      }
    });

    if (outcome.kind === 'CONFIRMED_NOW' && outcome.booking) {
      await this.notifications.notify({
        userId: outcome.booking.userId.toString(),
        type: NotificationType.BOOKING_CONFIRMED,
        title: 'Hotel reservation confirmed',
        message: 'Your payment was received and your hotel reservation is confirmed.',
      });
    }
    return outcome.kind !== 'REFUSED';
  }

  async getForUser(
    id: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<HotelBookingResponseDto | null> {
    const booking = await this.loadOwnedFresh(id, userId, now);
    return booking ? HotelBookingResponseDto.from(booking) : null;
  }

  /**
   * HTL-17 + HTL-20: the same read as getForUser (owner only, null for someone else's or an unknown id, a lapsed hold is expired and
   * a finished stay completed first), with the hotel, the guests, the group and the refund of the reservation added.
   */
  async getDetailsForUser(
    id: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<HotelBookingDetailsDto | null> {
    const booking = await this.loadOwnedFresh(id, userId, now);
    if (!booking) return null;

    const [hotels, refund, review] = await Promise.all([
      this.hotelsOf([booking.hotelId]),
      // PAY-03: the refund recorded for this reservation, null if none. Read through its service, never its collection.
      this.refunds.getLatestForBooking(BookingType.HOTEL, id),
      // HTL-23: the owner's review of this stay (at most one per booking: unique index on bookingId), hidden ones included.
      this.reviews
        .findOne({ bookingId: booking._id }, { rating: 1, comment: 1, createdAt: 1 })
        .lean<{ _id: { toString(): string }; rating: number; comment?: string; createdAt?: Date }>()
        .exec(),
    ]);
    return HotelBookingDetailsDto.of(booking, hotels.get(booking.hotelId.toString()), refund, now, review);
  }

  /** The reservation of this owner, after a lapsed hold is expired and a finished stay is completed; null if it is not theirs. */
  private async loadOwnedFresh(id: string, userId: string, now: Date): Promise<HotelBookingLean | null> {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(userId)) return null;
    const ownerFilter = { _id: new Types.ObjectId(id), userId: new Types.ObjectId(userId) };
    const owned = await this.bookings
      .findOne(ownerFilter)
      .lean<HotelBookingLean>()
      .exec();
    if (!owned) return null;

    await this.bookingLifecycle.expireIfDue(BookingType.HOTEL, id, now);
    await this.completeStayIfDue(id, now);

    return this.bookings
      .findOne(ownerFilter)
      .lean<HotelBookingLean>()
      .exec();
  }

  /**
   * HTL-22: a hotel moderator lists the reservations of THEIR hotel. Read-only, newest first (`createdAt`, then
   * `_id`, so pages never repeat or skip a row). Role and ownership are re-checked in the service, and any other,
   * unknown or malformed hotel id answers 403, like HTL-01/HTL-08 (hotel profiles are public, so there is nothing
   * to hide). Guest display names come from the owning Users module; an account that no longer exists is shown as
   * "Deleted user". Payment references and Stripe data are never selected.
   */
  async listForHotel(
    hotelId: string,
    actor: AuthenticatedUser,
    query: HotelReservationsQueryDto,
  ): Promise<HotelReservationsPageDto> {
    if (actor.role !== Role.HOTEL_MODERATOR) {
      throw new ForbiddenException('Only a hotel moderator can view hotel reservations');
    }
    if (!actor.hotelId || !Types.ObjectId.isValid(hotelId) || actor.hotelId !== hotelId) {
      throw new ForbiddenException('You can only view reservations for your own hotel');
    }

    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const filter = {
      hotelId: new Types.ObjectId(hotelId),
      ...(query.status ? { status: query.status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.bookings
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('userId checkIn checkOut status bookingReference totalCents currency')
        .lean<
          Pick<
            HotelBookingLean,
            '_id' | 'userId' | 'checkIn' | 'checkOut' | 'status' | 'bookingReference' | 'totalCents' | 'currency'
          >[]
        >()
        .exec(),
      this.bookings.countDocuments(filter).exec(),
    ]);

    const userIds = [...new Set(rows.map((row) => row.userId.toString()))];
    const guestNames = new Map<string, string>();
    for (const guest of await Promise.all(userIds.map((id) => this.users.findById(id)))) {
      if (guest) guestNames.set(guest._id.toString(), guest.name);
    }

    return toPaginated(
      rows.map((row) => ({
        id: row._id.toString(),
        bookingReference: row.bookingReference ?? null,
        guest: {
          userId: row.userId.toString(),
          name: guestNames.get(row.userId.toString()) ?? 'Deleted user',
        },
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        totalCents: row.totalCents,
        currency: row.currency,
        status: row.status,
      })),
      total,
      page,
      limit,
    );
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, { timeZone: 'UTC' })
  async completeCheckedOutStays(): Promise<void> {
    await this.completePastStays();
  }

  async completePastStays(now: Date = new Date()): Promise<number> {
    const checkoutDate = todayUtc(now);
    let afterId: Types.ObjectId | undefined;
    let completed = 0;

    for (;;) {
      const due = await this.bookings
        .find({
          status: BookingStatus.CONFIRMED,
          checkOut: { $lt: checkoutDate },
          ...(afterId ? { _id: { $gt: afterId } } : {}),
        })
        .sort({ _id: 1 })
        .limit(HOTEL_COMPLETION_BATCH_SIZE)
        .select('_id')
        .lean<{ _id: Types.ObjectId }[]>()
        .exec();
      if (due.length === 0) return completed;

      for (const { _id } of due) {
        try {
          await this.bookingLifecycle.transition(
            BookingType.HOTEL,
            _id.toString(),
            BookingStatus.COMPLETED,
          );
          completed += 1;
        } catch (error) {
          if (
            !(error instanceof ConflictException) &&
            !(error instanceof NotFoundException)
          ) {
            // One unexpected failure must not leave every later stay CONFIRMED until tomorrow night;
            // the cursor moves past this id below, so it cannot block the page behind it either.
            this.logger.error(
              `Could not complete hotel booking ${_id.toString()}`,
              error instanceof Error ? error.stack : String(error),
            );
          }
        }
        afterId = _id;
      }

      if (due.length < HOTEL_COMPLETION_BATCH_SIZE) return completed;
    }
  }

  async getPolicies(id: string): Promise<BookingPolicies | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const booking = await this.bookings
      .findById(id)
      .select('userId hotelId')
      .lean<Pick<HotelBookingLean, 'userId' | 'hotelId'>>()
      .exec();
    if (!booking) return null;

    const policies = await this.hotelsService.getPolicies(booking.hotelId.toString());
    return {
      ownerId: booking.userId.toString(),
      cancellationTiers: policies.cancellationTiers,
      checkInTime: policies.checkInTime,
      checkOutTime: policies.checkOutTime,
    };
  }

  async findExpiredHolds(now: Date, limit: number, afterId?: string): Promise<string[]> {
    if (afterId !== undefined && !Types.ObjectId.isValid(afterId)) return [];
    const rows = await this.bookings
      .find({
        status: BookingStatus.PENDING_PAYMENT,
        holdExpiresAt: { $lte: now },
        ...(afterId ? { _id: { $gt: new Types.ObjectId(afterId) } } : {}),
      })
      .sort({ _id: 1 })
      .limit(limit)
      .select('_id')
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    return rows.map((row) => row._id.toString());
  }

  /** ACC-12: only confirmed stays whose UTC check-in date is today or later block deactivation. */
  async hasUpcomingConfirmedBookings(userId: string, now: Date): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId)) return false;
    const exists = await this.bookings.exists({
      userId: new Types.ObjectId(userId),
      status: BookingStatus.CONFIRMED,
      checkIn: { $gte: todayUtc(now) },
    });
    return exists !== null;
  }

  private assertRequest(dto: CreateHotelBookingDto, now: Date): void {
    const details: FieldError[] = [];
    if (!isCalendarDate(dto.checkIn)) details.push({ field: 'checkIn', message: 'checkIn must be a valid calendar date' });
    if (!isCalendarDate(dto.checkOut)) details.push({ field: 'checkOut', message: 'checkOut must be a valid calendar date' });
    if (dto.checkOut <= dto.checkIn) details.push({ field: 'checkOut', message: 'checkOut must be after checkIn' });
    if (isCalendarDate(dto.checkIn) && dto.checkIn < todayUtc(now)) {
      details.push({ field: 'checkIn', message: 'checkIn cannot be in the past' });
    }
    if (dto.rooms.reduce((sum, room) => sum + room.adults, 0) < 1) {
      details.push({ field: 'rooms', message: 'at least one adult is required for the reservation' });
    }
    if (details.length > 0) throw new BadRequestException({ message: 'Validation failed', details });
  }

  private async completeStayIfDue(id: string, now: Date): Promise<void> {
    const booking = await this.bookings
      .findOne({ _id: new Types.ObjectId(id), status: BookingStatus.CONFIRMED })
      .select('checkOut')
      .lean<Pick<HotelBookingLean, 'checkOut'>>()
      .exec();
    if (!booking || booking.checkOut >= todayUtc(now)) return;

    try {
      await this.bookingLifecycle.transition(
        BookingType.HOTEL,
        id,
        BookingStatus.COMPLETED,
      );
    } catch (error) {
      if (
        !(error instanceof ConflictException) &&
        !(error instanceof NotFoundException)
      ) {
        throw error;
      }
    }
  }

  private async reservedRoomIds(
    roomIds: Types.ObjectId[],
    startDate: string,
    endDate: string,
    now: Date,
    session?: ClientSession,
  ): Promise<Set<string>> {
    const query = this.bookings
      .find({
        'rooms.roomId': { $in: roomIds },
        checkIn: { $lt: endDate },
        checkOut: { $gt: startDate },
        $or: [
          { status: BookingStatus.CONFIRMED },
          { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } },
        ],
      })
      .select('rooms.roomId');
    if (session) query.session(session);
    const rows = await query.lean<Pick<HotelBookingLean, 'rooms'>[]>().exec();
    return new Set(rows.flatMap((booking) => booking.rooms.map((room) => room.roomId.toString())));
  }

  /**
   * A transaction that only reads reservations could allow two simultaneous inserts for the same room.
   * Incrementing Mongoose's built-in version key makes transactions contend on each selected room document;
   * a retried transaction then observes the committed reservation before it creates another hold.
   */
  private async serializeRoomUpdates(roomIds: Types.ObjectId[], session: ClientSession): Promise<void> {
    // This uses the room version key to serialize competing holds; enabling optimistic concurrency on Room would also affect room edits.
    for (const roomId of [...roomIds].sort((a, b) => a.toString().localeCompare(b.toString()))) {
      const result = await this.rooms.updateOne({ _id: roomId }, { $inc: { __v: 1 } }, { session }).exec();
      if (result.matchedCount !== 1) {
        throw new ConflictException('One or more selected rooms are no longer available');
      }
    }
  }

  private inputError(field: string, message: string): BadRequestException {
    return new BadRequestException({ message: 'Validation failed', details: [{ field, message }] });
  }
}
