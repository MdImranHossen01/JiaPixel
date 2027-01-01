import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import LandingRequest from "@/models/LandingRequest";
import Bill from "@/models/Bill";
import User from "@/models/User";
import { sendFacebookCapiEvent } from "@/lib/facebook-capi";
import { findBillsForContact } from "@/lib/bill-matcher";
import { recordLedgerEntry, resolvePaymentAccountCode } from "@/lib/ledger-utils";

const ALLOWED_STATUSES = [
  "requested",
  "lead",
  "real",
  "need contact",
  "contacted",
  "confirm",
  "need to contact again",
  "ordered",
  "processing",
  "ready to deliver",
  "delivered",
  "due",
  "paid",
  "client",
  "canceled",
  "fake",
  "interested",
  "hot",
  "need followup",
  "a",
  "b",
  "c",
  "d",
] as const;

type AllowedStatus = (typeof ALLOWED_STATUSES)[number];

function buildCorsHeaders(req: NextRequest): HeadersInit {
  const origin = req.headers.get("origin") || "";
  const isAllowedOrigin =
    origin === "https://web.whatsapp.com" ||
    origin.startsWith("chrome-extension://") ||
    origin === "https://www.jiapixel.com" ||
    origin === "https://jiapixel.com" ||
    origin === "http://localhost:3000";

  return {
    "Access-Control-Allow-Origin": isAllowedOrigin ? origin : "https://web.whatsapp.com",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-sync-secret",
    "Access-Control-Allow-Credentials": "true",
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePhoneTail(rawPhone: string): string {
  const digits = String(rawPhone || "").replace(/[^0-9]/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10); // Last 10 digits (e.g. 1768854801) matches 017..., 88017..., +880 17...
  }
  return digits;
}

function buildPhoneRegex(tail10: string): RegExp {
  // Allow optional spaces/hyphens and match anywhere in phone field (supports comma-separated phone + @username)
  const pattern = tail10.split("").join("[\\s\\-]*");
  return new RegExp(pattern);
}

/**
 * Builds a MongoDB query matching either a phone number OR a WhatsApp @username (e.g. @abdur.rashid50).
 */
function buildLeadLookupQuery(rawIdentifier: string): Record<string, any> | null {
  const trimmed = String(rawIdentifier || "").trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("@")) {
    const cleanHandle = trimmed.replace(/\s+/g, "");
    if (cleanHandle.length < 3) return null;
    const regex = new RegExp(escapeRegex(cleanHandle), "i");
    return {
      $or: [
        { phone: { $regex: regex } },
        { paymentNumber: { $regex: regex } },
        { quickNote: { $regex: regex } },
      ],
    };
  }

  const tail = normalizePhoneTail(trimmed);
  if (tail.length < 8) return null;
  return { phone: { $regex: buildPhoneRegex(tail) } };
}

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const configuredSecret = process.env.WHATSAPP_SYNC_SECRET?.trim();
  const headerSecret = req.headers.get("x-sync-secret")?.trim();
  const querySecret = req.nextUrl.searchParams.get("secret")?.trim();

  if (configuredSecret && (headerSecret === configuredSecret || querySecret === configuredSecret)) {
    return true;
  }

  // Fallback: allow authenticated JIA Pixel admin browser session
  try {
    const token = await getToken({ req });
    if (token && token.role === "admin") {
      return true;
    }
  } catch {
    // ignore token check error
  }

  return false;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(req),
  });
}

/**
 * GET /api/whatsapp-sync
 * - ?phone=+8801768854801  -> Fetch latest LandingRequest for this phone
 * - ?since=<ISO timestamp> -> Fetch LandingRequests updated since timestamp (Website -> WhatsApp sync)
 * - ?ping=1                -> Test connection & auth
 */
export async function GET(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);

  if (!(await isAuthorized(req))) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized. Please set Sync Secret or log in as Admin on jiapixel.com." },
      { status: 401, headers: corsHeaders }
    );
  }

  const { searchParams } = req.nextUrl;

  if (searchParams.get("ping") === "1") {
    return NextResponse.json(
      { ok: true, message: "Connected to JIA Pixel WhatsApp Sync API", allowedStatuses: ALLOWED_STATUSES },
      { headers: corsHeaders }
    );
  }

  try {
    await dbConnect();

    const phone = searchParams.get("phone")?.trim();
    if (phone) {
      const lookupQuery = buildLeadLookupQuery(phone);
      if (!lookupQuery) {
        return NextResponse.json(
          { ok: false, matched: false, message: "Invalid phone number or @username" },
          { status: 400, headers: corsHeaders }
        );
      }

      const lead: any = await LandingRequest.findOne(lookupQuery)
        .sort({ updatedAt: -1 })
        .select("_id name email phone status source price projectTitle credential payment paymentNumber renewFee renewDate quickNote purchaseEventSent lastContacted aiAutomation updatedAt createdAt")
        .lean();

      const origin = req.nextUrl.origin || "https://www.jiapixel.com";
      const billSummary = await findBillsForContact(
        {
          phone: lead?.phone ? `${phone}, ${lead.phone}` : phone,
          paymentNumber: lead?.paymentNumber,
          email: lead?.email,
        },
        origin
      );

      if (!lead) {
        return NextResponse.json(
          { ok: true, matched: false, lead: null, billSummary },
          { headers: corsHeaders }
        );
      }

      return NextResponse.json(
        { ok: true, matched: true, lead, billSummary },
        { headers: corsHeaders }
      );
    }

    const since = searchParams.get("since")?.trim();
    const limit = Math.min(Number(searchParams.get("limit") || 50), 100);
    const query: any = {};

    if (since) {
      const sinceDate = new Date(since);
      if (!isNaN(sinceDate.getTime())) {
        query.updatedAt = { $gt: sinceDate };
      }
    }

    const leads = await LandingRequest.find(query)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("_id name phone status updatedAt")
      .lean();

    return NextResponse.json(
      {
        ok: true,
        serverTime: new Date().toISOString(),
        count: leads.length,
        leads,
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[WhatsApp Sync GET Error]:", error);
    return NextResponse.json(
      { ok: false, message: error?.message || "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}

/**
 * POST /api/whatsapp-sync
 * Updates LandingRequest status by phone number (WhatsApp -> Website sync)
 * Body: { phone: string, status: AllowedStatus, labelName?: string, quickNote?: string }
 */
export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);

  if (!(await isAuthorized(req))) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized. Please set Sync Secret or log in as Admin on jiapixel.com." },
      { status: 401, headers: corsHeaders }
    );
  }

  try {
    await dbConnect();
    const body = await req.json();

    // ── Action: Create a New Client Invoice/Bill directly from WhatsApp Extension ──
    if (body?.action === "create_bill") {
      const clientName = String(body?.clientName || "").trim();
      const businessName = String(body?.businessName || "").trim();
      const clientEmail = String(body?.clientEmail || "").trim();
      const rawPhone = String(body?.clientPhone || "").trim();
      const clientAddress = String(body?.clientAddress || "").trim() || "Bangladesh";
      const currency = body?.currency === "USD" ? "USD" : "BDT";
      const adminNote = String(body?.adminNote || "").trim();
      const paymentMethod = String(body?.paymentMethod || "bKash").trim();
      const rawItems = Array.isArray(body?.items) ? body.items : [];

      const items = rawItems
        .map((it: any) => {
          const itemName = String(it?.name || it?.description || "").trim();
          return {
            name: itemName,
            description: String(it?.description || "").trim() || undefined,
            quantity: Math.max(1, Number(it?.quantity || 1)),
            price: Math.max(0, Number(it?.price || 0)),
            link: String(it?.link || "").trim() || undefined,
          };
        })
        .filter((it: any) => it.name.length > 0);

      if (!clientName || !rawPhone || items.length === 0) {
        return NextResponse.json(
          { ok: false, message: "Client name, WhatsApp number/@username, and at least one item are required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const formatSingleBillPhone = (p: string) => {
        const t = String(p || "").trim();
        if (!t) return "";
        if (t.startsWith("@")) return t.replace(/\s+/g, "");
        const clean = t.replace(/[^\d]/g, "");
        if (clean.length === 11 && clean.startsWith("0")) return `88${clean}`;
        if (clean.length === 10 && clean.startsWith("1")) return `880${clean}`;
        return clean || t;
      };
      const formatBillPhone = (p: string) =>
        String(p || "")
          .split(",")
          .map(formatSingleBillPhone)
          .filter(Boolean)
          .join(", ");
      const formatUserPhone = (p: string) => {
        const first = String(p || "").split(",")[0]?.trim() || "";
        if (first.startsWith("@")) return first.replace(/\s+/g, "");
        const clean = first.replace(/[^\d]/g, "");
        if (clean.length === 13 && clean.startsWith("880")) return clean.slice(2);
        if (clean.length === 11 && clean.startsWith("0")) return clean;
        if (clean.length === 10 && clean.startsWith("1")) return `0${clean}`;
        return clean || first;
      };

      const formattedBillPhone = formatBillPhone(rawPhone);
      const formattedUserPhone = formatUserPhone(rawPhone);

      const primaryEmail = String(clientEmail || "").split(",")[0]?.trim().toLowerCase() || "";
      if (primaryEmail && primaryEmail.includes("@")) {
        try {
          const userExists = await User.findOne({ email: primaryEmail });
          if (!userExists) {
            await User.create({
              name: clientName,
              email: primaryEmail,
              phone: formattedUserPhone,
              role: "user",
            });
          } else if (userExists.phone !== formattedUserPhone) {
            userExists.phone = formattedUserPhone;
            await userExists.save();
          }
        } catch (userErr) {
          console.error("[WhatsApp Sync] User sync error during create_bill:", userErr);
        }
      }

      const lastBill: any = await Bill.findOne({
        $or: [{ documentType: "bill" }, { documentType: { $exists: false } }],
      }).sort({ createdAt: -1 });

      let nextNum = 101;
      if (lastBill && lastBill.invoiceNo) {
        const match = String(lastBill.invoiceNo).match(/\d+/);
        if (match) {
          nextNum = parseInt(match[0], 10) + 1;
        }
      }
      const invoiceNo = String(nextNum).padStart(7, "0");

      const subtotal = items.reduce((s: number, it: any) => s + it.quantity * it.price, 0);
      const serviceCharge = Math.max(0, Number(body?.serviceCharge || 0));
      const discountType = body?.discountType === "percentage" ? "percentage" : "fixed";
      const discountValue = Math.max(0, Number(body?.discountValue || 0));
      const discount =
        discountType === "percentage"
          ? Math.round(((subtotal + serviceCharge) * discountValue) / 100)
          : Math.min(subtotal + serviceCharge, discountValue);
      const total = Math.max(0, subtotal + serviceCharge - discount);
      const prevDue = Math.max(0, Number(body?.prevDue || 0));
      const gTotal = total + prevDue;
      const initialCashIn = Math.max(0, Number(body?.cashIn || 0));
      const currentBillDue = Math.max(0, gTotal - initialCashIn);
      const status = currentBillDue <= 0 ? "Paid" : "Due";

      const initialPayments =
        initialCashIn > 0
          ? [
              {
                amount: initialCashIn,
                date: new Date(),
                method: paymentMethod,
                note: "Initial Payment (WhatsApp)",
              },
            ]
          : [];

      const newBill = new Bill({
        clientName,
        clientEmail,
        clientPhone: formattedBillPhone,
        clientAddress,
        businessName: businessName || undefined,
        invoiceNo,
        items,
        subtotal,
        serviceCharge,
        discountType,
        discountValue,
        discount,
        total,
        prevDue,
        gTotal,
        cashIn: initialCashIn,
        currentBillDue,
        status,
        currency,
        renewDate: body?.renewDate ? new Date(body.renewDate) : undefined,
        renewFee: Math.max(0, Number(body?.renewFee || 0)),
        adminNote,
        documentType: "bill",
        vatTaxIncluded: true,
        payments: initialPayments,
      });

      await newBill.save();

      try {
        const ref = `INV-${invoiceNo}`;
        if (gTotal > 0) {
          await recordLedgerEntry({
            accountCode: "AR",
            type: "debit",
            amount: gTotal,
            description: `Client Receivable for Bill #${invoiceNo} (${clientName})`,
            reference: ref,
          });
        }
        if (initialCashIn > 0) {
          const payAccCode = await resolvePaymentAccountCode(paymentMethod);
          await recordLedgerEntry({
            accountCode: payAccCode,
            type: "debit",
            amount: initialCashIn,
            description: `Payment Received for Bill #${invoiceNo}`,
            reference: ref,
          });
          await recordLedgerEntry({
            accountCode: "AR",
            type: "credit",
            amount: initialCashIn,
            description: `Payment credit for Bill #${invoiceNo}`,
            reference: ref,
          });
        }
      } catch (ledgerErr) {
        console.error("[WhatsApp Sync] Failed to log new bill in ledger:", ledgerErr);
      }

      const billSummary = await findBillsForContact({
        phone: formattedBillPhone,
        email: clientEmail || undefined,
      });

      return NextResponse.json(
        {
          ok: true,
          bill: {
            _id: newBill._id,
            invoiceNo: newBill.invoiceNo,
            gTotal: newBill.gTotal,
            cashIn: newBill.cashIn,
            currentBillDue: newBill.currentBillDue,
            status: newBill.status,
            currency: newBill.currency,
            shareUrl: `https://www.jiapixel.com/bills/${newBill.invoiceNo}`,
          },
          billSummary,
        },
        { status: 201, headers: corsHeaders }
      );
    }

    // ── Action: Update an Existing Client Invoice/Bill directly from WhatsApp Extension ──
    if (body?.action === "update_bill") {
      const billId = String(body?.billId || "").trim();
      if (!billId) {
        return NextResponse.json(
          { ok: false, message: "billId is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const bill: any = await Bill.findById(billId);
      if (!bill) {
        return NextResponse.json(
          { ok: false, message: "Invoice/Bill not found" },
          { status: 404, headers: corsHeaders }
        );
      }

      const clientName = String(body?.clientName || bill.clientName || "").trim();
      const businessName = String(body?.businessName ?? bill.businessName ?? "").trim();
      const clientEmail = String(body?.clientEmail ?? bill.clientEmail ?? "").trim();
      const rawPhone = String(body?.clientPhone || bill.clientPhone || "").trim();
      const clientAddress = String(body?.clientAddress || bill.clientAddress || "Bangladesh").trim();
      const currency = body?.currency === "USD" ? "USD" : "BDT";
      const adminNote = String(body?.adminNote ?? bill.adminNote ?? "").trim();
      const rawItems = Array.isArray(body?.items) ? body.items : bill.items || [];

      const items = rawItems
        .map((it: any) => {
          const itemName = String(it?.name || it?.description || "").trim();
          return {
            name: itemName,
            description: String(it?.description || "").trim() || undefined,
            quantity: Math.max(1, Number(it?.quantity || 1)),
            price: Math.max(0, Number(it?.price || 0)),
            link: String(it?.link || "").trim() || undefined,
          };
        })
        .filter((it: any) => it.name.length > 0);

      if (!clientName || !rawPhone || items.length === 0) {
        return NextResponse.json(
          { ok: false, message: "Client name, WhatsApp contact, and at least one item are required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const formatSingleBillPhone = (p: string) => {
        const t = String(p || "").trim();
        if (!t) return "";
        if (t.startsWith("@")) return t.replace(/\s+/g, "");
        const clean = t.replace(/[^\d]/g, "");
        if (clean.length === 11 && clean.startsWith("0")) return `88${clean}`;
        if (clean.length === 10 && clean.startsWith("1")) return `880${clean}`;
        return clean || t;
      };
      const formattedBillPhone = rawPhone
        .split(",")
        .map(formatSingleBillPhone)
        .filter(Boolean)
        .join(", ");

      const subtotal = items.reduce((s: number, it: any) => s + it.quantity * it.price, 0);
      const serviceCharge = Math.max(0, Number(body?.serviceCharge ?? bill.serviceCharge ?? 0));
      const discountType = body?.discountType === "percentage" ? "percentage" : "fixed";
      const discountValue = Math.max(0, Number(body?.discountValue ?? bill.discountValue ?? 0));
      const discount =
        discountType === "percentage"
          ? Math.round(((subtotal + serviceCharge) * discountValue) / 100)
          : Math.min(subtotal + serviceCharge, discountValue);
      const total = Math.max(0, subtotal + serviceCharge - discount);
      const prevDue = Math.max(0, Number(body?.prevDue ?? bill.prevDue ?? 0));
      const gTotal = total + prevDue;
      const cashIn = Math.max(0, Number(body?.cashIn ?? bill.cashIn ?? 0));
      const currentBillDue = Math.max(0, gTotal - cashIn);

      bill.clientName = clientName;
      bill.businessName = businessName || undefined;
      bill.clientEmail = clientEmail;
      bill.clientPhone = formattedBillPhone;
      bill.clientAddress = clientAddress;
      bill.currency = currency;
      bill.items = items;
      bill.subtotal = subtotal;
      bill.serviceCharge = serviceCharge;
      bill.discountType = discountType;
      bill.discountValue = discountValue;
      bill.discount = discount;
      bill.total = total;
      bill.prevDue = prevDue;
      bill.gTotal = gTotal;
      bill.cashIn = cashIn;
      bill.currentBillDue = currentBillDue;
      if (bill.status !== "Fraud") {
        bill.status = currentBillDue <= 0 ? "Paid" : "Due";
      }
      bill.renewDate = body?.renewDate ? new Date(body.renewDate) : undefined;
      bill.renewFee = Math.max(0, Number(body?.renewFee ?? bill.renewFee ?? 0));
      bill.adminNote = adminNote;

      await bill.save();

      const billSummary = await findBillsForContact({
        phone: String(body?.activePhone || formattedBillPhone),
        email: clientEmail || undefined,
      });

      return NextResponse.json(
        {
          ok: true,
          bill: {
            _id: bill._id,
            invoiceNo: bill.invoiceNo,
            gTotal: bill.gTotal,
            cashIn: bill.cashIn,
            currentBillDue: bill.currentBillDue,
            status: bill.status,
            currency: bill.currency,
            shareUrl: `https://www.jiapixel.com/bills/${bill.invoiceNo}`,
          },
          billSummary,
        },
        { headers: corsHeaders }
      );
    }

    // ── Action: Record / Adjust Payment on a Client Bill directly from WhatsApp Extension ──
    if (body?.action === "record_bill_payment") {
      const billId = String(body?.billId || "").trim();
      const amount = Number(body?.amount || 0);
      const method = String(body?.method || "bKash").trim();
      const note = String(body?.note || "").trim();

      if (!billId || amount <= 0) {
        return NextResponse.json(
          { ok: false, message: "billId and positive payment amount are required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const bill: any = await Bill.findById(billId);
      if (!bill) {
        return NextResponse.json(
          { ok: false, message: "Invoice/Bill not found" },
          { status: 404, headers: corsHeaders }
        );
      }

      if (!Array.isArray(bill.payments)) {
        bill.payments = [];
      }

      // Preserve legacy cashIn if payments array was empty
      if (bill.payments.length === 0 && Number(bill.cashIn || 0) > 0) {
        bill.payments.push({
          amount: Number(bill.cashIn),
          date: bill.date || bill.createdAt || new Date(),
          method: "Cash",
          note: "Initial Payment",
        });
      }

      const now = new Date();
      bill.payments.push({
        amount,
        date: now,
        method,
        note: note || `Payment received via WhatsApp (${bill.invoiceNo})`,
      });

      const newCashIn = Number(bill.cashIn || 0) + amount;
      const grandTotal = Number(bill.gTotal || bill.total || 0);
      const newDue = Math.max(0, grandTotal - newCashIn);

      bill.cashIn = newCashIn;
      bill.currentBillDue = newDue;
      if (bill.status !== "Fraud") {
        bill.status = newDue <= 0 ? "Paid" : "Due";
      }

      await bill.save();

      // Record double-entry ledger entries (same as /api/admin/bills/[id]/transactions)
      try {
        const ref = `INV-${bill.invoiceNo}`;
        const payAccCode = await resolvePaymentAccountCode(method);
        await recordLedgerEntry({
          accountCode: payAccCode,
          type: "debit",
          amount,
          description: note || `Payment Received for Bill #${bill.invoiceNo}`,
          reference: ref,
          date: now,
        });
        await recordLedgerEntry({
          accountCode: "AR",
          type: "credit",
          amount,
          description: `Payment credit for Bill #${bill.invoiceNo}`,
          reference: ref,
          date: now,
        });
      } catch (ledgerErr) {
        console.error("[WhatsApp Sync Bill Ledger Error]:", ledgerErr);
      }

      const origin = req.nextUrl.origin || "https://www.jiapixel.com";
      const billSummary = await findBillsForContact(
        { phone: body?.phone || bill.clientPhone, email: bill.clientEmail },
        origin
      );

      return NextResponse.json(
        {
          ok: true,
          message: `Recorded ৳${amount} payment for #${bill.invoiceNo}`,
          bill: {
            _id: String(bill._id),
            invoiceNo: bill.invoiceNo,
            gTotal: grandTotal,
            cashIn: newCashIn,
            currentBillDue: newDue,
            status: bill.status,
          },
          billSummary,
        },
        { headers: corsHeaders }
      );
    }

    const rawPhone = String(body?.phone || "").trim();
    const rawStatus = body?.status ? (String(body.status).trim().toLowerCase() as AllowedStatus) : undefined;
    const labelName = typeof body?.labelName === "string" ? body.labelName.trim() : "";

    if (!rawPhone) {
      return NextResponse.json(
        { ok: false, message: "Phone number is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (rawStatus !== undefined && !ALLOWED_STATUSES.includes(rawStatus)) {
      return NextResponse.json(
        { ok: false, message: `Invalid status "${rawStatus}"`, allowedStatuses: ALLOWED_STATUSES },
        { status: 400, headers: corsHeaders }
      );
    }

    const lookupQuery = buildLeadLookupQuery(rawPhone);
    if (!lookupQuery) {
      return NextResponse.json(
        { ok: false, matched: false, message: "Invalid phone number or @username" },
        { status: 400, headers: corsHeaders }
      );
    }

    const existingRequest = await LandingRequest.findOne(lookupQuery).sort({ updatedAt: -1 });

    if (!existingRequest) {
      if (body?.createIfMissing === true) {
        const cleanDigits = rawPhone.replace(/[^0-9]/g, "");
        const formattedPhone =
          cleanDigits.length === 13 && cleanDigits.startsWith("880")
            ? `0${cleanDigits.slice(3)}`
            : rawPhone;

        const created = await LandingRequest.create({
          name: (typeof body?.name === "string" && body.name.trim()) || "WhatsApp Lead",
          email: (typeof body?.email === "string" && body.email.trim().toLowerCase()) || "",
          phone: formattedPhone,
          status: rawStatus || "requested",
          source: (typeof body?.source === "string" && body.source.trim()) || "whatsapp",
          price: Number(body?.price) > 0 ? Number(body.price) : 3500,
          quickNote: typeof body?.quickNote === "string" ? body.quickNote.trim() : "",
          lastContacted: new Date(),
          contactedToday: true,
        });

        return NextResponse.json(
          {
            ok: true,
            matched: true,
            created: true,
            unchanged: false,
            lead: {
              _id: created._id,
              name: created.name,
              phone: created.phone,
              status: created.status,
              price: created.price,
              updatedAt: created.updatedAt,
            },
          },
          { status: 201, headers: corsHeaders }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          matched: false,
          message: `No JIA Pixel lead found matching ${rawPhone}`,
        },
        { headers: corsHeaders }
      );
    }

    const hasFieldUpdates =
      body?.markContacted === true ||
      body?.quickNote !== undefined ||
      body?.payment !== undefined ||
      body?.paymentNumber !== undefined ||
      body?.renewDate !== undefined ||
      body?.price !== undefined ||
      body?.name !== undefined ||
      body?.updatedPhone !== undefined ||
      body?.email !== undefined ||
      body?.projectTitle !== undefined ||
      body?.credential !== undefined ||
      body?.renewFee !== undefined;

    // Avoid redundant writes if status is unchanged and no other fields were sent
    if ((!rawStatus || existingRequest.status === rawStatus) && !hasFieldUpdates) {
      return NextResponse.json(
        {
          ok: true,
          matched: true,
          unchanged: true,
          lead: {
            _id: existingRequest._id,
            name: existingRequest.name,
            email: existingRequest.email,
            phone: existingRequest.phone,
            status: existingRequest.status,
            source: existingRequest.source,
            price: existingRequest.price,
            projectTitle: existingRequest.projectTitle,
            credential: existingRequest.credential,
            payment: existingRequest.payment,
            paymentNumber: existingRequest.paymentNumber,
            renewFee: existingRequest.renewFee,
            renewDate: existingRequest.renewDate,
            quickNote: existingRequest.quickNote,
            purchaseEventSent: existingRequest.purchaseEventSent,
            updatedAt: existingRequest.updatedAt,
          },
        },
        { headers: corsHeaders }
      );
    }

    const previousStatus = existingRequest.status;
    if (rawStatus) {
      existingRequest.status = rawStatus;
    }
    existingRequest.lastContacted = new Date();
    existingRequest.contactedToday = true;

    if (typeof body?.name === "string" && body.name.trim()) {
      existingRequest.name = body.name.trim();
    }
    if (typeof body?.updatedPhone === "string" && body.updatedPhone.trim()) {
      existingRequest.phone = body.updatedPhone.trim();
    }
    if (typeof body?.email === "string") {
      existingRequest.email = body.email.trim().toLowerCase();
    }
    if (typeof body?.projectTitle === "string") {
      existingRequest.projectTitle = body.projectTitle.trim();
    }
    if (typeof body?.credential === "string") {
      existingRequest.credential = body.credential.trim();
    }
    if (body?.renewFee !== undefined) {
      if (body.renewFee === "" || body.renewFee === null) {
        existingRequest.renewFee = undefined;
      } else {
        const num = Number(body.renewFee);
        if (!isNaN(num)) existingRequest.renewFee = num;
      }
    }
    if (typeof body?.quickNote === "string") {
      existingRequest.quickNote = body.quickNote.trim();
    }
    if (body?.payment !== undefined) {
      if (body.payment === "" || body.payment === null) {
        existingRequest.payment = 0;
      } else {
        const num = Number(body.payment);
        if (!isNaN(num)) existingRequest.payment = num;
      }
    }
    if (body?.price !== undefined && body.price !== "") {
      const num = Number(body.price);
      if (!isNaN(num)) existingRequest.price = num;
    }
    if (typeof body?.paymentNumber === "string") {
      existingRequest.paymentNumber = body.paymentNumber.trim();
    }
    if (body?.renewDate !== undefined) {
      existingRequest.renewDate = body.renewDate ? new Date(body.renewDate) : undefined;
    }

    await existingRequest.save();

    // Trigger Facebook CAPI Purchase if updated to "real" (same as ManageRequests PATCH)
    let purchaseCapiSent = false;
    if (rawStatus === "real" && !existingRequest.purchaseEventSent) {
      try {
        const capiResult = await sendFacebookCapiEvent({
          eventName: "Purchase",
          eventId: `purchase_${existingRequest._id.toString()}`,
          eventSourceUrl: existingRequest.eventSourceUrl || "https://www.jiapixel.com",
          userData: {
            email: existingRequest.email,
            phone: existingRequest.phone,
            name: existingRequest.name,
            fbp: existingRequest.fbp,
            fbc: existingRequest.fbc,
            clientIp: existingRequest.clientIp,
            clientUserAgent: existingRequest.clientUserAgent,
          },
          customData: {
            content_name: existingRequest.source || "ecommerce-landing-page",
            currency: "BDT",
            value: existingRequest.price || 3500,
          },
        });

        if (capiResult.sent) {
          purchaseCapiSent = true;
          existingRequest.purchaseEventSent = true;
          existingRequest.purchaseEventSentAt = new Date();
          await existingRequest.save();
        }
      } catch (capiErr) {
        console.error("[WhatsApp Sync CAPI Error]:", capiErr);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        matched: true,
        unchanged: false,
        previousStatus,
        syncedFromLabel: labelName || undefined,
        purchaseCapiSent,
        lead: {
          _id: existingRequest._id,
          name: existingRequest.name,
          email: existingRequest.email,
          phone: existingRequest.phone,
          status: existingRequest.status,
          source: existingRequest.source,
          price: existingRequest.price,
          projectTitle: existingRequest.projectTitle,
          credential: existingRequest.credential,
          payment: existingRequest.payment,
          paymentNumber: existingRequest.paymentNumber,
          renewFee: existingRequest.renewFee,
          renewDate: existingRequest.renewDate,
          quickNote: existingRequest.quickNote,
          purchaseEventSent: existingRequest.purchaseEventSent,
          updatedAt: existingRequest.updatedAt,
        },
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[WhatsApp Sync POST Error]:", error);
    return NextResponse.json(
      { ok: false, message: error?.message || "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
