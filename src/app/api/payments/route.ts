import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/db";
import Payment from "@/models/Payment";
import MobilePaymentSms from "@/models/MobilePaymentSms";
import { getToken } from "next-auth/jwt";

// GET /api/payments - Fetch user's own payment history
export async function GET(req: NextRequest) {
    const token = await getToken({ req });
    if (!token || !token.id) {
        return NextResponse.json({ message: "Not authorized" }, { status: 401 });
    }

    try {
        await dbConnect();
        const payments = await Payment.find({ user: token.id })
            .sort({ createdAt: -1 })
            .lean();
        return NextResponse.json(payments);
    } catch (error) {
        console.error("Error fetching payments:", error);
        return NextResponse.json(
            { message: "Error fetching payments" },
            { status: 500 }
        );
    }
}

// POST /api/payments - Submit a new payment
export async function POST(req: NextRequest) {
    const token = await getToken({ req });

    try {
        await dbConnect();
        const body = await req.json();
        const { clientName, clientMobile, clientEmail, amount, paymentMethod, transactionId, senderNumber, notes } = body;

        // Basic validation in addition to schema validation
        if (!amount || !paymentMethod) {
            return NextResponse.json(
                { message: "Amount and Payment Method are required" },
                { status: 400 }
            );
        }

        if (paymentMethod !== "Scan QR" && !transactionId && !senderNumber) {
            return NextResponse.json(
                { message: "Either Transaction ID or Sender Number must be provided." },
                { status: 400 }
            );
        }

        // Check if matching bKash/Nagad/Rocket SMS was already received
        let matchedSms: any = null;
        if (["bKash", "Nagad", "Rocket"].includes(paymentMethod)) {
            const orClauses: any[] = [];
            if (typeof transactionId === "string" && transactionId.trim()) {
                const escapedTrx = transactionId.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                orClauses.push({ trxId: { $regex: `^${escapedTrx}$`, $options: "i" } });
            }
            const senderLast10 = String(senderNumber || "").replace(/\D/g, "").slice(-10);
            if (senderLast10.length >= 9) {
                const cutoff48h = new Date(Date.now() - 48 * 60 * 60 * 1000);
                orClauses.push({
                    provider: paymentMethod,
                    senderNumber: { $regex: `${senderLast10}$` },
                    amount: { $gte: Number(amount) - 1, $lte: Number(amount) + 1 },
                    receivedAt: { $gte: cutoff48h },
                });
            }
            if (orClauses.length > 0) {
                matchedSms = await MobilePaymentSms.findOne({
                    status: "unmatched",
                    $or: orClauses,
                }).sort({ receivedAt: -1 });
            }
        }

        const autoNote = matchedSms
            ? `[Auto-verified via ${matchedSms.provider} SMS: ${matchedSms.trxId}]`
            : "";

        const newPayment = new Payment({
            user: token?.id || undefined,
            clientName,
            clientMobile,
            clientEmail,
            amount,
            paymentMethod,
            transactionId: transactionId || matchedSms?.trxId || undefined,
            senderNumber: senderNumber || matchedSms?.senderNumber || undefined,
            status: matchedSms ? "confirmed" : "pending",
            notes: autoNote ? (notes ? `${notes}\n${autoNote}` : autoNote) : notes,
        });

        await newPayment.save();

        if (matchedSms) {
            matchedSms.status = "verified";
            matchedSms.matchedPaymentId = newPayment._id;
            await matchedSms.save();
        }

        return NextResponse.json(newPayment, { status: 201 });
    } catch (error: any) {
        console.error("Error submitting payment:", error);

        // Handle Mongoose validation errors
        if (error.name === "ValidationError") {
            const messages = Object.values(error.errors).map((err: any) => err.message);
            return NextResponse.json(
                { message: "Validation failed", errors: messages },
                { status: 400 }
            );
        }

        return NextResponse.json(
            { message: "Error submitting payment" },
            { status: 500 }
        );
    }
}
