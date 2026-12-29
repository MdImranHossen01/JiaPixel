import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/db";
import LandingRequest from "@/models/LandingRequest";
import { getToken } from "next-auth/jwt";
import { sendTelegramNotification } from "@/lib/telegram";
import { sendWebPushNotification } from "@/lib/webpush";
import { sendFacebookCapiEvent, sanitizeFbc, buildValidFbcFromUrl } from "@/lib/facebook-capi";
import { attachBillSummariesToLeads } from "@/lib/bill-matcher";
import { dispatchAutoStatusSms } from "@/lib/auto-status-sms";

// GET for admin dashboard
export async function GET(req: NextRequest) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  await dbConnect();

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") || "1");
  const limit = 50;
  const skip = (page - 1) * limit;
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const source = searchParams.get("source") || "";
  const filterLastContacted = searchParams.get("filterLastContacted") || "";
  const startDateStr = searchParams.get("startDate");
  const endDateStr = searchParams.get("endDate");

  // Bangladesh Standard Time (UTC+6) offset in ms
  const BST_OFFSET_MS = 6 * 60 * 60 * 1000;

  // Reset contactedToday if it's a new day in BST (Asia/Dhaka)
  const nowBst = new Date(Date.now() + BST_OFFSET_MS);
  const todayStart = new Date(
    Date.UTC(nowBst.getUTCFullYear(), nowBst.getUTCMonth(), nowBst.getUTCDate(), 0, 0, 0, 0) - BST_OFFSET_MS
  );

  try {
    // Perform the auto-reset
    await LandingRequest.updateMany(
      { contactedToday: true, updatedAt: { $lt: todayStart } },
      { contactedToday: false }
    );

    let query: any = {};
    let andConditions: any[] = [];

    const filterDateRange = searchParams.get("filterDateRange") !== "false";

    if (filterDateRange) {
      // Parse and apply date range filters in Bangladesh Time (UTC+6)
      let start: Date;
      let end: Date;

      if (startDateStr) {
        const [y, m, d] = startDateStr.split("-").map(Number);
        start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - BST_OFFSET_MS);
      } else {
        start = new Date(Date.UTC(nowBst.getUTCFullYear(), nowBst.getUTCMonth(), 1, 0, 0, 0, 0) - BST_OFFSET_MS);
      }

      if (endDateStr) {
        const [y, m, d] = endDateStr.split("-").map(Number);
        end = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - BST_OFFSET_MS);
      } else {
        const year = nowBst.getUTCFullYear();
        const month = nowBst.getUTCMonth();
        const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        end = new Date(Date.UTC(year, month, lastDay, 23, 59, 59, 999) - BST_OFFSET_MS);
      }

      andConditions.push({
        createdAt: {
          $gte: start,
          $lte: end,
        }
      });
    }

    if (search) {
      const keywords = search.trim().split(/\s+/).filter(Boolean);
      if (keywords.length > 0) {
        const keywordConditions = keywords.map(kw => ({
          $or: [
            { name: { $regex: kw, $options: "i" } },
            { phone: { $regex: kw, $options: "i" } },
            { email: { $regex: kw, $options: "i" } },
            { paymentNumber: { $regex: kw, $options: "i" } },
            { status: { $regex: kw, $options: "i" } },
            { projectTitle: { $regex: kw, $options: "i" } },
            { quickNote: { $regex: kw, $options: "i" } },
          ]
        }));
        andConditions.push({ $and: keywordConditions });
      }
    }

    if (status) {
      if (status.includes(',')) {
        const list = status.split(',').map(s => s.trim());
        if (list.includes("interested") && !list.includes("hot")) list.push("hot");
        query.status = { $in: list };
      } else if (status === "interested") {
        query.status = { $in: ["interested", "hot"] };
      } else {
        query.status = status;
      }
    }

    if (source) {
      if (source.includes(',')) {
        query.source = { $in: source.split(',').map(s => s.trim()) };
      } else {
        query.source = source;
      }
    }

    if (filterLastContacted && filterLastContacted !== "all") {
      if (filterLastContacted === "never") {
        andConditions.push({
          $or: [
            { lastContacted: { $exists: false } },
            { lastContacted: null }
          ]
        });
      } else {
        const days = parseInt(filterLastContacted);
        if (!isNaN(days)) {
          const limitDate = new Date();
          limitDate.setDate(limitDate.getDate() - days);
          andConditions.push({
            $or: [
              { lastContacted: { $lt: limitDate } },
              { lastContacted: { $exists: false } },
              { lastContacted: null }
            ]
          });
        }
      }
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Export mode: return all matching leads without pagination for CSV download
    if (searchParams.get("export") === "true") {
      const exportMode = searchParams.get("exportMode") || "filtered";
      let exportQuery: any = query;
      if (exportMode === "genuine") {
        exportQuery = { status: { $nin: ["fake", "canceled"] } };
      } else if (exportMode === "real_paid") {
        exportQuery = { status: { $in: ["real", "paid", "confirm", "ordered", "delivered"] } };
      } else if (exportMode === "fake") {
        exportQuery = { status: "fake" };
      } else if (exportMode === "all") {
        exportQuery = {};
      }
      const allRequests = await LandingRequest.find(exportQuery)
        .select("name email phone status source price createdAt")
        .sort({ createdAt: -1 })
        .lean();
      return NextResponse.json({ requests: allRequests, total: allRequests.length });
    }

    // Build base query without status filter so all status tabs show accurate counts
    const countBaseQuery: any = { ...query };
    delete countBaseQuery.status;

    const [total, grandTotal, statusAgg] = await Promise.all([
      LandingRequest.countDocuments(query),
      LandingRequest.countDocuments({}),
      LandingRequest.aggregate([
        { $match: countBaseQuery },
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ])
    ]);

    const statusCounts: Record<string, number> = { all: 0 };
    for (const row of statusAgg) {
      const key = row._id || "requested";
      const cnt = Number(row.count) || 0;
      statusCounts.all += cnt;
      if (key === "hot") {
        statusCounts.interested = (statusCounts.interested || 0) + cnt;
      } else {
        statusCounts[key] = (statusCounts[key] || 0) + cnt;
      }
    }
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const effectivePage = Math.min(Math.max(1, page), totalPages);
    const effectiveSkip = (effectivePage - 1) * limit;

    const rawRequests = await LandingRequest.find(query)
      .sort({ createdAt: -1 })
      .skip(effectiveSkip)
      .limit(limit)
      .lean();

    const origin = req.nextUrl.origin || "https://www.jiapixel.com";
    const requestsWithBills = await attachBillSummariesToLeads(rawRequests, origin);

    // Compute Duplicate & Repeat flags by normalized phone number (single DB query)
    const normalizePhoneKey = (p?: string) => {
      const digits = String(p || "").replace(/\D/g, "");
      if (!digits) return "";
      return digits.length >= 11 ? digits.slice(-11) : digits;
    };

    const phoneKeys = Array.from(
      new Set(
        requestsWithBills
          .map((r: any) => normalizePhoneKey(r.phone))
          .filter(Boolean)
      )
    );

    const groupedByPhone = new Map<string, Array<{ _id: string; source?: string; price?: number; createdAt?: Date }>>();
    if (phoneKeys.length > 0) {
      const phoneRegexes = phoneKeys.map((k) => new RegExp(`${k}$`));
      const matchingDocs = await LandingRequest.find({
        phone: { $in: phoneRegexes },
      })
        .select("_id phone source price createdAt")
        .lean();

      for (const doc of matchingDocs as any[]) {
        const key = normalizePhoneKey(doc.phone);
        if (!key) continue;
        if (!groupedByPhone.has(key)) groupedByPhone.set(key, []);
        groupedByPhone.get(key)!.push({
          _id: String(doc._id),
          source: doc.source,
          price: doc.price,
          createdAt: doc.createdAt,
        });
      }
    }

    const requests = requestsWithBills.map((r: any) => {
      const key = normalizePhoneKey(r.phone);
      const group = key ? groupedByPhone.get(key) || [] : [];
      const selfId = String(r._id);
      const others = group.filter((o) => o._id !== selfId);

      if (others.length === 0) {
        return { ...r, isRepeat: false, isDuplicate: false, repeatCount: 1 };
      }

      const isDuplicate = others.some((o) => {
        const sameSource = (o.source || "") === (r.source || "");
        const samePrice = Number(o.price || 0) === Number(r.price || 0);
        return sameSource && samePrice;
      });

      return {
        ...r,
        isRepeat: true,
        isDuplicate,
        repeatCount: others.length + 1,
      };
    });

    return NextResponse.json({
      requests,
      statusCounts,
      pagination: {
        total,
        grandTotal,
        page: effectivePage,
        limit,
        totalPages,
      },
    });
  } catch (error) {
    console.error("Error fetching landing requests:", error);
    return NextResponse.json(
      { message: "Error fetching requests", error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

// POST for user submissions & manual admin insertion
export async function POST(req: NextRequest) {
  await dbConnect();

  try {
    const body = await req.json();
    const {
      name,
      email,
      phone,
      details,
      source,
      price,
      status,
      freeOffered,
      quickNote,
      credential,
      lastContacted,
      paymentNumber,
      eventSourceUrl
    } = body;

    // Basic Validation
    if (!phone) {
      return NextResponse.json({ message: "Phone number is required" }, { status: 400 });
    }

    const resolvedEventSourceUrl =
      (typeof eventSourceUrl === "string" && eventSourceUrl.trim()) ||
      req.headers.get("referer") ||
      "";
    const fbp = req.cookies.get("_fbp")?.value || "";
    const fbc =
      sanitizeFbc(req.cookies.get("_fbc")?.value) ||
      buildValidFbcFromUrl(resolvedEventSourceUrl) ||
      "";
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const clientUserAgent = req.headers.get("user-agent") || "";

    const newRequest = new LandingRequest({
      name,
      email,
      phone,
      details,
      source: source || "ecommerce-landing-page",
      price: price || 3500,
      status: status || "requested",
      freeOffered: freeOffered || false,
      quickNote: quickNote || "",
      credential: credential || "",
      lastContacted: lastContacted || null,
      paymentNumber,
      fbp: fbp || undefined,
      fbc: fbc || undefined,
      clientIp: clientIp || undefined,
      clientUserAgent: clientUserAgent || undefined,
      eventSourceUrl: resolvedEventSourceUrl || undefined,
    });

    await newRequest.save();

    // 🔔 Trigger Telegram & Web Push Notifications in parallel and await delivery
    try {
      await Promise.allSettled([
        sendTelegramNotification({
          name: newRequest.name,
          phone: newRequest.phone,
          email: newRequest.email,
          price: newRequest.price,
          source: newRequest.source,
          paymentNumber: newRequest.paymentNumber,
          details: newRequest.details,
          id: newRequest._id.toString(),
        }),
        sendWebPushNotification({
          title: "🛒 নতুন অর্ডার রিকোয়েস্ট! (Jiapixel)",
          body: `${newRequest.name || "কাস্টমার"} (${newRequest.phone}) — ৳${newRequest.price || 14999}`,
          url: "/dashboard/admin/manage-requests",
        }),
      ]);
    } catch (notifyErr) {
      console.error("[Order Notification] Error sending alerts:", notifyErr);
    }

    return NextResponse.json(
      { message: "Request created successfully", id: newRequest._id },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating landing request:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { message: "Error creating request", error: errorMessage },
      { status: 500 }
    );
  }
}

// PUT to update status and other fields (admin only)
export async function PUT(req: NextRequest) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  await dbConnect();

  try {
    const body = await req.json();
    const {
      id,
      name,
      phone,
      email,
      status,
      projectTitle,
      proposalUrl,
      freeOffered,
      contactedToday,
      quickNote,
      credential,
      lastContacted,
      source,
      price,
      paymentNumber,
      payment,
      renewFee,
      renewDate
    } = body;

    if (!id) {
      return NextResponse.json({ message: "ID is required" }, { status: 400 });
    }

    // Status Whitelist Check
    const allowedStatuses = ["requested", "lead", "real", "need contact", "contacted", "confirm", "need to contact again", "ordered", "processing", "ready to deliver", "delivered", "due", "paid", "client", "canceled", "fake", "interested", "hot", "need followup", "a", "b", "c", "d"];
    if (status !== undefined && !allowedStatuses.includes(status)) {
      return NextResponse.json({ message: "Invalid status" }, { status: 400 });
    }

    const existingRequest = await LandingRequest.findById(id);
    if (!existingRequest) {
      return NextResponse.json({ message: "Request not found" }, { status: 404 });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    if (email !== undefined) updateData.email = email;
    if (status !== undefined) updateData.status = status;
    if (projectTitle !== undefined) updateData.projectTitle = projectTitle;
    if (proposalUrl !== undefined) updateData.proposalUrl = proposalUrl;
    if (freeOffered !== undefined) updateData.freeOffered = freeOffered;
    if (contactedToday !== undefined) updateData.contactedToday = contactedToday;
    if (quickNote !== undefined) updateData.quickNote = quickNote;
    if (credential !== undefined) updateData.credential = credential;
    if (lastContacted !== undefined) updateData.lastContacted = lastContacted;
    if (source !== undefined) updateData.source = source;
    if (price !== undefined) updateData.price = price;
    if (paymentNumber !== undefined) updateData.paymentNumber = paymentNumber;
    if (payment !== undefined) updateData.payment = payment;
    if (renewFee !== undefined) updateData.renewFee = renewFee;
    if (renewDate !== undefined) updateData.renewDate = renewDate;

    let updatedRequest = await LandingRequest.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    );

    if (!updatedRequest) {
      return NextResponse.json({ message: "Request not found" }, { status: 404 });
    }

    let autoSmsQueued = false;
    if (status && status !== existingRequest.status && updatedRequest.phone) {
      const smsRes = await dispatchAutoStatusSms({
        adminEmail: typeof token.email === "string" ? token.email : undefined,
        phone: updatedRequest.phone,
        customerName: updatedRequest.name,
        status,
        projectTitle: updatedRequest.projectTitle,
        leadId: String(updatedRequest._id),
      });
      autoSmsQueued = smsRes.queued;
    }

    let purchaseCapiSent = false;
    let purchaseCapiAlreadySent = false;
    let purchaseCapiError: string | undefined;

    if (status === "real") {
      if (existingRequest.purchaseEventSent) {
        purchaseCapiAlreadySent = true;
      } else {
        const capiResult = await sendFacebookCapiEvent({
          eventName: "Purchase",
          eventId: `purchase_${existingRequest._id.toString()}`,
          eventSourceUrl:
            existingRequest.eventSourceUrl || "https://www.jiapixel.com",
          userData: {
            email: updatedRequest.email,
            phone: updatedRequest.phone,
            name: updatedRequest.name,
            fbp: existingRequest.fbp,
            fbc: existingRequest.fbc,
            clientIp: existingRequest.clientIp,
            clientUserAgent: existingRequest.clientUserAgent,
          },
          customData: {
            content_name: updatedRequest.source || "ecommerce-landing-page",
            currency: "BDT",
            value: updatedRequest.price || 3500,
          },
        });

        if (capiResult.sent) {
          purchaseCapiSent = true;
          updatedRequest = await LandingRequest.findByIdAndUpdate(
            id,
            {
              purchaseEventSent: true,
              purchaseEventSentAt: new Date(),
            },
            { new: true }
          );
        } else {
          purchaseCapiError = capiResult.reason || capiResult.error;
        }
      }
    }

    return NextResponse.json({
      ...(updatedRequest?.toObject ? updatedRequest.toObject() : updatedRequest),
      purchaseCapiSent,
      purchaseCapiAlreadySent,
      autoSmsQueued,
      ...(purchaseCapiError && { purchaseCapiError }),
    });
  } catch (error) {
    console.error("Error updating landing request:", error);
    return NextResponse.json({ message: "Error updating request" }, { status: 500 });
  }
}

// DELETE for cleanup (admin only)
export async function DELETE(req: NextRequest) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  await dbConnect();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ message: "ID is required" }, { status: 400 });
  }

  try {
    const deletedRequest = await LandingRequest.findByIdAndDelete(id);
    if (!deletedRequest) {
      return NextResponse.json({ message: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ message: "Request deleted successfully" });
  } catch (error) {
    return NextResponse.json({ message: "Error deleting request" }, { status: 500 });
  }
}
