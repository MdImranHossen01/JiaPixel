import Bill from "@/models/Bill";

export interface MatchedBillPayment {
  _id?: string;
  amount: number;
  date: string;
  method: string;
  note: string;
}

export interface MatchedBillItem {
  _id: string;
  invoiceNo: string;
  clientName: string;
  businessName?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientAddress?: string;
  items?: { name: string; description?: string; quantity: number; price: number; link?: string }[];
  payments?: MatchedBillPayment[];
  serviceCharge?: number;
  discountType?: string;
  discountValue?: number;
  prevDue?: number;
  renewDate?: string;
  renewFee?: number;
  adminNote?: string;
  date: string;
  gTotal: number;
  cashIn: number;
  currentBillDue: number;
  status: string;
  currency: string;
  shareUrl: string;
}

export interface BillSummary {
  count: number;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  latestInvoiceNo?: string;
  bills: MatchedBillItem[];
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPhoneRegex(tail10: string): RegExp {
  const pattern = tail10.split("").join("[\\s\\-]*");
  return new RegExp(pattern);
}

/**
 * Extracts normalized 10-digit phone tails, lowercase @usernames, and lowercase emails from raw contact fields.
 */
export function extractContactKeys(fields: {
  phone?: string | null;
  paymentNumber?: string | null;
  email?: string | null;
}): { tails: string[]; handles: string[]; emails: string[] } {
  const tails = new Set<string>();
  const handles = new Set<string>();
  const emails = new Set<string>();

  const rawStrings = [fields.phone, fields.paymentNumber].filter(Boolean) as string[];
  for (const raw of rawStrings) {
    // Split by comma, semicolon, newline, slash
    const parts = String(raw).split(/[,;\n/|]+/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.startsWith("@")) {
        const cleanHandle = part.toLowerCase().replace(/\s+/g, "");
        if (cleanHandle.length >= 3) handles.add(cleanHandle);
      } else {
        // Also extract any embedded @username
        const handleMatch = part.match(/@[a-zA-Z0-9._]{3,40}/g);
        if (handleMatch) {
          handleMatch.forEach((h) => handles.add(h.toLowerCase()));
        }
        // Extract phone digits
        const digits = part.replace(/[^0-9]/g, "");
        if (digits.length >= 10) {
          tails.add(digits.slice(-10));
        }
      }
    }
  }

  if (fields.email) {
    const emailParts = String(fields.email).split(/[,;\n]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
    for (const cleanEmail of emailParts) {
      if (cleanEmail.includes("@")) {
        emails.add(cleanEmail);
      }
    }
  }

  return {
    tails: Array.from(tails),
    handles: Array.from(handles),
    emails: Array.from(emails),
  };
}

function formatBillItem(bill: any, baseUrl = "https://www.jiapixel.com"): MatchedBillItem {
  const gTotal = Number(bill.gTotal ?? bill.total ?? 0);
  const cashIn = Number(bill.cashIn ?? 0);
  const currentBillDue =
    bill.currentBillDue !== undefined && bill.currentBillDue !== null
      ? Number(bill.currentBillDue)
      : Math.max(0, gTotal - cashIn);

  return {
    _id: String(bill._id),
    invoiceNo: String(bill.invoiceNo || ""),
    clientName: String(bill.clientName || ""),
    businessName: bill.businessName ? String(bill.businessName) : "",
    clientEmail: bill.clientEmail ? String(bill.clientEmail) : "",
    clientPhone: bill.clientPhone ? String(bill.clientPhone) : "",
    clientAddress: bill.clientAddress ? String(bill.clientAddress) : "",
    items: Array.isArray(bill.items)
      ? bill.items.map((it: any) => ({
          name: String(it.name || it.description || ""),
          description: String(it.description || ""),
          quantity: Number(it.quantity || 1),
          price: Number(it.price || 0),
          link: it.link ? String(it.link) : undefined,
        }))
      : [],
    payments:
      Array.isArray(bill.payments) && bill.payments.length > 0
        ? bill.payments.map((p: any) => ({
            _id: p._id ? String(p._id) : undefined,
            amount: Number(p.amount || 0),
            date: p.date ? new Date(p.date).toISOString() : new Date(bill.createdAt || Date.now()).toISOString(),
            method: String(p.method || "Cash"),
            note: String(p.note || "Payment Received"),
          }))
        : cashIn > 0
        ? [
            {
              amount: cashIn,
              date: bill.date ? new Date(bill.date).toISOString() : new Date(bill.createdAt || Date.now()).toISOString(),
              method: "Cash",
              note: "Initial Payment",
            },
          ]
        : [],
    serviceCharge: Number(bill.serviceCharge || 0),
    discountType: String(bill.discountType || "fixed"),
    discountValue: Number(bill.discountValue || 0),
    prevDue: Number(bill.prevDue || 0),
    renewDate: bill.renewDate ? new Date(bill.renewDate).toISOString().slice(0, 10) : "",
    renewFee: Number(bill.renewFee || 0),
    adminNote: bill.adminNote ? String(bill.adminNote) : "",
    date: bill.date ? new Date(bill.date).toISOString() : new Date(bill.createdAt || Date.now()).toISOString(),
    gTotal,
    cashIn,
    currentBillDue,
    status: String(bill.status || (currentBillDue <= 0 ? "Paid" : "Due")),
    currency: String(bill.currency || "BDT"),
    shareUrl: `${baseUrl.replace(/\/+$/, "")}/bills/${encodeURIComponent(String(bill.invoiceNo || ""))}`,
  };
}

function summarizeBills(bills: any[], baseUrl = "https://www.jiapixel.com"): BillSummary {
  const formatted = bills.map((b) => formatBillItem(b, baseUrl));
  let totalBilled = 0;
  let totalPaid = 0;
  let totalDue = 0;

  for (const b of formatted) {
    if (b.status !== "Fraud") {
      totalBilled += b.gTotal;
      totalPaid += b.cashIn;
      totalDue += b.currentBillDue;
    }
  }

  return {
    count: formatted.length,
    totalBilled,
    totalPaid,
    totalDue,
    latestInvoiceNo: formatted[0]?.invoiceNo,
    bills: formatted,
  };
}

/**
 * Fetches all matching client bills/invoices for a single contact (by phone, @username, or email).
 */
export async function findBillsForContact(
  contact: { phone?: string | null; paymentNumber?: string | null; email?: string | null },
  baseUrl = "https://www.jiapixel.com"
): Promise<BillSummary> {
  const { tails, handles, emails } = extractContactKeys(contact);
  const orConditions: any[] = [];

  for (const tail of tails) {
    orConditions.push({ clientPhone: { $regex: buildPhoneRegex(tail) } });
  }
  for (const handle of handles) {
    orConditions.push({ clientPhone: { $regex: new RegExp(escapeRegex(handle), "i") } });
  }
  for (const email of emails) {
    orConditions.push({ clientEmail: { $regex: new RegExp(escapeRegex(email), "i") } });
  }

  if (orConditions.length === 0) {
    return { count: 0, totalBilled: 0, totalPaid: 0, totalDue: 0, bills: [] };
  }

  const bills = await Bill.find({
    documentType: { $ne: "chalan" },
    $or: orConditions,
  })
    .sort({ date: -1, createdAt: -1 })
    .limit(20)
    .select(
      "_id invoiceNo clientName businessName clientPhone clientEmail clientAddress items payments serviceCharge discountType discountValue prevDue renewDate renewFee adminNote date total gTotal cashIn currentBillDue status currency createdAt"
    )
    .lean();

  return summarizeBills(bills, baseUrl);
}

/**
 * Batch-attaches `billSummary` to an array of LandingRequest leads using ONE single MongoDB query.
 */
export async function attachBillSummariesToLeads<T extends Record<string, any>>(
  leads: T[],
  baseUrl = "https://www.jiapixel.com"
): Promise<(T & { billSummary?: BillSummary })[]> {
  if (!Array.isArray(leads) || leads.length === 0) return leads;

  const allTails = new Set<string>();
  const allHandles = new Set<string>();
  const allEmails = new Set<string>();

  const leadKeysList = leads.map((lead) => {
    const keys = extractContactKeys({
      phone: lead.phone,
      paymentNumber: lead.paymentNumber,
      email: lead.email,
    });
    keys.tails.forEach((t) => allTails.add(t));
    keys.handles.forEach((h) => allHandles.add(h));
    keys.emails.forEach((e) => allEmails.add(e));
    return keys;
  });

  const orConditions: any[] = [];
  allTails.forEach((tail) => {
    orConditions.push({ clientPhone: { $regex: buildPhoneRegex(tail) } });
  });
  allHandles.forEach((handle) => {
    orConditions.push({ clientPhone: { $regex: new RegExp(escapeRegex(handle), "i") } });
  });
  allEmails.forEach((email) => {
    orConditions.push({ clientEmail: { $regex: new RegExp(escapeRegex(email), "i") } });
  });

  if (orConditions.length === 0) return leads;

  const matchedBills = await Bill.find({
    documentType: { $ne: "chalan" },
    $or: orConditions,
  })
    .sort({ date: -1, createdAt: -1 })
    .select("_id invoiceNo clientName clientPhone clientEmail date total gTotal cashIn currentBillDue status currency createdAt")
    .lean();

  if (matchedBills.length === 0) return leads;

  // Pre-extract keys for every fetched bill once
  const indexedBills = matchedBills.map((bill: any) => ({
    bill,
    keys: extractContactKeys({ phone: bill.clientPhone, email: bill.clientEmail }),
  }));

  return leads.map((lead, idx) => {
    const lKeys = leadKeysList[idx];
    const leadBills = indexedBills
      .filter(({ keys: bKeys }) => {
        if (lKeys.emails.some((e) => bKeys.emails.includes(e))) return true;
        if (lKeys.tails.some((t) => bKeys.tails.includes(t))) return true;
        if (lKeys.handles.some((h) => bKeys.handles.includes(h))) return true;
        return false;
      })
      .map((item) => item.bill);

    if (leadBills.length === 0) return lead;

    return {
      ...lead,
      billSummary: summarizeBills(leadBills, baseUrl),
    };
  });
}
