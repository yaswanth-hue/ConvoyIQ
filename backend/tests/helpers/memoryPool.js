// Minimal in-memory fake of the MySQL pool: understands exactly the SQL our models issue.
// It tests controllers, middleware and JSON views, NOT SQL syntax (that needs a real MySQL).
export function createMemoryPool() {
  const db = { users: [], trips: [], members: [], stops: [], seq: { user: 0, trip: 0, stop: 0 } };
  const dup = () => Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });

  async function query(sql, p = []) {
    sql = sql.replace(/\s+/g, ' ').trim();
    // ---- users ----
    if (/^INSERT INTO users/.test(sql)) {
      if (db.users.some((u) => u.email === p[1])) throw dup();
      const u = { id: ++db.seq.user, name: p[0], email: p[1], password_hash: p[2] };
      db.users.push(u);
      return [{ insertId: u.id }];
    }
    if (/FROM users WHERE email/.test(sql)) return [db.users.filter((u) => u.email === p[0])];
    if (/FROM users WHERE id/.test(sql)) return [db.users.filter((u) => u.id === p[0])];
    // ---- trips ----
    if (/^INSERT INTO trips/.test(sql)) {
      if (db.trips.some((t) => t.code === p[0])) throw dup();
      const t = { id: ++db.seq.trip, code: p[0], name: p[1], owner_id: p[2], destination_lat: p[3],
        destination_lng: p[4], destination_name: p[5], status: 'planned' };
      db.trips.push(t);
      return [{ insertId: t.id }];
    }
    if (/^INSERT INTO trip_members .*'owner'/.test(sql)) { db.members.push({ trip_id: p[0], user_id: p[1], role: 'owner' }); return [{}]; }
    if (/^INSERT IGNORE INTO trip_members/.test(sql)) {
      if (!db.members.some((m) => m.trip_id === p[0] && m.user_id === p[1])) db.members.push({ trip_id: p[0], user_id: p[1], role: 'member' });
      return [{}];
    }
    if (/FROM trips WHERE code/.test(sql)) return [db.trips.filter((t) => t.code === p[0])];
    if (/FROM trips t JOIN trip_members tm/.test(sql)) {
      return [db.members.filter((m) => m.user_id === p[0]).map((m) => {
        const t = db.trips.find((x) => x.id === m.trip_id);
        return { id: t.id, code: t.code, name: t.name, status: t.status, role: m.role };
      })];
    }
    if (/FROM trips WHERE id/.test(sql)) return [db.trips.filter((t) => t.id === p[0])];
    if (/^UPDATE trips SET status/.test(sql)) { db.trips.find((t) => t.id === p[1]).status = p[0]; return [{}]; }
    if (/^UPDATE trips SET destination_lat/.test(sql)) {
      const t = db.trips.find((x) => x.id === p[3]);
      [t.destination_lat, t.destination_lng, t.destination_name] = p;
      return [{}];
    }
    // ---- members ----
    if (/SELECT u\.id, u\.name, tm\.role/.test(sql)) {
      return [db.members.filter((m) => m.trip_id === p[0]).map((m) => ({ ...db.users.find((u) => u.id === m.user_id), role: m.role }))];
    }
    if (/SELECT role FROM trip_members/.test(sql)) return [db.members.filter((m) => m.trip_id === p[0] && m.user_id === p[1])];
    if (/SELECT 1 FROM trip_members/.test(sql)) return [db.members.filter((m) => m.trip_id === p[0] && m.user_id === p[1]).map(() => ({ 1: 1 }))];
    // ---- stops ----
    if (/FROM stops WHERE trip_id = \? ORDER BY seq/.test(sql)) return [db.stops.filter((s) => s.trip_id === p[0]).sort((a, b) => a.seq - b.seq)];
    if (/COALESCE\(MAX\(seq\)/.test(sql)) return [[{ nextSeq: Math.max(0, ...db.stops.filter((s) => s.trip_id === p[0]).map((s) => s.seq)) + 1 }]];
    if (/^INSERT INTO stops/.test(sql)) {
      const s = { id: ++db.seq.stop, trip_id: p[0], name: p[1], lat: p[2], lng: p[3], radius_m: p[4], seq: p[5] };
      db.stops.push(s);
      return [{ insertId: s.id }];
    }
    if (/^DELETE FROM stops/.test(sql)) {
      const before = db.stops.length;
      db.stops = db.stops.filter((s) => !(s.id === p[0] && s.trip_id === p[1]));
      return [{ affectedRows: before - db.stops.length }];
    }
    // ---- telemetry logs ----
    if (/^INSERT INTO (alerts|location_samples|eta_log)/.test(sql)) return [{}];
    throw new Error(`memoryPool: unsupported SQL: ${sql}`);
  }

  return {
    query,
    async getConnection() {
      return { query, async beginTransaction() {}, async commit() {}, async rollback() {}, release() {} };
    },
    db,
  };
}
