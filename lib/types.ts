export type Product = {
  id: string;
  sku: string;
  name: string;
  price: number;
  cost: number | null;
  /** Customer-facing name on the /order page (falls back to name). */
  tag?: string | null;
  /** Public product photo (product-images bucket). */
  image_url?: string | null;
  /** Shows under the Deals filter on /order. */
  deal?: boolean | null;
  /** Shown with a strike-through next to the price when deal is on. */
  old_price?: number | null;
  /** false hides the item from /order entirely. */
  show_on_order?: boolean | null;
  /** /order category slot (1-3) or null for none. */
  category?: number | null;
  /** /order flavors, one per line (styles of this SKU, sharing its stock). */
  flavors?: string | null;
  /** "2 For" bundle price (null = no bundle). */
  bundle_price?: number | null;
  created_at: string;
};

export type LineItem = {
  sku: string;
  name: string;
  price: number;
  qty: number;
};

export type PaymentMethod =
  | 'Cash'
  | 'Zelle'
  | 'Apple Pay'
  | 'Cash App'
  | 'Square'
  | 'PayPal'
  | 'Other';

export type Transaction = {
  id: string;
  created_at: string;
  payment_method: PaymentMethod;
  items: LineItem[];
  total: number;
  voided: boolean;
};

export type Invoice = {
  id: string;
  invoice_number: string;
  transaction_id: string | null;
  customer_name: string | null;
  customer_contact: string | null;
  items: LineItem[];
  subtotal: number;
  shipping: number;
  total: number;
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
};

export type InventoryChange = {
  sku: string;
  name: string;
  in: number;
  out: number;
  net: number;
};

export type LowStockRow = {
  sku: string;
  name: string;
  onHand: number;
};

export type DailyReportData = {
  reportDate: string; // 'YYYY-MM-DD'
  dailyRevenue: number;
  unitsSold: number;
  cogs: number | null;
  missingCostSkus: string[];
  dailyProfit: number | null;
  transactionCount: number;
  cashTotal: number;
  digitalTotal: number;
  otherTotal: number;
  inventoryChanges: InventoryChange[];
  lowStock: LowStockRow[];
};

export type DailyReport = {
  id: string;
  report_date: string;
  generated_at: string;
  json_data: DailyReportData;
  created_at: string;
};

export type FileCategory = 'Paperwork' | 'Invoice' | 'Receipt' | 'Bank Info' | 'Other';

export type BusinessFile = {
  id: string;
  name: string;
  category: FileCategory;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at: string;
};

export type DeductionCategory = 'Subscriptions' | 'Services' | 'Equipment' | 'Gas' | 'Other';
export type DeductionType = 'one-time' | 'recurring';

export type Deduction = {
  id: string;
  name: string;
  amount: number;
  category: DeductionCategory;
  type: DeductionType;
  day_of_month: number | null;
  start_date: string; // 'YYYY-MM-DD'
  end_date: string | null;
  created_at: string;
  updated_at: string;
};
