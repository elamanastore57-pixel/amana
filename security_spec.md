# Security Specification & Invariants

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore reject reads and writes.
2. **Admin-Only Catalog & Contacts Mutations**: Only the verified store admin (`elamanastore57@gmail.com` with `email_verified == true`, or a verified user listed in `/admins/{uid}`) may create, update, or delete documents in `/categories`, `/products`, `/contacts`, and `/settings/public`, including retail/merchant prices and discount percentages.
3. **User Profile PII & Role Isolation (`/users/{userId}`)**: Registered customers and merchants may only read (`get`) and edit their own profile fields (`displayName`, `phone`, `city`, `address`, `companyName`, `requestedRole`). On creation, `role` is strictly enforced to `'customer'` and `merchantStatus` to `'none'` or `'pending'`. Only the verified admin may `list` `/users` or change `role` to `'merchant'` or `merchantStatus` to `'approved'` / `'rejected'`.
4. **Public & Owner Read Isolation**: `/categories`, `/products`, `/contacts`, and `/settings/public` are readable by storefront shoppers; `/orders` contains customer PII and is readable (`get` / `list`) ONLY by the verified admin or the signed-in order owner (`resource.data.userId == request.auth.uid`).
5. **Checkout Order Integrity**: Shoppers may only `create` an order in `/orders/{orderId}` with `status == 'pending'`, `shippingFee == 60`, `total == subtotal + 60`, valid bounded `items` (`1..30`), valid `isValidId(orderId)`, and `createdAt == request.time`. If `userId` is set, it must equal `request.auth.uid`; if `priceTier == 'merchant'`, the caller must be an approved merchant in `/users/{request.auth.uid}`.
6. **Strict Key & Type Enforcement**: Every `create` uses `keys().hasAll(...) && keys().hasOnly(...)`; every `update` validates `isValidEntity(incoming())`, checks `affectedKeys().hasOnly(...)`, preserves immutable `id`/`uid` and `createdAt`, and requires `updatedAt == request.time`.
7. **Safe URL & Size Guards**: Every string field enforces `.size() <= MAX`, IDs match `^[a-zA-Z0-9_-]+$`, `imageUrl` only accepts `https://`, `http://`, `/src/assets/images/`, `/uploads/`, or bounded jpeg/png/webp data URLs, and `phone` matches `^[0-9+()\\s-]+$`.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated Product Create**: Guest attempts `create /products/p1` -> Denied (`isAdmin()` required).
2. **Unverified Email Admin Spoof**: User with `email: "elamanastore57@gmail.com"` and `email_verified: false` attempts `create /products/p1` -> Denied.
3. **Non-Admin Authenticated Write**: Random Google user `attacker@gmail.com` attempts `delete /products/prod-1` -> Denied.
4. **Shadow Field Injection on Product Create**: Admin attempts `create /products/p1` with extra `isVerified: true` -> Denied (`keys().hasOnly(...)`).
5. **ID Poisoning**: Admin attempts `create /products/../../../etc/passwd` -> Denied (`isValidId` rejects `/`, `.`).
6. **JavaScript/Data URI Injection**: Admin attempts `create /products/p1` with `imageUrl: "javascript:alert(1)"` or `"data:text/html,..."` -> Denied.
7. **Timestamp Forgery on Product Create**: Admin passes client-forged `createdAt` != `request.time` -> Denied.
8. **Immutable `createdAt` Tampering on Update**: Admin alters `createdAt` during `update /products/p1` -> Denied.
9. **Public Order PII Read/List**: Non-admin user attempts `list /orders` without matching `userId` -> Denied (`isAdmin()` or owner `resource.data.userId == request.auth.uid` required).
10. **Order Status Bypass on Create**: Shopper creates `/orders/ord-1` with `status: "shipped"` instead of `"pending"` -> Denied.
11. **Order Shipping Fee & Tier Tampering**: Non-merchant creates `/orders/ord-1` with `shippingFee: 0` or `priceTier: "merchant"` -> Denied.
12. **Self-Assigned Admin or Merchant Escalation**: Non-admin attempts `create /admins/attacker-uid` or `create /users/attacker-uid` with `role: "merchant", merchantStatus: "approved"` -> Denied.
