import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { hashSync } from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AuthModule } from '../src/auth/auth.module';
import { Role } from '../src/common';
import configuration from '../src/config/configuration';
import { HotelsModule } from '../src/hotels/hotels.module';
import { setupApp } from '../src/setup-app';
import { TEST_ACCESS_SECRET, TEST_REFRESH_SECRET } from './helpers/auth-test-app';

describe('HTL-03..06 read my rooms (e2e)', () => {
  let app: INestApplication;
  let mongo: MongoMemoryReplSet; // blocking and taking a room off sale run in transactions
  let connection: Connection;

  const PASSWORD = 'Passw0rdOK';
  const http = () => request(app.getHttpServer());
  const room = (name: string, over: Record<string, unknown> = {}) =>
    ({ name, type: 'Double', beds: 2, maxOccupancy: 3, pricePerNightCents: 8500, ...over });

  const insertUser = (email: string, extra: Record<string, unknown>) =>
    connection.collection('users').insertOne({
      name: 'Seeded', email, passwordHash: hashSync(PASSWORD, 4), status: 'ACTIVE', consentAcceptedAt: new Date(),
      preferredCurrency: 'USD', createdAt: new Date(), updatedAt: new Date(), ...extra,
    });

  const loginCookie = async (email: string): Promise<string> => {
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    return ((res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('access_token=')) as string).split(';')[0];
  };

  let admin: string;
  let userCookie: string;
  let modA: string;
  let modB: string;
  let hotelA: string;
  let hotelB: string;
  let roomA: string;
  let rangeId: string;
  let blockId: string;
  let roomB: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = TEST_ACCESS_SECRET;
    process.env.JWT_REFRESH_SECRET = TEST_REFRESH_SECRET;
    process.env.COOKIE_SECURE = 'false';
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [configuration] }),
        MongooseModule.forRoot(mongo.getUri()),
        AuthModule,
        HotelsModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    connection = app.get<Connection>(getConnectionToken());
    await connection.model('Hotel').init();
    await connection.model('Room').init();

    await connection.collection('cities').insertMany([{ city_id: 'CAI', name: 'Cairo', country_code: 'EG' }]);
    await insertUser('admin@example.com', { role: Role.ADMIN });
    admin = await loginCookie('admin@example.com');
    const hotel = (name: string) => ({ name, address: '12 Corniche', cityId: 'CAI', description: 'Hotel.', starRating: 4 });
    hotelA = (await http().post('/api/hotels').set('Cookie', admin).send(hotel('Hotel A')).expect(201)).body.id;
    hotelB = (await http().post('/api/hotels').set('Cookie', admin).send(hotel('Hotel B')).expect(201)).body.id;

    await insertUser('user@example.com', { role: Role.USER });
    await insertUser('moda@example.com', { role: Role.HOTEL_MODERATOR, hotelId: new Types.ObjectId(hotelA) });
    await insertUser('modb@example.com', { role: Role.HOTEL_MODERATOR, hotelId: new Types.ObjectId(hotelB) });
    userCookie = await loginCookie('user@example.com');
    modA = await loginCookie('moda@example.com');
    modB = await loginCookie('modb@example.com');

    // Hotel A: three rooms added out of name order, one taken off sale, one with a range and a block.
    for (const name of ['201', '101', 'Sea View']) {
      await http().post(`/api/hotels/${hotelA}/rooms`).set('Cookie', modA).send(room(name)).expect(201);
    }
    const rooms = await connection.collection('rooms').find({ hotelId: new Types.ObjectId(hotelA) }).toArray();
    roomA = rooms.find((r) => r.name === '101')!._id.toString();
    const seaView = rooms.find((r) => r.name === 'Sea View')!._id.toString();
    await http().patch(`/api/hotels/${hotelA}/rooms/${seaView}/availability`).set('Cookie', modA).send({ isActive: false }).expect(200);
    rangeId = (await http().post(`/api/hotels/${hotelA}/rooms/${roomA}/availability`).set('Cookie', modA)
      .send({ startDate: '2027-03-01', endDate: '2027-03-31' }).expect(201)).body.id;
    blockId = (await http().patch(`/api/hotels/${hotelA}/rooms/${roomA}/availability`).set('Cookie', modA)
      .send({ block: { startDate: '2027-03-10', endDate: '2027-03-12' } }).expect(200)).body.id;
    roomB = (await http().post(`/api/hotels/${hotelB}/rooms`).set('Cookie', modB).send(room('B1')).expect(201)).body.id;
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
  });

  describe('GET /api/hotels/:id/rooms', () => {
    it('lists the rooms of my own hotel by name, active and inactive, paginated, without ranges', async () => {
      const res = await http().get(`/api/hotels/${hotelA}/rooms`).set('Cookie', modA).expect(200);
      expect(res.body).toMatchObject({ page: 1, limit: 10, total: 3, totalPages: 1 });
      expect(res.body.items.map((r: { name: string }) => r.name)).toEqual(['101', '201', 'Sea View']);
      expect(res.body.items[0]).toEqual({
        id: roomA, hotelId: hotelA, name: '101', type: 'Double', beds: 2, maxOccupancy: 3,
        pricePerNightCents: 8500, currency: 'USD', isActive: true,
        createdAt: expect.any(String), updatedAt: expect.any(String),
      });
      expect(res.body.items[2]).toMatchObject({ name: 'Sea View', isActive: false });
    });

    it('pages with page and limit', async () => {
      const res = await http().get(`/api/hotels/${hotelA}/rooms?page=2&limit=2`).set('Cookie', modA).expect(200);
      expect(res.body).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect(res.body.items.map((r: { name: string }) => r.name)).toEqual(['Sea View']);
    });

    it("403 for another moderator's hotel and for an unknown or malformed hotel id", async () => {
      await http().get(`/api/hotels/${hotelA}/rooms`).set('Cookie', modB).expect(403);
      await http().get(`/api/hotels/${new Types.ObjectId().toString()}/rooms`).set('Cookie', modA).expect(403);
      await http().get('/api/hotels/not-an-id/rooms').set('Cookie', modA).expect(403);
    });

    it('401 without login; 403 for a user and for an admin; 400 for a bad limit', async () => {
      await http().get(`/api/hotels/${hotelA}/rooms`).expect(401);
      await http().get(`/api/hotels/${hotelA}/rooms`).set('Cookie', userCookie).expect(403);
      await http().get(`/api/hotels/${hotelA}/rooms`).set('Cookie', admin).expect(403);
      await http().get(`/api/hotels/${hotelA}/rooms?limit=51`).set('Cookie', modA).expect(400);
    });
  });

  describe('GET /api/hotels/:id/rooms/:roomId', () => {
    it('returns my room with its availability ranges and blocks, each with an id', async () => {
      const res = await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).set('Cookie', modA).expect(200);
      expect(res.body).toMatchObject({ id: roomA, name: '101', beds: 2, maxOccupancy: 3, pricePerNightCents: 8500, isActive: true });
      expect(res.body.availability).toEqual([{ id: rangeId, roomId: roomA, hotelId: hotelA, startDate: '2027-03-01', endDate: '2027-03-31' }]);
      expect(res.body.blockedRanges).toEqual([{ id: blockId, roomId: roomA, hotelId: hotelA, startDate: '2027-03-10', endDate: '2027-03-12' }]);
      expect(res.body.nameKey).toBeUndefined();
    });

    it('the range id it returns can be used to change that range (HTL-05)', async () => {
      await http().patch(`/api/hotels/${hotelA}/rooms/${roomA}/availability`).set('Cookie', modA)
        .send({ rangeId, endDate: '2027-04-15' }).expect(200);
      const res = await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).set('Cookie', modA).expect(200);
      expect(res.body.availability[0]).toMatchObject({ id: rangeId, endDate: '2027-04-15' });
    });

    it('404 for a room of another hotel, an unknown room and a malformed room id', async () => {
      await http().get(`/api/hotels/${hotelA}/rooms/${roomB}`).set('Cookie', modA).expect(404);
      await http().get(`/api/hotels/${hotelA}/rooms/${new Types.ObjectId().toString()}`).set('Cookie', modA).expect(404);
      const res = await http().get(`/api/hotels/${hotelA}/rooms/not-an-id`).set('Cookie', modA).expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, message: 'Room not found' });
    });

    it("403 for another moderator's hotel, a user and an admin; 401 without login", async () => {
      await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).set('Cookie', modB).expect(403);
      await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).set('Cookie', userCookie).expect(403);
      await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).set('Cookie', admin).expect(403);
      await http().get(`/api/hotels/${hotelA}/rooms/${roomA}`).expect(401);
    });

    it('does not take over the public GET .../rooms/available route', async () => {
      const res = await http().get(`/api/hotels/${hotelA}/rooms/available?checkIn=2027-03-02&checkOut=2027-03-04`).expect(200);
      expect(res.body.items.map((r: { name: string }) => r.name)).toEqual(['101']);
    });
  });
});
