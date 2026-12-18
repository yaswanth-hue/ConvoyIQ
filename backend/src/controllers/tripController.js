import { tripModel } from '../models/tripModel.js';
import { stopModel } from '../models/stopModel.js';
import { generateTripCode } from '../services/tripCode.js';
import { parseDestination, str } from '../utils/validators.js';
import { tripCreatedView, tripJoinedView, tripDetailView, destinationView } from '../views/presenters.js';
import { syncTrip } from './realtimeController.js';

export const tripController = {
  async create(req, res) {
    const name = str(req.body?.name).trim();
    if (!name) return res.status(400).json({ error: 'Trip name required' });
    const destination = parseDestination(req.body?.destination);
    if (destination === undefined) return res.status(400).json({ error: 'Invalid destination coordinates' });
    const { id, code } = await tripModel.createWithOwner({
      name: name.slice(0, 120), ownerId: req.user.id, destination, makeCode: generateTripCode,
    });
    return res.status(201).json(tripCreatedView({ id, code, name }));
  },

  async join(req, res) {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const trip = await tripModel.findByCode(code);
    if (!trip) return res.status(404).json({ error: 'No trip with that code' });
    if (trip.status === 'ended') return res.status(410).json({ error: 'This trip has ended' });
    await tripModel.addMember(trip.id, req.user.id);
    return res.json(tripJoinedView(trip));
  },

  async list(req, res) {
    return res.json(await tripModel.listForUser(req.user.id));
  },

  async detail(req, res) {
    const [trip, members, stops] = await Promise.all([
      tripModel.findById(req.tripId), tripModel.listMembers(req.tripId), stopModel.list(req.tripId),
    ]);
    return res.json(tripDetailView(trip, members, stops));
  },

  async setStatus(req, res) {
    const status = req.body?.status;
    if (!['planned', 'active', 'ended'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    await tripModel.setStatus(req.tripId, status);
    return res.json({ id: req.tripId, status });
  },

  /** Body: {lat,lng,name} to set, or {} to clear. */
  async setDestination(req, res) {
    const dest = parseDestination(req.body?.lat === undefined ? null : req.body);
    if (dest === undefined) return res.status(400).json({ error: 'Invalid destination coordinates' });
    await tripModel.setDestination(req.tripId, dest);
    await syncTrip(req.tripId);
    return res.json({ id: req.tripId, destination: destinationView(dest) });
  },
};
