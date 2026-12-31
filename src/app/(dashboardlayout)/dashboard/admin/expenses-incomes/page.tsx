"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Wallet,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Tags,
  Loader2,
  BookOpen,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AccountOption {
  _id: string;
  name: string;
  code: string;
  category: string;
  currentBalance: number;
  currency?: string;
}

interface CategoryOption {
  _id: string;
  name: string;
  type: "expense" | "income";
}

interface ExpenseEntry {
  _id: string;
  title: string;
  amount: number;
  category: string;
  type: "expense" | "income";
  paymentAccountId?: AccountOption | null;
  date: string;
  description?: string;
  reference?: string;
}

function ExpensesIncomesContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [entries, setEntries] = useState<ExpenseEntry[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    type: "expense" as "expense" | "income",
    title: "",
    amount: "",
    category: "",
    paymentAccountId: "",
    date: new Date().toISOString().slice(0, 10),
    reference: "",
    description: "",
  });

  const loadMeta = useCallback(async () => {
    try {
      const [accRes, catRes] = await Promise.all([
        fetch("/api/admin/accounts"),
        fetch("/api/admin/expenses-incomes/categories"),
      ]);
      if (accRes.ok) {
        const accData = await accRes.json();
        const rawList: AccountOption[] = Array.isArray(accData) ? accData : accData.accounts || [];
        const usable = rawList.filter((a) => !["AR", "AP"].includes((a.code || "").toUpperCase()));
        setAccounts(usable);
      }
      if (catRes.ok) {
        const catData = await catRes.json();
        setCategories(catData.categories || []);
      }
    } catch {
      // silent
    }
  }, []);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/expenses-incomes?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load entries");
      const data = await res.json();
      setEntries(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load expenses & incomes");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, categoryFilter, fromDate, toDate, search]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    fetchEntries();
  }, [typeFilter, categoryFilter, fromDate, toDate]);

  const openNewModal = useCallback(
    (defaultType: "expense" | "income" = "expense") => {
      const defaultAcc = accounts.find((a) => a.code === "CASH") || accounts[0];
      const matchingCats = categories.filter((c) => c.type === defaultType);
      setForm({
        type: defaultType,
        title: "",
        amount: "",
        category: matchingCats[0]?.name || "",
        paymentAccountId: defaultAcc?._id || "",
        date: new Date().toISOString().slice(0, 10),
        reference: "",
        description: "",
      });
      setModalOpen(true);
    },
    [accounts, categories]
  );

  // Auto-open modal when navigated via ?action=new
  useEffect(() => {
    if (searchParams.get("action") === "new" && accounts.length > 0 && categories.length > 0) {
      openNewModal("expense");
      router.replace("/dashboard/admin/expenses-incomes", { scroll: false });
    }
  }, [searchParams, accounts.length, categories.length, openNewModal, router]);

  const filteredCategoriesForForm = useMemo(
    () => categories.filter((c) => c.type === form.type),
    [categories, form.type]
  );

  const totals = useMemo(() => {
    const totalIncome = entries
      .filter((e) => e.type === "income")
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const totalExpense = entries
      .filter((e) => e.type === "expense")
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
    };
  }, [entries]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(form.amount);
    if (!form.title.trim()) {
      toast.error("Please enter a title");
      return;
    }
    if (!numAmt || numAmt <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }
    if (!form.category) {
      toast.error("Please select a category");
      return;
    }
    if (!form.paymentAccountId) {
      toast.error("Please select an account");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/expenses-incomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: numAmt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Failed to save transaction");
        return;
      }
      toast.success(
        `${form.type === "income" ? "Income" : "Expense"} recorded & synced to Account Ledger!`
      );
      setModalOpen(false);
      await Promise.all([fetchEntries(), loadMeta()]);
    } catch {
      toast.error("Network error while saving");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: ExpenseEntry) => {
    const confirm = await Swal.fire({
      title: "Delete Transaction?",
      text: `This will remove "${entry.title}" (৳${Number(entry.amount).toLocaleString()}) and reverse the linked account balance.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, Delete & Reverse",
      confirmButtonColor: "#dc2626",
    });

    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/expenses-incomes/${entry._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Failed to delete");
        return;
      }
      toast.success("Transaction deleted & ledger balance reversed");
      await Promise.all([fetchEntries(), loadMeta()]);
    } catch {
      toast.error("Network error");
    }
  };

  return (
    <div className="flex-1 space-y-5 p-4 md:p-6 max-w-7xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2 text-foreground">
            <Wallet className="h-6 w-6 text-primary" />
            Expenses & Incomes
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground">
            Every entry automatically updates your selected Account balance and posts to the Accounts Ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/admin/ledger">
            <Button size="sm" variant="outline">
              <BookOpen className="h-4 w-4 mr-1.5" />
              Accounts Ledger
            </Button>
          </Link>
          <Link href="/dashboard/admin/expenses-incomes/categories">
            <Button size="sm" variant="outline">
              <Tags className="h-4 w-4 mr-1.5" />
              Categories
            </Button>
          </Link>
          <Button size="sm" variant="outline" onClick={fetchEntries}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={() => openNewModal("expense")}>
            <Plus className="h-4 w-4 mr-1" />
            Add New Entry
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wider">
              Total Income
            </CardDescription>
            <ArrowUpCircle className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              ৳{totals.totalIncome.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {entries.filter((e) => e.type === "income").length} income entries
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wider">
              Total Expense
            </CardDescription>
            <ArrowDownCircle className="h-5 w-5 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              ৳{totals.totalExpense.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {entries.filter((e) => e.type === "expense").length} expense entries
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription className="text-xs font-medium uppercase tracking-wider">
              Net Cashflow
            </CardDescription>
            <Wallet className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                totals.netBalance >= 0 ? "text-primary" : "text-destructive"
              }`}
            >
              {totals.netBalance >= 0 ? "+" : "-"}৳{Math.abs(totals.netBalance).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Total {entries.length} recorded transactions
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-border bg-card">
        <CardContent className="p-4 flex flex-wrap items-end gap-3">
          <div className="flex gap-1.5">
            {(["all", "income", "expense"] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={typeFilter === t ? "default" : "outline"}
                onClick={() => setTypeFilter(t)}
                className="text-xs capitalize"
              >
                {t}
              </Button>
            ))}
          </div>

          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c.name}>
                {c.name} ({c.type})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              className="h-9 text-xs w-36"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              className="h-9 text-xs w-36"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>

          <div className="flex gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                className="pl-8 h-9 text-xs"
                placeholder="Search title, category, reference..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchEntries()}
              />
            </div>
            <Button size="sm" variant="secondary" onClick={fetchEntries}>
              Search
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Transactions List */}
      <Card className="border-border bg-card">
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted-foreground">
              No expense or income entries found. Click &quot;Add New Entry&quot; to record one.
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-border">
                {entries.map((item) => (
                  <div key={item._id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant={item.type === "income" ? "default" : "destructive"}
                            className="text-[10px] uppercase"
                          >
                            {item.type}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(item.date).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="font-semibold text-sm text-foreground mt-1">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.category}
                          {item.paymentAccountId ? ` • ${item.paymentAccountId.name}` : ""}
                        </p>
                        {item.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div
                          className={`font-bold text-sm ${
                            item.type === "income" ? "text-primary" : "text-destructive"
                          }`}
                        >
                          {item.type === "income" ? "+" : "-"}৳{Number(item.amount).toLocaleString()}
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => handleDelete(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Title & Notes</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((item) => (
                      <TableRow key={item._id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {new Date(item.date).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.type === "income" ? "default" : "destructive"}
                            className="text-[10px] uppercase"
                          >
                            {item.type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm text-foreground">{item.title}</div>
                          {(item.description || item.reference) && (
                            <div className="text-xs text-muted-foreground">
                              {item.reference ? `[${item.reference}] ` : ""}
                              {item.description || ""}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="secondary">{item.category}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {item.paymentAccountId ? (
                            <div>
                              <span className="font-medium text-foreground">
                                {item.paymentAccountId.name}
                              </span>
                              <span className="text-muted-foreground block text-[11px]">
                                {item.paymentAccountId.category}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell
                          className={`text-right font-bold whitespace-nowrap ${
                            item.type === "income" ? "text-primary" : "text-destructive"
                          }`}
                        >
                          {item.type === "income" ? "+" : "-"}৳{Number(item.amount).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            onClick={() => handleDelete(item)}
                            title="Delete & Reverse Account Balance"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add New Entry Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-primary" />
              Add New Transaction
            </DialogTitle>
            <DialogDescription className="text-xs">
              Updates the selected Account balance and automatically posts a Ledger entry.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {/* Expense vs Income Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={form.type === "expense" ? "destructive" : "outline"}
                onClick={() => {
                  const firstExpCat = categories.find((c) => c.type === "expense")?.name || "";
                  setForm({ ...form, type: "expense", category: firstExpCat });
                }}
                className="w-full"
              >
                <ArrowDownCircle className="h-4 w-4 mr-1.5" />
                Expense (Cash Out)
              </Button>
              <Button
                type="button"
                variant={form.type === "income" ? "default" : "outline"}
                onClick={() => {
                  const firstIncCat = categories.find((c) => c.type === "income")?.name || "";
                  setForm({ ...form, type: "income", category: firstIncCat });
                }}
                className="w-full"
              >
                <ArrowUpCircle className="h-4 w-4 mr-1.5" />
                Income (Cash In)
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium">Title *</label>
                <Input
                  placeholder={
                    form.type === "expense"
                      ? "e.g. AWS Server Bill / Facebook Ads"
                      : "e.g. Website Maintenance Fee"
                  }
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Amount (৳) *</label>
                <Input
                  type="number"
                  min={1}
                  step="any"
                  placeholder="0"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Date *</label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Category *</label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  required
                >
                  <option value="">Select category...</option>
                  {filteredCategoriesForForm.map((c) => (
                    <option key={c._id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">
                  {form.type === "expense" ? "Pay From Account *" : "Receive Into Account *"}
                </label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  value={form.paymentAccountId}
                  onChange={(e) => setForm({ ...form, paymentAccountId: e.target.value })}
                  required
                >
                  <option value="">Select account...</option>
                  {accounts.map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.name} ({acc.category}) — Bal: ৳{Math.round(acc.currentBalance || 0).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium">Reference / Invoice # (Optional)</label>
                <Input
                  placeholder="e.g. INV-1024, bKash TrxID"
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium">Notes / Description (Optional)</label>
                <textarea
                  rows={3}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
                  placeholder="Additional details about this transaction..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Save Transaction
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ExpensesIncomesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      }
    >
      <ExpensesIncomesContent />
    </Suspense>
  );
}
