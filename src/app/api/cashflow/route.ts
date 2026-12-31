import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Cashflow, { ICashflow } from '@/models/Cashflow';
import Cost from '@/models/Cost';
import Income from '@/models/Income';
import { COST_CATEGORIES, INCOME_SOURCES } from '@/constants/financials';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    try {
        await connectDB();

        const { searchParams } = new URL(req.url);
        const startDateParam = searchParams.get('startDate');
        const endDateParam = searchParams.get('endDate');

        // Default to current month if no dates provided, or handled by frontend
        const startDate = startDateParam ? new Date(startDateParam) : new Date(0); // Beginning of time if no start
        const endDate = endDateParam ? new Date(endDateParam) : new Date(); // Now if no end

        // Adjust endDate to include the full day (23:59:59)
        const adjustedEndDate = new Date(endDate);
        adjustedEndDate.setHours(23, 59, 59, 999);

        // 1. Calculate Opening Balance (Transactions BEFORE startDate)
        const prePeriodStats = await Cashflow.aggregate([
            { $match: { date: { $lt: startDate } } },
            {
                $group: {
                    _id: null,
                    totalIn: { $sum: { $cond: [{ $eq: ["$type", "IN"] }, "$amount", 0] } },
                    totalOut: { $sum: { $cond: [{ $eq: ["$type", "OUT"] }, "$amount", 0] } }
                }
            }
        ]);

        const openingIn = prePeriodStats[0]?.totalIn || 0;
        const openingOut = prePeriodStats[0]?.totalOut || 0;
        const openingBalance = openingIn - openingOut;

        // 2. Fetch Transactions in Range (ordered by calendar day desc, then newest created first)
        const transactions = await Cashflow.aggregate([
            { $match: { date: { $gte: startDate, $lte: adjustedEndDate } } },
            {
                $addFields: {
                    sortDay: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
                },
            },
            { $sort: { sortDay: -1, createdAt: -1, _id: -1 } },
            { $project: { sortDay: 0 } },
        ]);

        // 3. Calculate Period Stats
        let periodIn = 0;
        let periodOut = 0;
        transactions.forEach(t => {
            if (t.type === 'IN') periodIn += t.amount;
            else if (t.type === 'OUT') periodOut += t.amount;
        });

        // 4. Closing Balance (Opening + Period Net)
        const closingBalance = openingBalance + (periodIn - periodOut);

        return NextResponse.json({
            success: true,
            data: {
                openingBalance,
                closingBalance,
                summary: {
                    totalIn: periodIn,
                    totalOut: periodOut
                },
                transactions
            }
        });

    } catch (error: any) {
        console.error('Error fetching cashflow:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await (await connectDB()).startSession();
    try {
        const body = await req.json();
        const numAmt = Number(body.amount || 0);
        if (!body.date || !body.type || !numAmt || numAmt <= 0 || !body.description) {
            return NextResponse.json({ success: false, error: 'Missing or invalid required fields' }, { status: 400 });
        }

        // Enforce sufficient balance for Cash Out (FashionVally rule: cannot spend from zero/negative account)
        if (body.type === 'OUT') {
            const LedgerAccount = (await import('@/models/LedgerAccount')).default;
            const { ensureDefaultLedgerAccounts } = await import('@/lib/ledger-utils');
            await ensureDefaultLedgerAccounts();
            const targetAcc = body.paymentAccountId
                ? await LedgerAccount.findById(body.paymentAccountId)
                : await LedgerAccount.findOne({ code: 'CASH' });
            if (!targetAcc) {
                return NextResponse.json({ success: false, error: 'Selected payment account not found' }, { status: 404 });
            }
            const available = Number(targetAcc.currentBalance || 0);
            if (available <= 0 || numAmt > available) {
                return NextResponse.json(
                    {
                        success: false,
                        error: `Insufficient balance in ${targetAcc.name}. Available: ৳${Math.round(available).toLocaleString()}`,
                    },
                    { status: 400 }
                );
            }
        }

        let responseData: any = null;
        await session.withTransaction(async () => {
            // Basic validation
            if (!body.date || !body.type || !body.amount || !body.description) {
                throw new Error('Missing required fields');
            }

            const newTransaction = await Cashflow.create([body], { session });
            const createdTx = newTransaction[0];

            // --- Automatic Sync with Cost & Income ---
            if (body.type === 'OUT' && body.category && COST_CATEGORIES.includes(body.category)) {
                await Cost.create([{
                    date: body.date,
                    category: body.category,
                    amount: body.amount,
                    description: body.description || 'Auto-created from Cashflow',
                    cashflowId: createdTx._id
                }], { session });
            } else if (body.type === 'IN' && body.category && INCOME_SOURCES.includes(body.category)) {
                await Income.create([{
                    date: body.date,
                    source: body.category,
                    amount: body.amount,
                    type: 'Regular',
                    description: body.description || 'Auto-created from Cashflow',
                    cashflowId: createdTx._id
                }], { session });
            }
            responseData = createdTx;
        });

        // Sync Cashflow transaction to All Accounts, Accounts Ledger & Expenses/Incomes
        if (responseData) {
            try {
                const { recordLedgerEntry } = await import('@/lib/ledger-utils');
                const Expense = (await import('@/models/Expense')).default;
                const cfId = String(responseData._id);
                const cfRef = `CF-${cfId}`;
                const numAmount = Number(responseData.amount || 0);
                const isIn = responseData.type === 'IN';
                const catLabel = responseData.category || (isIn ? 'Others Income' : 'Others Expense');

                // Preserve current timestamp when recording for today so same-day chronological order is accurate
                const rawDate = responseData.date ? new Date(responseData.date) : new Date();
                const nowTs = new Date();
                const effectiveTxDate =
                    rawDate.toISOString().slice(0, 10) === nowTs.toISOString().slice(0, 10)
                        ? nowTs
                        : rawDate;

                const ledgerRes = await recordLedgerEntry({
                    accountId: body.paymentAccountId || undefined,
                    accountCode: body.paymentAccountId ? undefined : 'CASH',
                    type: isIn ? 'debit' : 'credit',
                    amount: numAmount,
                    description: `${isIn ? 'Cash In' : 'Cash Out'}: ${responseData.description} (${catLabel})`,
                    reference: cfRef,
                    date: effectiveTxDate,
                });

                await Expense.create({
                    title: responseData.description || catLabel,
                    amount: numAmount,
                    category: catLabel,
                    type: isIn ? 'income' : 'expense',
                    paymentAccountId: ledgerRes?.account?._id,
                    date: effectiveTxDate,
                    reference: cfRef,
                    description: `Auto-synced from Add Transaction (${isIn ? 'Cash In' : 'Cash Out'})`,
                });
            } catch (syncErr) {
                console.error('Failed to sync cashflow to Ledger/Expense:', syncErr);
            }
        }

        return NextResponse.json({ success: true, data: responseData }, { status: 201 });
    } catch (error: any) {
        console.error('Error adding cashflow:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    } finally {
        await session.endSession();
    }
}

export async function PUT(req: NextRequest) {
    const session = await (await connectDB()).startSession();
    try {
        const body = await req.json();
        const { id, ...updateData } = body;

        let responseData: any = null;
        let oldTxSnapshot: any = null;
        await session.withTransaction(async () => {
            if (!id) throw new Error('ID is required');

            const oldTransaction = await Cashflow.findById(id).session(session);
            if (!oldTransaction) throw new Error('Transaction not found');
            oldTxSnapshot = oldTransaction.toObject();

            // Merge data to handle partial updates correctly
            const mergedData = {
                date: updateData.date || oldTransaction.date,
                type: updateData.type || oldTransaction.type,
                amount: updateData.amount !== undefined ? updateData.amount : oldTransaction.amount,
                description: updateData.description !== undefined ? updateData.description : oldTransaction.description,
                category: updateData.category !== undefined ? updateData.category : oldTransaction.category
            };

            // 1. Delete old linked records using cashflowId
            await Cost.deleteMany({ cashflowId: oldTransaction._id }, { session });
            await Income.deleteMany({ cashflowId: oldTransaction._id }, { session });

            // 2. Create new linked records if applicable using merged data
            if (mergedData.type === 'OUT' && mergedData.category && COST_CATEGORIES.includes(mergedData.category)) {
                await Cost.create([{
                    date: mergedData.date,
                    category: mergedData.category,
                    amount: mergedData.amount,
                    description: mergedData.description || 'Auto-created from Cashflow',
                    cashflowId: oldTransaction._id
                }], { session });
            } else if (mergedData.type === 'IN' && mergedData.category && INCOME_SOURCES.includes(mergedData.category)) {
                await Income.create([{
                    date: mergedData.date,
                    source: mergedData.category,
                    amount: mergedData.amount,
                    type: 'Regular',
                    description: mergedData.description || 'Auto-created from Cashflow',
                    cashflowId: oldTransaction._id
                }], { session });
            }

            const updatedTransaction = await Cashflow.findByIdAndUpdate(id, updateData, { new: true, session });
            responseData = updatedTransaction;
        });

        // Re-sync updated Cashflow entry to Accounts, Accounts Ledger & Expenses/Incomes
        if (responseData && oldTxSnapshot) {
            try {
                const Expense = (await import('@/models/Expense')).default;
                const LedgerAccount = (await import('@/models/LedgerAccount')).default;
                const LedgerTransaction = (await import('@/models/LedgerTransaction')).default;
                const { recordLedgerEntry } = await import('@/lib/ledger-utils');
                const cfRef = `CF-${String(responseData._id)}`;

                // 1. Reverse previous account balance & remove old mirrored records
                const oldMirrored = await Expense.findOne({ reference: cfRef });
                const oldAccId = oldMirrored?.paymentAccountId || oldTxSnapshot.paymentAccountId;
                if (oldAccId) {
                    const reverseDelta = oldTxSnapshot.type === 'OUT' ? Number(oldTxSnapshot.amount || 0) : -Number(oldTxSnapshot.amount || 0);
                    await LedgerAccount.findByIdAndUpdate(oldAccId, { $inc: { currentBalance: reverseDelta } });
                }
                await Expense.deleteMany({ reference: cfRef });
                await LedgerTransaction.deleteMany({ reference: cfRef });

                // 2. Post updated entry to Account, Ledger & Expenses/Incomes
                const numAmount = Number(responseData.amount || 0);
                const isIn = responseData.type === 'IN';
                const catLabel = responseData.category || (isIn ? 'Others Income' : 'Others Expense');
                const targetAccId = updateData.paymentAccountId || (oldAccId ? String(oldAccId) : undefined);

                if (numAmount > 0) {
                    const ledgerRes = await recordLedgerEntry({
                        accountId: targetAccId,
                        accountCode: targetAccId ? undefined : 'CASH',
                        type: isIn ? 'debit' : 'credit',
                        amount: numAmount,
                        description: `${isIn ? 'Cash In' : 'Cash Out'}: ${responseData.description} (${catLabel})`,
                        reference: cfRef,
                        date: responseData.date || new Date(),
                    });

                    await Expense.create({
                        title: responseData.description || catLabel,
                        amount: numAmount,
                        category: catLabel,
                        type: isIn ? 'income' : 'expense',
                        paymentAccountId: ledgerRes?.account?._id,
                        date: responseData.date || new Date(),
                        reference: cfRef,
                        description: `Auto-synced from Add Transaction (${isIn ? 'Cash In' : 'Cash Out'})`,
                    });
                }
            } catch (syncErr) {
                console.error('Failed to re-sync updated cashflow to Ledger/Expense:', syncErr);
            }
        }

        return NextResponse.json({ success: true, data: responseData });
    } catch (error: any) {
        console.error('Error updating cashflow:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    } finally {
        await session.endSession();
    }
}

export async function DELETE(req: NextRequest) {
    const session = await (await connectDB()).startSession();
    try {
        let deletedTx: any = null;
        await session.withTransaction(async () => {
            const { searchParams } = new URL(req.url);
            const id = searchParams.get('id');

            if (!id) throw new Error('ID is required');

            const transaction = await Cashflow.findById(id).session(session);
            if (!transaction) throw new Error('Transaction not found');
            deletedTx = transaction;

            // --- Sync Deletion: Remove corresponding Cost/Income using cashflowId ---
            await Cost.deleteMany({ cashflowId: transaction._id }, { session });
            await Income.deleteMany({ cashflowId: transaction._id }, { session });

            await Cashflow.findByIdAndDelete(id, { session });
        });

        // Reverse Ledger Account balance & remove mirrored Expense/LedgerTransaction
        if (deletedTx) {
            try {
                const Expense = (await import('@/models/Expense')).default;
                const LedgerAccount = (await import('@/models/LedgerAccount')).default;
                const LedgerTransaction = (await import('@/models/LedgerTransaction')).default;
                const cfRef = `CF-${String(deletedTx._id)}`;
                const mirrored = await Expense.findOne({ reference: cfRef });
                const accId = mirrored?.paymentAccountId || deletedTx.paymentAccountId;
                if (accId) {
                    const reverseDelta = deletedTx.type === 'OUT' ? Number(deletedTx.amount || 0) : -Number(deletedTx.amount || 0);
                    await LedgerAccount.findByIdAndUpdate(accId, { $inc: { currentBalance: reverseDelta } });
                }
                await Expense.deleteMany({ reference: cfRef });
                await LedgerTransaction.deleteMany({ reference: cfRef });
            } catch (revErr) {
                console.error('Failed to reverse cashflow ledger/expense on delete:', revErr);
            }
        }

        return NextResponse.json({ success: true, message: 'Transaction and linked records deleted' });
    } catch (error: any) {
        console.error('Error deleting cashflow:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    } finally {
        await session.endSession();
    }
}
