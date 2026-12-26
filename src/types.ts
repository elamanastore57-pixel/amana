export type ProductCategory = string;

export interface CategoryItem {
  id: string;
  name: string;
  createdAt: string;
}

export type UserRole = 'customer' | 'merchant';
export type MerchantStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type PriceTier = 'customer' | 'merchant';
export type PurchaseUnit = 'piece' | 'carton';

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  price: number;
  customerDiscountPercent?: number;
  merchantPrice?: number;
  merchantDiscountPercent?: number;
  stock: number;
  markedOutOfStock: boolean;
  specs: string;
  warranty: string;
  description: string;
  imageUrl: string;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductPayload {
  name: string;
  sku: string;
  category: ProductCategory;
  price: number;
  customerDiscountPercent: number;
  merchantPrice: number;
  merchantDiscountPercent: number;
  stock: number;
  markedOutOfStock: boolean;
  specs: string;
  warranty: string;
  description: string;
  imageUrl: string;
  featured: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  city: string;
  address: string;
  companyName: string;
  role: UserRole;
  requestedRole: UserRole;
  merchantStatus: MerchantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  unit: PurchaseUnit;
}

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'cancelled';

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  price: number;
  quantity: number;
  unit?: PurchaseUnit;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  priceTier?: PriceTier;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
}

export interface AdminStatus {
  configured: boolean;
  authenticated: boolean;
  envManaged: boolean;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'قيد المراجعة',
  processing: 'جاري التجهيز',
  shipped: 'تم الشحن',
  cancelled: 'ملغي',
};

export interface StoreContact {
  id: string;
  label: string;
  description: string;
  phone: string;
  enableCall: boolean;
  enableWhatsapp: boolean;
  showFloating: boolean;
  isPrimarySales: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreContactPayload {
  label: string;
  description: string;
  phone: string;
  enableCall: boolean;
  enableWhatsapp: boolean;
  showFloating: boolean;
  isPrimarySales: boolean;
  sortOrder: number;
}

