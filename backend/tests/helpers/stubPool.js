// In-memory stand-in for the MySQL pool, only for the realtime integration test.
export const stubPool = {
  async query(sql) {
    if (/FROM trip_members/.test(sql)) return [[{ 1: 1, role: 'member' }]];
    if (/FROM trips WHERE id/.test(sql)) {
      return [[{ owner_id: 1, destination_lat: 17.1, destination_lng: 78, destination_name: 'Test Destination' }]];
    }
    if (/FROM stops/.test(sql)) return [[]];
    return [{ insertId: 1, affectedRows: 1 }];
  },
  async getConnection() { throw new Error('not available in stub'); },
};
