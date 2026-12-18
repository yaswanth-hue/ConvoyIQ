// "Views" for the JSON API: shape model rows into the response contract the frontend relies on.

export const userView = (u) => ({ id: u.id, name: u.name, email: u.email });
export const authView = (token, user) => ({ token, user: userView(user) });

export const stopView = (s) => ({
  id: s.id, name: s.name, lat: s.lat, lng: s.lng, radiusM: s.radius_m, seq: s.seq,
});

export const tripCreatedView = ({ id, code, name }) => ({ id, code, name });
export const tripJoinedView = (t) => ({ id: t.id, name: t.name });

export const tripDetailView = (trip, members, stops) => ({
  id: trip.id,
  code: trip.code,
  name: trip.name,
  ownerId: trip.owner_id,
  status: trip.status,
  destLat: trip.destination_lat,
  destLng: trip.destination_lng,
  destName: trip.destination_name,
  members: members.map((m) => ({ id: m.id, name: m.name, role: m.role })),
  stops: stops.map(stopView),
});

export const destinationView = (dest) => (dest.lat == null ? null : dest);
