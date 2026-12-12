import { describe, it, expect } from 'vitest';
import { readGoogleCredential } from '../src/lib/google';

const jwt = (claims) => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;
};

describe('readGoogleCredential', () => {
  it('reads a valid token, incl. unicode names', () => {
    expect(readGoogleCredential(jwt({ sub: '1', email: 'a@b.c', name: 'Zoë 🌍', email_verified: true }))).toEqual({ sub: '1', email: 'a@b.c', name: 'Zoë 🌍' });
  });
  it('rejects garbage, missing sub, expired, unverified', () => {
    expect(() => readGoogleCredential('nope')).toThrow();
    expect(() => readGoogleCredential(undefined)).toThrow();
    expect(() => readGoogleCredential(jwt({ email: 'x' }))).toThrow();
    expect(() => readGoogleCredential(jwt({ sub: '1', exp: 1 }))).toThrow(/expired/);
    expect(() => readGoogleCredential(jwt({ sub: '1', email: 'a@b.c', email_verified: false }))).toThrow(/verified/);
  });
});
