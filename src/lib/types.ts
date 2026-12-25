/** A product photo, a video, or a 3D file (STL, 3MF, OBJ or GLB) shown in the 3D viewer. */
export type Media = { type: "image" | "video" | "model"; url: string };

/** A colour of a product. stock null = no limit. */
export type Variant = {
  name: string;
  hex: string;
  stock: number | null;
  /** photo shown when this colour is picked */
  image?: string;
  /** Added to the product price when this colour is picked (can be negative). Missing = same price. */
  extra?: number;
};

/** A filament type the customer can pick (PLA, PETG, Silk PLA...). extra is added to the product price. */
export type Material = { name: string; extra: number };

/** A size the customer can pick (Small, 10 cm...), each with its own full price. */
export type Size = { name: string; price: number };

/** A picture behind one banner slide. opacity 0-100; x and y 0-100 = which part of the picture stays in view. */
export type SlideBackground = { image: string; opacity: number; x: number; y: number };

/** Pictures behind the home banner: a default for every product slide (and the main slide if `all`),
 *  plus one per slide ("main" or a product id) that replaces the default for that slide. */
export type BannerSettings = SlideBackground & {
  all: boolean;
  slides: Record<string, SlideBackground>;
  /** Strength (0-100) of the default picture behind the whole page; 0 = off. */
  page: number;
  /** Products picked for the banner, in slide order, each with the photo to show.
   *  Empty = automatic (the first 6 products that have a photo). */
  products: BannerPick[];
};

/** One product chosen for the banner. image "" = the product's first photo. */
export type BannerPick = { id: string; image: string };

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string;
  parent_id: string | null;
  sort: number;
  active: boolean;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  category_id: string | null;
  active: boolean;
  personalizable: boolean;
  sort: number;
  /** How many are ready to sell. null = no limit (made to order). */
  stock: number | null;
  /** Colours, each with its own stock. Empty = the product has no colour choice. */
  variants: Variant[];
  /** Filament types, each with its own extra price. Empty = no filament choice. */
  materials: Material[];
  /** Sizes, each with its own price (replaces the product price). Empty = one size. */
  sizes: Size[];
  media: Media[];
};

export type OrderItem = {
  product_id: string;
  slug: string;
  name: string;
  price: number;
  qty: number;
  personalization: string;
  colour?: string;
  /** Filament type picked by the customer. */
  material?: string;
  /** Size picked by the customer. */
  size?: string;
  /** Ticked in admin once this line is printed. */
  printed?: boolean;
};

/** An Instagram post that customers can shop from the website. */
export type Post = {
  id: string;
  number: number;
  title: string;
  caption: string;
  image: string;
  /** Cover picture shown instead of a video's first frame (kept in settings, key post_covers). */
  cover?: string;
  product_ids: string[];
  active: boolean;
  created_at: string;
};

export const ORDER_STATUSES = ["new", "in_stock", "printing", "printed", "packed", "awaiting_pickup", "picked_up", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "New", in_stock: "In stock", printing: "Printing", printed: "Printed", packed: "Packed",
  awaiting_pickup: "Waiting for pick-up", picked_up: "Picked up", delivered: "Delivered", cancelled: "Cancelled",
};

/** Where an order came from. */
export const ORDER_SOURCES = ["website", "shop", "whatsapp", "instagram", "facebook", "phone", "other"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];
export const SOURCE_LABEL: Record<OrderSource, string> = {
  website: "Website", shop: "Sold in the shop", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", phone: "Phone / in person", other: "Other",
};

export type Order = {
  id: string;
  number: number;
  customer_name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  currency: string;
  payment_method: string;
  status: OrderStatus;
  source: OrderSource;
  delivery_status: string;
  delivery_ref: string | null;
  delivery_error: string | null;
  /** Who delivered it: "wakilni" or "self". Empty = not said (counts as Wakilni if it was sent to Wakilni). */
  courier?: Courier | null;
  /** What Wakilni keeps for this delivery. Empty = the default Wakilni fee. */
  wakilni_fee?: number | null;
  /** When Wakilni paid this order's cash to the shop. Empty = Wakilni still owes it. */
  wakilni_paid_at?: string | null;
  created_at: string;
};

export type Courier = "wakilni" | "self";

/** A line on a Wakilni cashbox that isn't a delivery, e.g. the annual service fee. Takes `amount` off what Wakilni owes. */
export type WakilniCharge = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  label: string;
  /** USD. Positive = less for you (a fee); negative = more for you. */
  amount: number;
  /** When it was settled with a Wakilni payment. Empty = still open. */
  paid_at?: string | null;
};
