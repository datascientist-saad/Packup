export type Locale = 'en' | 'ar';

export type FactoryCard = {
  slug: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  city: string;
  verified: boolean;
  capabilities?: string;
  certifications?: string | null;
  leadTimeDays: number;
  acceptsDirectPurchase: boolean;
  acceptsDeferredPayment?: boolean;
  logoUrl?: string | null;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  imageUrl: string | null;
  images: string[];
  material: string | null;
  dimensions: string | null;
  colour: string | null;
  industry: string | null;
  moq: number;
  price: string | null;
  directPurchaseThreshold: number | null;
  leadTimeDays: number;
  stockStatus: 'available' | 'limited' | 'out_of_stock';
  featured: boolean;
  active: boolean;
  priceTiers: Array<{ minQty: number; price: string | null }>;
  category: { slug: string; name: string; nameAr: string };
  factory: FactoryCard;
  related?: Product[];
};

export type Category = {
  id?: string;
  slug: string;
  name: string;
  nameAr: string;
  description?: string | null;
  imageUrl?: string | null;
};

export type Eligibility = {
  mode: 'buy' | 'rfq' | 'unavailable';
  reason: string | null;
  unitPrice: string | null;
  lineTotal: string | null;
  quantity?: number;
};

export type CartLine = {
  id: string;
  productId: string;
  quantity: number;
  product: Product;
  eligibility: Eligibility;
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'BUYER' | 'FACTORY' | 'ADMIN' | 'ONBOARDING';
  onboardingCompleted: boolean;
  companyId: string | null;
  factoryId: string | null;
  company: { id: string; name: string; city: string; tradeLicence?: string | null; taxId?: string | null } | null;
  factory: { id: string; name: string; slug: string } | null;
  preferences: Record<string, unknown> | null;
};

export type Order = {
  id: string;
  number: string;
  status: string;
  subtotal: string | null;
  total: string | null;
  leadTimeDays: number;
  notes: string | null;
  address: { label?: string; line1?: string; area?: string; city?: string; phone?: string };
  terms: {
    templateName?: string;
    fallbackReason?: string | null;
    lines?: Array<{ label: string; percentage: number; amount: string | null; description: string; gate: string; status?: string }>;
  };
  termsFallbackReason: string | null;
  createdAt: string;
  factory: { id: string; slug: string; name: string; city: string };
  company: { id: string; name: string; city: string };
  items: Array<{ id: string; productId: string | null; name: string; quantity: number; unitPrice: string | null; lineTotal: string | null }>;
  installments: Installment[];
};

export type Installment = {
  id: string;
  label: string;
  percentage: number;
  amount: string | null;
  trigger: string;
  gate: string;
  dueDate: string | null;
  description: string;
  status: string;
  reference: string;
  proofUrl: string | null;
  rejectionReason: string | null;
  paidAt: string | null;
  order?: { id: string; number: string; status: string; factory?: string };
  company?: string;
};

export type Address = {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  phone: string | null;
  isDefault: boolean;
};
