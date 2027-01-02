/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import GlobalSettings from "@/models/GlobalSettings";
import { decrypt } from "@/lib/encryption";

function safeDecryptKey(val?: string): string {
  if (!val || typeof val !== "string") return "";
  try {
    return (decrypt(val) || "").trim();
  } catch {
    return val.trim();
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || !["admin", "super_admin"].includes(String(token.role || ""))) {
      return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();
    const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).select("aiConfig").lean();
    const openRouterKey =
      safeDecryptKey(settings?.aiConfig?.openRouterApiKey) ||
      (process.env.OPENROUTER_API_KEY || "").trim();

    if (!openRouterKey) {
      return NextResponse.json({
        ok: true,
        configured: false,
        message: "OpenRouter API Key is not configured yet.",
      });
    }

    const res = await fetch("https://openrouter.ai/api/v1/key", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${openRouterKey}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.data) {
      return NextResponse.json(
        {
          ok: false,
          configured: true,
          message: json?.error?.message || `OpenRouter API HTTP ${res.status}`,
        },
        { status: 502 }
      );
    }

    const d = json.data;
    return NextResponse.json({
      ok: true,
      configured: true,
      data: {
        label: d.label || "OpenRouter Key",
        usage: Number(d.usage ?? 0),
        usageDaily: Number(d.usage_daily ?? 0),
        usageWeekly: Number(d.usage_weekly ?? 0),
        usageMonthly: Number(d.usage_monthly ?? 0),
        limit: d.limit !== null && d.limit !== undefined ? Number(d.limit) : null,
        limitRemaining:
          d.limit_remaining !== null && d.limit_remaining !== undefined
            ? Number(d.limit_remaining)
            : null,
        isFreeTier: Boolean(d.is_free_tier),
        fetchedAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, message: err?.message || "Failed to fetch AI usage" },
      { status: 500 }
    );
  }
}
