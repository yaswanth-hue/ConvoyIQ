import { messageModel } from '../models/messageModel.js';
import { sendToTrip } from './realtimeController.js';

const AUDIO = /^data:audio\/[\w.+-]+(;codecs=[\w.,-]+)?;base64,[A-Za-z0-9+/=]+$/;
const view = (m) => ({ id: m.id, userId: m.user_id, name: m.name, text: m.text, audio: m.audio, durationS: m.duration_s, ts: Number(m.ts) });

export const messageController = {
    async list(req, res) {
        return res.json((await messageModel.list(req.tripId)).map(view));
    },
    async add(req, res) {
        const text = String(req.body?.text ?? '').trim().slice(0, 500) || null;
        const audio = typeof req.body?.audio === 'string' && AUDIO.test(req.body.audio) ? req.body.audio : null;
        if (!text && !audio) return res.status(400).json({ error: 'Message is empty' });
        const durationS = audio ? Math.min(60, Math.max(1, Math.round(Number(req.body.durationS) || 1))) : null;
        const msg = { tripId: req.tripId, userId: req.user.id, text, audio, durationS, ts: Date.now() };
        const id = await messageModel.add(msg);
        const out = { id, userId: msg.userId, name: req.user.name, text, audio, durationS, ts: msg.ts };
        sendToTrip(req.tripId, 'chat:new', out);
        return res.status(201).json(out);
    },
};