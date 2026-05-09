interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

class InMemoryCache {
  private store = new Map<string, CacheEntry<any>>();

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.data as T;
  }

  set<T>(key: string, data: T, ttlSeconds: number): void {
    this.store.set(key, {
      data,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  // Delete a specific key
  del(key: string): void {
    this.store.delete(key);
  }

  // Delete all keys that start with a prefix (e.g. invalidate all leaderboard pages)
  delByPrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  size(): number {
    return this.store.size;
  }
}

// Singleton shared across the app
export const cache = new InMemoryCache();

// TTLs (seconds)
export const TTL = {
  CHALLENGES_LIST:    300,  // 5 min  — challenge list rarely changes
  CHALLENGE_BY_ID:    600,  // 10 min — individual challenge content never changes
  CHALLENGE_DAILY:    300,  // 5 min  — rotated once a day
  LEADERBOARD:         60,  // 60 sec — refreshed on every attempt submit
  USER_PROFILE:        60,  // 60 sec — refreshed on profile update
};

// Key builders (centralised so routes and invalidations always match)
export const CacheKey = {
  challengesList:  (page: number, pageSize: number) => `challenges:list:${page}:${pageSize}`,
  challengeById:   (id: string)                     => `challenges:id:${id}`,
  challengeDaily:  ()                                => `challenges:daily`,
  leaderboard:     (sort: string, page: number, pageSize: number) => `leaderboards:${sort}:${page}:${pageSize}`,
  userProfile:     (username: string)                => `users:${username}`,
};
