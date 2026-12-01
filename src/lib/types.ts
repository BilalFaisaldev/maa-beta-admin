export type MenuCategory =
  | "Biryani & Rice"
  | "Desi Mains & Daal"
  | "Street Specials"
  | "Drinks (Coming Soon)";

export type SpiceLevel = "Mild" | "Medium" | "Spicy";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  category: MenuCategory;
  price: number;
  priceLabel?: string;
  badge?: string;
  whatsappText?: string;
  image: string;
  isVeg: boolean;
  isSignature: boolean;
  isAvailable: boolean;
  isComingSoon?: boolean;
  spiceLevel: SpiceLevel;
  prepTimeMins: number;
  servingSize: string;
  createdAt: string;
}

export interface TiffinPlan {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  billingCycle: string;
  itemsIncluded: string[];
  badge?: string;
}

export interface Testimonial {
  id: string;
  author: string;
  quote: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discountPercent: number;
  minOrderAmount: number;
  isActive: boolean;
  createdAt: string;
}

export type OrderType = "delivery" | "pickup" | "catering";

export type PaymentMethod =
  | "Cash on Delivery"
  | "Bank Transfer"
  | "JazzCash"
  | "EasyPaisa";

export type OrderStatus =
  | "Pending"
  | "Preparing"
  | "Out for Delivery"
  | "Delivered"
  | "Cancelled";

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  userId?: string;
  userEmail?: string;
  customerName: string;
  phone: string;
  address: string;
  orderType: OrderType;
  paymentMethod?: PaymentMethod;
  paymentProofUrl?: string;
  promoCode?: string;
  discountAmount?: number;
  deliverySlot: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  guestCount?: number;
  eventDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KitchenSettings {
  kitchenName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  mapsUrl: string;
  socialHandle: string;
  currencySymbol: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  jazzcashNumber: string;
  easypaisaNumber: string;
  bankTitle: string;
  bankAccountNumber: string;
  isOpen: boolean;
  openingHours: string;
  adminPin: string;
}

export interface KitchenDatabase {
  settings: KitchenSettings;
  menu: MenuItem[];
  tiffinPlans: TiffinPlan[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  promos: PromoCode[];
  orders: Order[];
}
