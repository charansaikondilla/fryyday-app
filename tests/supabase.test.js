import { describe, it, expect } from 'vitest';
import { supabaseConfigProblem, keyRole } from '../src/lib/supabase';

const jwt = (role) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`;
const URL_OK = 'https://abcdefgh.supabase.co';

describe('supabase config guard', () => {
  it('accepts an anon key', () => expect(supabaseConfigProblem(URL_OK, jwt('anon') + 'x'.repeat(10))).toBe(''));
  it('rejects a service_role key (it would ship to every visitor)', () => {
    expect(keyRole(jwt('service_role'))).toBe('service_role');
    expect(supabaseConfigProblem(URL_OK, jwt('service_role') + 'x'.repeat(10))).toMatch(/secret/);
    expect(supabaseConfigProblem(URL_OK, 'sb_secret_' + 'x'.repeat(30))).toMatch(/secret/);
  });
  it('rejects a key pasted into the URL field and missing keys', () => {
    expect(supabaseConfigProblem(jwt('anon'), jwt('anon'))).toMatch(/URL/);
    expect(supabaseConfigProblem('', '')).toMatch(/not set/);
    expect(supabaseConfigProblem(URL_OK, '')).toMatch(/missing/);
  });
  it('keyRole survives garbage', () => expect(keyRole('nope')).toBe(''));
});
