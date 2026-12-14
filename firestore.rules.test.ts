/**
 * Payload-First Security TDD Spec for Apna Ghar Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    operation: 'create',
    path: '/households/482190',
    auth: { uid: 'userA', email_verified: false },
    payload: { familyCode: '482190', houseName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    operation: 'update',
    path: '/households/482190',
    auth: { uid: 'userA', email_verified: true },
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Non-Member Subcollection Snoop',
    operation: 'list',
    path: '/households/482190/bills',
    auth: { uid: 'outsider', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Role Escalation on Join',
    operation: 'create',
    path: '/households/482190/members/userB',
    auth: { uid: 'userB', email_verified: true },
    payload: { uid: 'userB', displayName: 'Intruder', role: 'creator' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphan Household Creation',
    operation: 'create',
    path: '/households/999999',
    auth: { uid: 'userA', email_verified: true },
    payload: { familyCode: '999999', houseName: 'Orphan' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning',
    operation: 'create',
    path: '/households/abc/bills/bad!id',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'bad!id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Author Impersonation',
    operation: 'create',
    path: '/households/482190/expenses/exp_1',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'exp_1', loggedByUid: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/households/482190/bills/bill_1',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'bill_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Field Tampering',
    operation: 'update',
    path: '/households/482190',
    auth: { uid: 'userA', email_verified: true },
    payload: { createdByUid: 'otherUser', familyCode: '111111' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Array Exhaustion',
    operation: 'update',
    path: '/households/482190/debts/debt_1',
    auth: { uid: 'userA', email_verified: true },
    payload: { partialPayments: Array.from({ length: 100 }, (_, i) => ({ id: String(i), amount: 10 })) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Type Poisoning on Update',
    operation: 'update',
    path: '/households/482190/bills/bill_1',
    auth: { uid: 'userA', email_verified: true },
    payload: { amount: 'five hundred' },
    expected: 'PERMISSION_DENIED',
  },
];
