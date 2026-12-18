import { stopModel } from '../models/stopModel.js';
import { isLat, isLng } from '../utils/validators.js';
import { stopView } from '../views/presenters.js';
import { syncTrip } from './realtimeController.js';

export const stopController = {
  async add(req, res) {
    const { name, lat, lng } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || !isLat(lat) || !isLng(lng)) {
      return res.status(400).json({ error: 'Stop needs a name and valid coordinates' });
    }
    const radiusM = Math.min(1000, Math.max(20, Math.round(Number(req.body?.radiusM) || 100)));
    const stop = await stopModel.add({ tripId: req.tripId, name: name.trim().slice(0, 120), lat, lng, radiusM });
    await syncTrip(req.tripId);
    return res.status(201).json(stopView(stop));
  },

  async remove(req, res) {
    const removed = await stopModel.remove(req.tripId, Number(req.params.stopId));
    if (!removed) return res.status(404).json({ error: 'Stop not found' });
    await syncTrip(req.tripId);
    return res.json({ ok: true });
  },
};
