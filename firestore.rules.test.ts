// Phase 0 Security Verification Specification Tests for Firestore Rules
// Verifies that all "Dirty Dozen" payloads fail with PERMISSION_DENIED.

export interface DirtyDozenScenario {
  id: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SCENARIOS: DirtyDozenScenario[] = [
  {
    id: 'DD-01-unauth-product-create',
    operation: 'create',
    path: '/products/prod-evil-1',
    auth: null,
    payload: { id: 'prod-evil-1', name: 'Test', price: 100 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02-unverified-admin-email-spoof',
    operation: 'create',
    path: '/products/prod-evil-2',
    auth: { uid: 'u1', email: 'elamanastore57@gmail.com', email_verified: false },
    payload: { id: 'prod-evil-2', name: 'Spoof', price: 100 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03-non-admin-product-delete',
    operation: 'delete',
    path: '/products/prod-led-ring-01',
    auth: { uid: 'u2', email: 'attacker@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04-shadow-field-injection',
    operation: 'create',
    path: '/products/prod-evil-4',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: { id: 'prod-evil-4', name: 'Shadow', ghostField: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05-id-poisoning',
    operation: 'create',
    path: '/products/bad$id.with.dots',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: { id: 'bad$id.with.dots', name: 'Bad ID' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06-javascript-uri-image',
    operation: 'create',
    path: '/products/prod-evil-6',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: { id: 'prod-evil-6', imageUrl: 'javascript:alert(1)' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07-forged-timestamp',
    operation: 'create',
    path: '/categories/cat-evil-7',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: { id: 'cat-evil-7', name: 'Fake', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08-immutable-createdAt-tamper',
    operation: 'update',
    path: '/products/prod-led-ring-01',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09-public-order-pii-read',
    operation: 'list',
    path: '/orders',
    auth: { uid: 'u3', email: 'shopper@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10-order-status-bypass-on-create',
    operation: 'create',
    path: '/orders/ord-evil-10',
    auth: null,
    payload: { id: 'ord-evil-10', status: 'shipped', shippingFee: 60 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11-order-shipping-fee-tamper',
    operation: 'create',
    path: '/orders/ord-evil-11',
    auth: null,
    payload: { id: 'ord-evil-11', status: 'pending', subtotal: 500, shippingFee: 0, total: 500 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12-self-assigned-admin-escalation',
    operation: 'create',
    path: '/admins/u-attacker',
    auth: { uid: 'u-attacker', email: 'attacker@gmail.com', email_verified: true },
    payload: { email: 'attacker@gmail.com' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13-non-admin-contact-create',
    operation: 'create',
    path: '/contacts/contact-evil-1',
    auth: { uid: 'u4', email: 'attacker@gmail.com', email_verified: true },
    payload: { id: 'contact-evil-1', label: 'Fake', phone: '01000000000' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14-invalid-contact-phone-chars',
    operation: 'create',
    path: '/contacts/contact-evil-2',
    auth: { uid: 'admin', email: 'elamanastore57@gmail.com', email_verified: true },
    payload: {
      id: 'contact-evil-2',
      label: 'Bad Phone',
      description: '',
      phone: 'javascript:alert(1)',
      enableCall: true,
      enableWhatsapp: true,
      showFloating: true,
      isPrimarySales: false,
      sortOrder: 0,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-15-settings-list-prohibited',
    operation: 'list',
    path: '/settings',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-16-self-assigned-merchant-escalation',
    operation: 'create',
    path: '/users/u-attacker',
    auth: { uid: 'u-attacker', email: 'attacker@gmail.com', email_verified: true },
    payload: {
      uid: 'u-attacker',
      email: 'attacker@gmail.com',
      displayName: 'Attacker',
      role: 'merchant',
      requestedRole: 'merchant',
      merchantStatus: 'approved',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-17-user-profile-pii-list',
    operation: 'list',
    path: '/users',
    auth: { uid: 'u3', email: 'shopper@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-18-user-self-promote-merchant-on-update',
    operation: 'update',
    path: '/users/u3',
    auth: { uid: 'u3', email: 'shopper@gmail.com', email_verified: true },
    payload: { role: 'merchant', merchantStatus: 'approved' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-19-non-merchant-price-tier-order',
    operation: 'create',
    path: '/orders/ord-evil-19',
    auth: { uid: 'u3', email: 'shopper@gmail.com', email_verified: true },
    payload: { id: 'ord-evil-19', userId: 'u3', priceTier: 'merchant', status: 'pending', shippingFee: 60 },
    expectedResult: 'PERMISSION_DENIED',
  },
];
