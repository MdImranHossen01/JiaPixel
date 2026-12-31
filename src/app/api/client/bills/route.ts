import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/db";
import Bill from "@/models/Bill";
import User from "@/models/User";
import { getToken } from "next-auth/jwt";

function getPhoneVariants(raw?: string): string[] {
  if (!raw) return [];
  const digits = raw.replace(/\D/g, "");
  if (!digits || digits.length < 10) return [];
  const local11 =
    digits.startsWith("880") && digits.length === 13
      ? digits.slice(2)
      : digits.length === 10 && digits.startsWith("1")
        ? `0${digits}`
        : digits;
  const set = new Set<string>([raw.trim(), digits, local11]);
  if (local11.startsWith("01") && local11.length === 11) {
    set.add(`88${local11}`);
    set.add(`+88${local11}`);
  }
  return Array.from(set);
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || (!token.email && !token.id)) {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();

    const dbUser: any = token.id
      ? await User.findById(token.id).select("email phone name").lean()
      : await User.findOne({ email: String(token.email || "").toLowerCase() })
          .select("email phone name")
          .lean();

    const email = (dbUser?.email || token.email || "").trim().toLowerCase();
    const phoneVariants = getPhoneVariants(dbUser?.phone);

    const orClauses: any[] = [];
    if (email && !email.endsWith("@client.jiapixel.com")) {
      const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      orClauses.push({ clientEmail: { $regex: escaped, $options: "i" } });
    } else if (email) {
      orClauses.push({ clientEmail: email });
    }
    if (phoneVariants.length > 0) {
      orClauses.push({ clientPhone: { $in: phoneVariants } });
    }

    if (orClauses.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const bills = await Bill.find({
      documentType: { $ne: "chalan" },
      $or: orClauses,
    })
      .select("-adminNote")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: bills,
    });
  } catch (error: any) {
    console.error("Error fetching client bills:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
