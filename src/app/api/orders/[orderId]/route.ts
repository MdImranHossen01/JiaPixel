import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/db";
import Order from "@/models/Order";
import { getToken } from "next-auth/jwt";
import { dispatchAutoStatusSms } from "@/lib/auto-status-sms";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  const { orderId } = await params;

  await dbConnect();

  try {
    const order = await Order.findById(orderId)
      .populate("service", "title");
    if (!order) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 });
    }
    return NextResponse.json(order);
  } catch (error) {
    return NextResponse.json(
      { message: "Error fetching order", error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  const { orderId } = await params;

  await dbConnect();

  try {
    const body = await req.json();
    const { status } = body;
    const existingOrder: any = await Order.findById(orderId).populate("user", "name phone email");
    if (!existingOrder) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 });
    }
    const previousStatus = existingOrder.status;
    existingOrder.status = status;
    const updatedOrder = await existingOrder.save();

    if (status && status !== previousStatus && existingOrder.user?.phone) {
      await dispatchAutoStatusSms({
        adminEmail: typeof token.email === "string" ? token.email : undefined,
        phone: existingOrder.user.phone,
        customerName: existingOrder.user.name,
        status,
        orderNumber: existingOrder.orderNumber,
      });
    }

    return NextResponse.json(updatedOrder);
  } catch (error) {
    return NextResponse.json(
      { message: "Error updating order", error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const token = await getToken({ req });
  if (!token || token.role !== "admin") {
    return NextResponse.json({ message: "Not authorized" }, { status: 401 });
  }

  const { orderId } = await params;

  await dbConnect();

  try {
    const deletedOrder = await Order.findByIdAndDelete(orderId);
    if (!deletedOrder) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ message: "Order deleted successfully" });
  } catch (error) {
    return NextResponse.json(
      { message: "Error deleting order", error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}