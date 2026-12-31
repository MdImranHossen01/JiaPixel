import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import TransactionCategory from "@/models/TransactionCategory";
import { COST_CATEGORIES, INCOME_SOURCES } from "@/constants/financials";

const BUSINESS_DEFAULT_CATEGORIES: { name: string; type: "expense" | "income"; isSystem: boolean }[] = [
  // Expense categories
  { name: "Server & Hosting", type: "expense", isSystem: true },
  { name: "Domain & Tools", type: "expense", isSystem: true },
  { name: "Marketing & Ads", type: "expense", isSystem: true },
  { name: "Office Rent", type: "expense", isSystem: true },
  { name: "Salaries & Freelancers", type: "expense", isSystem: true },
  { name: "Utilities & Internet", type: "expense", isSystem: true },
  { name: "Software Subscriptions", type: "expense", isSystem: true },
  { name: "Transport & Conveyance", type: "expense", isSystem: true },
  { name: "Others Expense", type: "expense", isSystem: true },
  // Income categories
  { name: "Sales Revenue", type: "income", isSystem: true },
  { name: "Client Project Payment", type: "income", isSystem: true },
  { name: "Renewal & Maintenance", type: "income", isSystem: true },
  { name: "Consulting Fee", type: "income", isSystem: true },
  { name: "Commission & Affiliate", type: "income", isSystem: true },
  { name: "Others Income", type: "income", isSystem: true },
];

const ALL_DEFAULT_CATEGORIES: { name: string; type: "expense" | "income"; isSystem: boolean }[] = [
  ...BUSINESS_DEFAULT_CATEGORIES,
  ...COST_CATEGORIES.map((name) => ({ name, type: "expense" as const, isSystem: true })),
  ...INCOME_SOURCES.map((name) => ({ name, type: "income" as const, isSystem: true })),
];

let mergedDefaultsSeeded = false;

async function ensureDefaultCategories() {
  if (mergedDefaultsSeeded) return;
  const ops = ALL_DEFAULT_CATEGORIES.map((cat) => ({
    updateOne: {
      filter: { name: cat.name, type: cat.type },
      update: { $setOnInsert: cat },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await TransactionCategory.bulkWrite(ops, { ordered: false }).catch(() => {});
  }
  mergedDefaultsSeeded = true;
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    await dbConnect();
    await ensureDefaultCategories();

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    const query: any = {};
    if (type && ["expense", "income"].includes(type)) {
      query.type = type;
    }

    const categories = await TransactionCategory.find(query).lean();
    categories.sort((a: any, b: any) =>
      String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
    );
    return NextResponse.json({ categories });
  } catch (error: any) {
    console.error("Fetch Categories Error:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const body = await req.json();
    const { name, type, description } = body;

    if (!name?.trim() || !["expense", "income"].includes(type)) {
      return NextResponse.json({ message: "Valid name and type (expense/income) are required" }, { status: 400 });
    }

    await dbConnect();

    const existing = await TransactionCategory.findOne({
      name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      type,
    });
    if (existing) {
      return NextResponse.json({ message: "Category already exists for this type" }, { status: 400 });
    }

    const category = await TransactionCategory.create({
      name: name.trim(),
      type,
      description: description?.trim() || undefined,
      isSystem: false,
    });

    return NextResponse.json({ message: "Category created successfully", category }, { status: 201 });
  } catch (error: any) {
    console.error("Create Category Error:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token || token.role !== "admin") {
      return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Valid category ID is required" }, { status: 400 });
    }

    await dbConnect();
    const cat = await TransactionCategory.findById(id);
    if (!cat) {
      return NextResponse.json({ message: "Category not found" }, { status: 404 });
    }

    await TransactionCategory.findByIdAndDelete(id);
    return NextResponse.json({ message: "Category deleted successfully" });
  } catch (error: any) {
    console.error("Delete Category Error:", error);
    return NextResponse.json({ message: error.message || "Internal Server Error" }, { status: 500 });
  }
}
