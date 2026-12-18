import crypto from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars, no I/O/0/1
export const generateTripCode = () =>
  Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % 32]).join('');
