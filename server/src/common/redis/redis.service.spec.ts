import { RedisService } from './redis.service';

/**
 * The service is now a plain in-memory Map: no network to fake, so these
 * tests pin the contract callers rely on (JSON round-trip, TTL, del).
 */
describe('RedisService (in-memory)', () => {
  let service: RedisService;

  beforeEach(() => {
    service = new RedisService();
  });

  it('reads back what was stored as JSON', async () => {
    await service.setCached('key', [{ id: 'q1', title: 'Щука' }], 60);

    await expect(service.getCached('key')).resolves.toEqual([
      { id: 'q1', title: 'Щука' },
    ]);
  });

  it('treats a missing key and a non-JSON raw value as a miss', async () => {
    await expect(service.getCached('missing')).resolves.toBeNull();

    await service.set('raw', 'not-json');
    await expect(service.getCached('raw')).resolves.toBeNull();
    // ...but the raw string itself is still readable via get().
    await expect(service.get('raw')).resolves.toBe('not-json');
  });

  it('expires entries after their TTL', async () => {
    await service.setCached('key', [1], 0);
    await expect(service.getCached('key')).resolves.toBeNull();

    await service.set('ban:1', 'spam', { ex: 0 });
    await expect(service.get('ban:1')).resolves.toBeNull();
  });

  it('deletes entries and reports how many were removed', async () => {
    await service.set('ban:1', 'spam');
    await expect(service.del('ban:1')).resolves.toBe(1);
    await expect(service.del('ban:1')).resolves.toBe(0);
    await expect(service.get('ban:1')).resolves.toBeNull();
  });
});
