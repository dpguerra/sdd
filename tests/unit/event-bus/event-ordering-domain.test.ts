import { describe, expect, it } from 'vitest';
import { EventOrderingError, EventOrderingGate } from '../../../src/contexts/event-bus/domain/event-ordering';

describe('event ordering gate', () => {
  it('reports typed errors for missing keys and invalid sequence numbers', async () => {
    const gate = new EventOrderingGate();
    await expect(gate.applyInOrder(' ', 1, async () => 'x')).rejects.toMatchObject({
      code: 'EVENT_ORDERING_VIOLATION', message: 'Ordering key is required.',
    });
    await expect(gate.applyInOrder('key', 0, async () => 'x')).rejects.toThrow('Event sequence must be a positive integer.');
    expect(new EventOrderingError('bad').code).toBe('EVENT_ORDERING_VIOLATION');
  });

  it('rejects repeated or older sequences without running their effect', async () => {
    const gate = new EventOrderingGate();
    await expect(gate.applyInOrder('key', 2, async () => 'first')).resolves.toEqual({ outcome: 'applied', sequence: 2, value: 'first' });
    let invoked = false;
    await expect(gate.applyInOrder('key', 2, async () => { invoked = true; return 'duplicate'; }))
      .resolves.toEqual({ outcome: 'rejected', sequence: 2 });
    expect(invoked).toBe(false);
    expect(await gate.applyInOrder('key', 1, async () => 'older')).toEqual({ outcome: 'rejected', sequence: 1 });
    expect(gate.current('key')).toBe(2);
  });

  it('rolls back failed first effects and restores the previous sequence on later failure', async () => {
    const gate = new EventOrderingGate();
    await expect(gate.applyInOrder('new-key', 1, async () => { throw new Error('effect failed'); }))
      .rejects.toThrow('effect failed');
    expect(gate.current('new-key')).toBeNull();
    await gate.applyInOrder('key', 1, async () => 'one');
    await expect(gate.applyInOrder('key', 2, async () => { throw new Error('effect failed'); }))
      .rejects.toThrow('effect failed');
    expect(gate.current('key')).toBe(1);
  });
});
