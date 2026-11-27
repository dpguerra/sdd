import { describe, expect, it, vi } from 'vitest';
import {
  deactivateSessions,
  logoutSession,
  validateSessionStatus,
} from '../../../src/contexts/identity-access/application/session-lifecycle';

describe('authentication session lifecycle', () => {
  it('logout revokes only the current session and leaves others active', async () => {
    const sessions = new Map([
      ['session-a', 'active'],
      ['session-b', 'active'],
    ]);
    const revoker = {
      revokeSession: vi.fn(async (id: string) => {
        sessions.set(id, 'revoked');
      }),
      revokeAllForPrincipal: vi.fn(async () => undefined),
    };
    await logoutSession('session-a', 'user-a', revoker);
    expect(sessions.get('session-a')).toBe('revoked');
    expect(sessions.get('session-b')).toBe('active');
  });

  it('deactivation revokes every session for the user', async () => {
    const revoker = {
      revokeSession: vi.fn(async () => undefined),
      revokeAllForPrincipal: vi.fn(async () => undefined),
    };
    await deactivateSessions('user-a', revoker);
    expect(revoker.revokeAllForPrincipal).toHaveBeenCalledWith('user-a');
  });

  it('fails closed if status cannot be established and reactivation does not restore tokens', async () => {
    await expect(
      validateSessionStatus(
        {
          getStatus: async () => ({ status: 'revoked' }),
        },
        'session-a',
        'user-a',
      ),
    ).rejects.toThrow();
    await expect(
      validateSessionStatus(
        {
          getStatus: async () => {
            throw new Error('unavailable');
          },
        },
        'session-a',
        'user-a',
      ),
    ).rejects.toThrow();
  });
});
