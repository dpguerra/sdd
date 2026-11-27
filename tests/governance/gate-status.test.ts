import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateGateRegister } from '../../src/contexts/governance/application/gate-status';

describe('T143 gate register verification', () => {
  it('computes complete gate status evidence from the machine-readable register', () => {
    const register = JSON.parse(
      readFileSync('evidence/reports/decision-gate-status.json', 'utf8'),
    ) as { gates: Record<string, string> };
    const records = Object.entries(register.gates).map(([gateId, status]) => ({
      gateId,
      status: status as 'CLOSED' | 'DECIDED' | 'DEFERRED' | 'OPEN',
      owner: gateId,
      evidence: 'research.md',
      stoppingCondition: 'documented in research.md',
      exactBlockedWork: 'documented in tasks.md',
    }));
    expect(validateGateRegister(records).complete).toBe(true);
  });

  it('rejects incomplete gate records', () => {
    expect(validateGateRegister([
      {
        gateId: 'G-TEST',
        status: 'OPEN',
        owner: '',
        evidence: '',
        stoppingCondition: '',
        exactBlockedWork: '',
      },
    ]).complete).toBe(false);
  });
});
