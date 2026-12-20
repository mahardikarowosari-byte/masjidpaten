# Security Specification — Masjid Baitul Mahmud

## 1. Data Invariants
1. **Mosque Profile & Prayer Config**: Only verified Takmir Admins (`isAdmin()`) may create or update `/mosque_profile/{docId}` and `/prayer_config/{docId}`. String fields are strictly bounded; `updatedAt == request.time`.
2. **Board Members & PII Isolation**: Public directory `/board_members/{memberId}` contains only organizational roles, tiers, sections, and duties (no private phone numbers or emails). Personal phone numbers are isolated in `/board_contacts/{memberId}`, readable and writable strictly by `isAdmin()`.
3. **Finance Ledgers & Transactions (Master Gate)**:
   - Every transaction under `/finance_ledgers/{ledgerId}/transactions/{txId}` MUST reference an existing parent ledger (`exists(/databases/$(database)/documents/finance_ledgers/$(ledgerId))`) and `incoming().ledgerId == ledgerId`.
   - `income >= 0` and `expense >= 0` must be numbers, `date` must match `^\d{4}-\d{2}-\d{2}$`.
   - `createdBy` must equal `request.auth.uid` on create and remain immutable on update.
   - `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time`.
4. **Schedules**: Friday schedules and Eid schedules enforce strict date format (`^\d{4}-\d{2}-\d{2}$`), enum checks (`Idul Fitri` / `Idul Adha`), and string length bounds.
5. **Admins**: Only `isAdmin()` can read or modify `/admins/{uid}`; self-promotion by non-admins is denied.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Anonymous user attempts `setDoc` on `/mosque_profile/main`.
2. **Unverified Email Spoof**: User with `email_verified: false` attempts write on `/finance_ledgers/kas-masjid`.
3. **Shadow Field Injection**: Admin sends `{ ...validTx, isApproved: true }` to `/finance_ledgers/kas-masjid/transactions/tx1`.
4. **Oversized String DoS**: Admin sends a 400-character `description` (>300 maxLength) on `FinanceTransaction`.
5. **Oversized ID Poisoning**: Admin attempts write at `/board_members/<150-char-id>` (>128 chars or invalid chars).
6. **Orphaned Transaction Write**: Admin attempts `create` on `/finance_ledgers/nonexistent-tab/transactions/tx1`.
7. **Ledger ID Mismatch**: Admin creates transaction under `kas-masjid` with `ledgerId: "pembangunan"`.
8. **Negative Amount**: Admin creates transaction with `income: -50000`.
9. **Client Timestamp Forgery**: Admin creates transaction with `createdAt` != `request.time`.
10. **Immutable Field Mutation**: Admin updates transaction changing `createdAt` or `createdBy`.
11. **PII Leak Attempt**: Unauthenticated or non-admin user attempts `get` or `list` on `/board_contacts/member1`.
12. **Privilege Escalation**: Non-admin user attempts to write their own UID into `/admins/{uid}`.
