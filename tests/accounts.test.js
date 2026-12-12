import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  sha256Hex, passwordProblem, createAccount, verifyLogin, changePassword,
  deleteAccountRecord, listAccounts, googleAccount, findByGoogle, stateKeyFor,
} from '../src/lib/accounts';

describe('sha256Hex', () => {
  it.each(['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(1000), 'héllo 🌍'])(
    'matches node crypto for %#',
    (s) => expect(sha256Hex(s)).toBe(createHash('sha256').update(s).digest('hex')),
  );
});

describe('passwords', () => {
  it('rejects short and non-mixed passwords', () => {
    expect(passwordProblem('')).toBeTruthy();
    expect(passwordProblem('ab1')).toBeTruthy();
    expect(passwordProblem('abcdefgh')).toBeTruthy();
    expect(passwordProblem('12345678')).toBeTruthy();
    expect(passwordProblem('abc12345')).toBe('');
  });
});

describe('account lifecycle', () => {
  it('creates, logs in, never stores the password', () => {
    const r = createAccount('+911234567890', 'secret123');
    expect(r.ok).toBe(true);
    expect(localStorage.getItem('fryyday:accounts')).not.toContain('secret123');
    expect(verifyLogin('+911234567890', 'secret123').ok).toBe(true);
    expect(verifyLogin('+911234567890', 'wrong123').field).toBe('password');
    expect(verifyLogin('+910000000000', 'secret123').field).toBe('phone');
  });
  it('blocks duplicate phone numbers and weak passwords', () => {
    createAccount('+91111', 'secret123');
    expect(createAccount('+91111', 'secret456').field).toBe('phone');
    expect(createAccount('+91222', 'short').field).toBe('password');
  });
  it('gives each account a unique salt', () => {
    const a = createAccount('+1', 'secret123').account;
    const b = createAccount('+2', 'secret123').account;
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
  it('changes password only with the right current one', () => {
    const { account } = createAccount('+91333', 'secret123');
    expect(changePassword(account.id, 'nope1234', 'newpass99').ok).toBe(false);
    expect(changePassword(account.id, 'secret123', 'weak').ok).toBe(false);
    expect(changePassword(account.id, 'secret123', 'newpass99').ok).toBe(true);
    expect(verifyLogin('+91333', 'newpass99').ok).toBe(true);
    expect(verifyLogin('+91333', 'secret123').ok).toBe(false);
    expect(changePassword('missing', 'a', 'b').ok).toBe(false);
  });
  it('deletes the account and its saved state', () => {
    const { account } = createAccount('+91444', 'secret123');
    localStorage.setItem(stateKeyFor(account.id), JSON.stringify({ user: { name: ' Sam ' } }));
    expect(listAccounts()[0].name).toBe('Sam');
    deleteAccountRecord(account.id);
    expect(listAccounts()).toEqual([]);
    expect(localStorage.getItem(stateKeyFor(account.id))).toBeNull();
  });
  it('survives corrupt storage', () => {
    localStorage.setItem('fryyday:accounts', '{not json');
    expect(listAccounts()).toEqual([]);
    localStorage.setItem('fryyday:accounts', '{"a":1}');
    expect(listAccounts()).toEqual([]);
  });
});

describe('google accounts', () => {
  it('creates once, then finds the same account', () => {
    const a = googleAccount({ sub: 'g1', email: 'a@b.c' });
    expect(a).toMatchObject({ ok: true, isNew: true });
    const b = googleAccount({ sub: 'g1' });
    expect(b).toMatchObject({ ok: true, isNew: false });
    expect(b.account.id).toBe(a.account.id);
    expect(findByGoogle('g1')).toBeTruthy();
    expect(findByGoogle('')).toBeNull();
  });
  it('rejects a missing profile and has no password to change', () => {
    expect(googleAccount(null).ok).toBe(false);
    const { account } = googleAccount({ sub: 'g2' });
    expect(changePassword(account.id, 'x', 'abc12345').ok).toBe(false);
  });
});
