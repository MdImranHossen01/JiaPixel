import React, { useState, useRef, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { COST_CATEGORIES, INCOME_SOURCES } from '@/constants/financials';

interface AccountOption {
    _id: string;
    name: string;
    code: string;
    category: string;
    currentBalance: number;
}

interface QuickTransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const formatLocalDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export const QuickTransactionModal: React.FC<QuickTransactionModalProps> = ({ isOpen, onClose }) => {
    const [loading, setLoading] = useState(false);
    const [accounts, setAccounts] = useState<AccountOption[]>([]);
    const [expenseCategories, setExpenseCategories] = useState<string[]>(COST_CATEGORIES);
    const [incomeCategories, setIncomeCategories] = useState<string[]>(INCOME_SOURCES);
    const [formData, setFormData] = useState({
        date: formatLocalDate(new Date()),
        type: 'OUT' as 'IN' | 'OUT',
        paymentAccountId: '',
        amount: '',
        category: '',
        description: ''
    });

    useEffect(() => {
        if (!isOpen) return;
        fetch('/api/admin/accounts', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : []))
            .then((data) => {
                const raw: AccountOption[] = Array.isArray(data) ? data : data.accounts || [];
                const usable = raw.filter((a) => !['AR', 'AP'].includes((a.code || '').toUpperCase()));
                setAccounts(usable);
                const cashPositive = usable.find((a) => (a.code === 'CASH' || a.category === 'Cash') && Number(a.currentBalance || 0) > 0);
                const firstPositive = usable.find((a) => Number(a.currentBalance || 0) > 0);
                const fallbackCash = usable.find((a) => a.code === 'CASH' || a.category === 'Cash') || usable[0];
                setFormData((prev) => {
                    const current = usable.find((a) => a._id === prev.paymentAccountId);
                    if (prev.type === 'OUT') {
                        if (current && Number(current.currentBalance || 0) > 0) return prev;
                        return { ...prev, paymentAccountId: (cashPositive || firstPositive)?._id || '' };
                    }
                    return { ...prev, paymentAccountId: prev.paymentAccountId || fallbackCash?._id || '' };
                });
            })
            .catch(() => {});

        fetch('/api/admin/expenses-incomes/categories')
            .then((r) => (r.ok ? r.json() : { categories: [] }))
            .then((data) => {
                const cats = Array.isArray(data.categories) ? data.categories : [];
                if (cats.length > 0) {
                    const exp = Array.from(new Set([...COST_CATEGORIES, ...cats.filter((c: any) => c.type === 'expense').map((c: any) => c.name)]))
                        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
                    const inc = Array.from(new Set([...INCOME_SOURCES, ...cats.filter((c: any) => c.type === 'income').map((c: any) => c.name)]))
                        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
                    setExpenseCategories(exp);
                    setIncomeCategories(inc);
                }
            })
            .catch(() => {});
    }, [isOpen]);

    // Refs for navigation
    const amountRef = useRef<HTMLInputElement>(null);
    const categoryRef = useRef<HTMLSelectElement>(null);
    const descriptionRef = useRef<HTMLInputElement>(null);
    const submitBtnRef = useRef<HTMLButtonElement>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (formData.type === 'OUT') {
            const selectedAcc = accounts.find((a) => a._id === formData.paymentAccountId);
            const amt = parseFloat(formData.amount || '0');
            if (!selectedAcc || Number(selectedAcc.currentBalance || 0) <= 0) {
                alert('Cannot record Cash Out from an account with zero or negative balance.');
                return;
            }
            if (amt > Number(selectedAcc.currentBalance || 0)) {
                alert(`Insufficient balance in ${selectedAcc.name}. Available: ৳${Math.round(selectedAcc.currentBalance || 0).toLocaleString()}`);
                return;
            }
        }
        setLoading(true);

        try {
            const res = await fetch('/api/cashflow', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    amount: parseFloat(formData.amount)
                })
            });

            const data = await res.json();
            if (data.success) {
                alert('Transaction added successfully!');
                const cashAcc = accounts.find((a) => a.code === 'CASH' || a.category === 'Cash') || accounts[0];
                setFormData({
                    date: formatLocalDate(new Date()),
                    type: 'OUT',
                    paymentAccountId: cashAcc?._id || formData.paymentAccountId,
                    amount: '',
                    category: '',
                    description: ''
                });
                // onClose(); // Keep modal open

                // Focus amount for next entry
                setTimeout(() => {
                    amountRef.current?.focus();
                }, 0);
            } else {
                alert('Failed to add transaction: ' + data.error);
            }
        } catch (error) {
            console.error('Error adding transaction:', error);
            alert('An error occurred.');
        } finally {
            setLoading(false);
        }
    };

    const handleAmountKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            categoryRef.current?.focus();
        }
    };

    const handleCategoryKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            descriptionRef.current?.focus();
        }
    };

    const handleDescriptionKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            // Trigger submit
            submitBtnRef.current?.click();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="flex justify-between items-center p-4 border-b bg-gray-50">
                    <h3 className="font-semibold text-gray-800">Add Transaction</h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700 hover:bg-gray-200 rounded-full p-1 transition">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-4 space-y-4">
                    {/* Date */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                        <input
                            type="date"
                            value={formData.date}
                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                            className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                            required
                        />
                    </div>

                    {/* Type Toggle */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                        <div className="flex gap-4 items-center">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="radio"
                                    name="type"
                                    checked={formData.type === 'IN'}
                                    onChange={() => setFormData({ ...formData, type: 'IN' })}
                                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
                                />
                                <span className={`text-sm font-medium ${formData.type === 'IN' ? 'text-emerald-700' : 'text-gray-600'}`}>Cash In</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="radio"
                                    name="type"
                                    checked={formData.type === 'OUT'}
                                    onChange={() => setFormData({ ...formData, type: 'OUT' })}
                                    className="w-4 h-4 text-rose-600 focus:ring-rose-500"
                                />
                                <span className={`text-sm font-medium ${formData.type === 'OUT' ? 'text-rose-700' : 'text-gray-600'}`}>Cash Out</span>
                            </label>
                        </div>
                    </div>

                    {/* Account Select (Default: Cash) */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Account</label>
                        <select
                            value={formData.paymentAccountId}
                            onChange={(e) => setFormData({ ...formData, paymentAccountId: e.target.value })}
                            className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
                        >
                            {accounts.length === 0 ? (
                                <option value="">Cash in Hand (Cash)</option>
                            ) : (
                                <>
                                    {formData.type === 'OUT' && !accounts.some((a) => a._id === formData.paymentAccountId && Number(a.currentBalance || 0) > 0) && (
                                        <option value="">Select account with balance...</option>
                                    )}
                                    {accounts.map((acc) => {
                                        const isInsufficient = formData.type === 'OUT' && Number(acc.currentBalance || 0) <= 0;
                                        return (
                                            <option
                                                key={acc._id}
                                                value={acc._id}
                                                disabled={isInsufficient}
                                                className={isInsufficient ? 'text-gray-400 bg-gray-100' : ''}
                                            >
                                                {acc.name} ({acc.category}) — ৳{Math.round(acc.currentBalance || 0).toLocaleString()}{isInsufficient ? ' (No Balance)' : ''}
                                            </option>
                                        );
                                    })}
                                </>
                            )}
                        </select>
                    </div>

                    {/* Amount */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
                        <input
                            ref={amountRef}
                            type="number"
                            value={formData.amount}
                            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                            onKeyDown={handleAmountKeyDown}
                            placeholder="0.00"
                            className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                            required
                            min="0"
                            step="0.01"
                            autoFocus
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Category (Optional)</label>
                        {formData.type === 'OUT' ? (
                            <select
                                ref={categoryRef}
                                value={formData.category}
                                onChange={(e) => {
                                    const newCategory = e.target.value;
                                    setFormData(prev => ({
                                        ...prev,
                                        category: newCategory,
                                        description: newCategory // Auto-fill description
                                    }));
                                }}
                                onKeyDown={handleCategoryKeyDown}
                                className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
                            >
                                <option value="">Select Category</option>
                                {expenseCategories.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        ) : (
                            <select
                                ref={categoryRef}
                                value={formData.category}
                                onChange={(e) => {
                                    const newCategory = e.target.value;
                                    setFormData(prev => ({
                                        ...prev,
                                        category: newCategory,
                                        description: newCategory // Auto-fill description
                                    }));
                                }}
                                onKeyDown={handleCategoryKeyDown}
                                className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
                            >
                                <option value="">Select Source</option>
                                {incomeCategories.map(src => (
                                    <option key={src} value={src}>{src}</option>
                                ))}
                            </select>
                        )}
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                        <input
                            ref={descriptionRef}
                            type="text"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            onKeyDown={handleDescriptionKeyDown}
                            placeholder="For what?"
                            className="w-full border border-gray-300 p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                            required
                        />
                    </div>

                    {/* Submit Button */}
                    <button
                        ref={submitBtnRef}
                        type="submit"
                        disabled={loading}
                        className={`w-full py-2.5 px-4 text-white rounded-lg font-medium transition shadow-sm flex justify-center items-center gap-2
                            ${formData.type === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}
                            disabled:opacity-70 disabled:cursor-not-allowed`}
                    >
                        {loading && <Loader2 size={16} className="animate-spin" />}
                        {loading ? 'Saving...' : (formData.type === 'IN' ? 'Add Cash In' : 'Add Cash Out')}
                    </button>
                </form>
            </div >
        </div >
    );
};
