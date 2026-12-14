# Security Specification — Apna Ghar Firestore Rules

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains private email and linked `familyCode`. Only the authenticated verified owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own profile; `list` and `delete` are forbidden.
2. **Master Gate Membership**: Access to `/households/{familyCode}` and every subcollection (`members`, `inventory`, `expenses`, `subscriptions`, `bills`, `tenants`, `debts`, `archives`) is strictly gated on `exists(/databases/$(database)/documents/households/$(familyCode)/members/$(request.auth.uid))`.
3. **Atomic Household Creation**: Creating `/households/{familyCode}` requires `existsAfter(/databases/$(database)/documents/households/$(familyCode)/members/$(request.auth.uid))` in the same batch, and `role: 'creator'` can only be assigned when `getAfter(household).data.createdByUid == request.auth.uid`.
4. **No Self-Assigned Escalation**: Joining an existing house strictly permits `role: 'member'` for `memberId == request.auth.uid` only when the household document exists.
5. **Strict Schema & Size Guards**: Every document write validates required/allowed keys (`hasAll` + `hasOnly`), string `.size()` bounds, array `.size()` limits, regex ID guards, immutable ownership/timestamp fields, and server timestamps (`request.time`).
6. **Verified Identity**: All read/write operations mandate `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-User PII Read**: Authenticated user B attempts `get('/users/userA')`.
2. **Unverified Email Spoof**: User with `email_verified: false` attempts `create('/households/482190')`.
3. **Shadow Field Injection**: Household member attempts `update('/households/482190')` adding ghost key `isAdmin: true`.
4. **Non-Member Subcollection Snoop**: Authenticated user C (not in `members`) attempts `list('/households/482190/bills')`.
5. **Role Escalation on Join**: Joining user sets `role: 'creator'` on `/households/482190/members/{uid}` for an existing house.
6. **Orphan Household Creation**: User creates `/households/999999` without atomically creating `/households/999999/members/{uid}`.
7. **ID Poisoning**: Attacker writes `/households/482190/bills/<200-char-invalid-id!@#>` or non-6-digit `familyCode: 'abc'`.
8. **Author Impersonation**: Member A creates an expense with `loggedByUid: 'memberB_uid'`.
9. **Client Timestamp Forgery**: Member creates a bill with `createdAt` set to a past client timestamp instead of `request.time`.
10. **Immutable Field Tampering**: Member updates a household changing `createdByUid` or `familyCode`.
11. **Array Exhaustion**: Member updates `debts/{id}` with `partialPayments` array containing 100 elements (limit 60).
12. **Type Poisoning on Update**: Member updates `bills/{id}` setting `amount: "five hundred"` (string instead of number).
