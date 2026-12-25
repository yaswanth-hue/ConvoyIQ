import assert from 'node:assert/strict';
import { emailOk, validateLogin, validateSignup, passwordStrength } from '../src/utils/validate.js';

const t = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { console.log(`FAIL  ${name}: ${e.message}`); process.exitCode = 1; } };

t('email check accepts normal addresses, rejects broken ones', () => {
    assert.ok(emailOk('a@b.co')); assert.ok(emailOk(' lord@example.com '));
    for (const bad of ['', 'a', 'a@b', 'a@b.', '@b.com', 'a b@c.com']) assert.equal(emailOk(bad), false, bad);
});
t('login: empty fields give friendly messages', () => {
    assert.deepEqual(Object.keys(validateLogin({ email: '', password: '' })), ['email', 'password']);
    assert.deepEqual(validateLogin({ email: 'a@b.co', password: 'x' }), {});
});
t('signup: name, email and 6-character password are required', () => {
    assert.deepEqual(Object.keys(validateSignup({ name: 'A', email: 'x', password: '123' })), ['name', 'email', 'password']);
    assert.deepEqual(validateSignup({ name: 'Lord', email: 'a@b.co', password: '123456' }), {});
});
t('password strength grows with length and variety, never below Weak when typed', () => {
    assert.equal(passwordStrength('').score, 0);
    assert.equal(passwordStrength('abc').label, 'Weak');
    assert.ok(passwordStrength('abcdef').score <= passwordStrength('Abcdef12').score);
    assert.equal(passwordStrength('Tr1p-Convoy-2027!').label, 'Strong');
});

import { normalizeCode, codeOk, validateTripName } from '../src/utils/validate.js';
t('trip code is cleaned, upper-cased and capped at 6', () => {
    assert.equal(normalizeCode('ab-c 12x9'), 'ABC12X');
    assert.ok(codeOk(' abc123 ')); assert.equal(codeOk('abc'), false);
});
t('trip name needs 2 to 60 characters', () => {
    assert.ok(validateTripName('')); assert.ok(validateTripName('a')); assert.equal(validateTripName('Goa ride'), ''); assert.ok(validateTripName('x'.repeat(61)));
});

import { moveItem, etaCards } from '../src/utils/tripPlan.js';
t('moveItem swaps neighbours and ignores moves past the ends', () => {
    assert.deepEqual(moveItem([1, 2, 3], 1, -1), [2, 1, 3]);
    assert.deepEqual(moveItem([1, 2, 3], 1, 1), [1, 3, 2]);
    assert.deepEqual(moveItem([1, 2, 3], 0, -1), [1, 2, 3]);
    assert.deepEqual(moveItem([1, 2, 3], 2, 1), [1, 2, 3]);
});
t('ETA cards: next stop and destination with stops, one card without, none without a start', () => {
    const route = { durationS: 5000, distanceM: 90000, legs: [{ durationS: 1200, distanceM: 20000 }, { durationS: 3800, distanceM: 70000 }] };
    const dest = { short: 'Goa' }; const stops = [{ short: 'Lunch' }];
    const two = etaCards(route, stops, dest, true);
    assert.deepEqual(two.map((c) => [c.label, c.place, c.durationS]), [['Next stop', 'Lunch', 1200], ['Final destination', 'Goa', 5000]]);
    assert.equal(etaCards({ ...route, legs: [route.legs[0]] }, [], dest, true).length, 1);
    assert.deepEqual(etaCards(route, stops, dest, false), []);
    assert.deepEqual(etaCards(null, stops, dest, true), []);
});

import { planPoints, planKey } from '../src/utils/tripPlan.js';
t('plan points are start, stops in order, destination; null until both ends exist', () => {
    const a = { lat: 1, lng: 2 }, s1 = { lat: 3, lng: 4 }, s2 = { lat: 5, lng: 6 }, d = { lat: 7, lng: 8 };
    assert.deepEqual(planPoints(a, [s1, s2], d), [a, s1, s2, d]);
    assert.equal(planPoints(null, [s1], d), null); assert.equal(planPoints(a, [s1], null), null);
    assert.notEqual(planKey(planPoints(a, [s1, s2], d)), planKey(planPoints(a, [s2, s1], d))); // reordering changes the key, so the estimate is recalculated
});