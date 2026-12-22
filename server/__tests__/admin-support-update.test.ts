import { describe, it, expect } from 'vitest';
import { adminListQuery } from '../admin-query';
import { SupportRequestUpdateSchema } from '../validation';

describe('support ticket updates from Admin', () => {
  it('can assign and unassign a ticket', () => {
    expect(SupportRequestUpdateSchema.safeParse({ assignedAdminId: 'u1' }).success).toBe(true);
    expect(SupportRequestUpdateSchema.safeParse({ assignedAdminId: null }).success).toBe(true);
  });
  it('still rejects anything else', () => {
    expect(SupportRequestUpdateSchema.safeParse({ userId: 'x' }).success).toBe(false);
  });
});

describe('Admin list filters', () => {
  it('passes filters through and includes the whole end day', () => {
    const q = adminListQuery({ limit: '20', offset: '40', status: 'open', startDate: '2026-12-01T05:00:00.000Z', endDate: '2026-12-02T05:00:00.000Z' });
    expect(q).toMatchObject({ limit: 20, offset: 40, status: 'open', startDate: new Date('2026-12-01T05:00:00Z'), endDate: new Date('2026-12-03T04:59:59.999Z') });
  });
  it('ignores rubbish', () => {
    expect(adminListQuery({ limit: '-5', offset: 'x', startDate: 'soon', status: ['a'] })).toEqual({ limit: 1, offset: 0 });
  });
});
