"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  HandCoins,
  Plus,
  RefreshCw,
  Loader2,
  Search,
  CreditCard,
  History,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Phone,
  X,
  MoreVertical,
} from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const fmt = (n: number) => `৳${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
const fmtDate = (d?: string | Date, withTime = false) => {
  if (!d) return "-";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "-";
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: true } : {}),
  });
};

export default function AdminLoansPage() {
  const [loans, setLoans] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalPayableDue: 0,
    totalReceivableDue: 0,
    totalSettled: 0,
    activeCount: 0,
  });
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [directionFilter, setDirectionFilter] = useState<"all" | "payable" | "receivable">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "Active" | "Paid">("all");
  const [searchTerm, setSearchTerm] = useState("");

  // New Record Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    direction: "payable" as "payable" | "receivable",
    partyName: "",
    phone: "",
    amount: "",
    accountId: "",
    affectAccount: true,
    date: new Date().toISOString().split("T")[0],
    expectedDate: "",
    note: "",
  });

  // Repay / Collect Modal
  const [settleLoan, setSettleLoan] = useState<any>(null);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settling, setSettling] = useState(false);
  const [settleForm, setSettleForm] = useState({
    amount: "",
    paymentAccountId: "",
    date: new Date().toISOString().split("T")[0],
    note: "",
  });

  // History Modal
  const [historyLoan, setHistoryLoan] = useState<any>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const liquidAccounts = useMemo(
    () => accounts.filter((a) => ["Cash", "Bank", "MFS"].includes(a.category)),
    [accounts]
  );

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [loansRes, accRes] = await Promise.all([
        fetch("/api/admin/loans", { cache: "no-store" }),
        fetch("/api/admin/accounts", { cache: "no-store" }),
      ]);
      if (loansRes.ok) {
        const json = await loansRes.json();
        setLoans(json.loans || []);
        setSummary(
          json.summary || {
            totalPayableDue: 0,
            totalReceivableDue: 0,
            totalSettled: 0,
            activeCount: 0,
          }
        );
      }
      if (accRes.ok) {
        const accJson = await accRes.json();
        const list = accJson.accounts || [];
        setAccounts(list);
        const defaultCash = list.find((a: any) => a.code === "CASH") || list.find((a: any) => ["Cash", "Bank", "MFS"].includes(a.category));
        if (defaultCash) {
          setForm((prev) => (prev.accountId ? prev : { ...prev, accountId: defaultCash._id }));
        }
      }
    } catch {
      toast.error("Failed to load loans & dues");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const filteredLoans = useMemo(() => {
    return loans.filter((l) => {
      if (directionFilter !== "all" && l.direction !== directionFilter) return false;
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const match =
          (l.partyName || "").toLowerCase().includes(q) ||
          (l.loanId || "").toLowerCase().includes(q) ||
          (l.phone || "").toLowerCase().includes(q) ||
          (l.note || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [loans, directionFilter, statusFilter, searchTerm]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(form.amount);
    if (!form.partyName.trim() || !numAmount || numAmount <= 0) {
      toast.error("Please enter party name and a valid amount");
      return;
    }
    if (form.affectAccount && !form.accountId) {
      toast.error("Please select a Cash/Bank/MFS account");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/admin/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: numAmount,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to save record");
        return;
      }
      toast.success(json.message || "Saved successfully");
      setCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        partyName: "",
        phone: "",
        amount: "",
        expectedDate: "",
        note: "",
      }));
      fetchAll();
    } catch {
      toast.error("Error saving record");
    } finally {
      setCreating(false);
    }
  };

  const openSettleModal = (loan: any) => {
    setSettleLoan(loan);
    const preferredAcc =
      loan.direction === "payable"
        ? liquidAccounts.find((a) => Number(a.currentBalance || 0) >= Number(loan.dueAmount || 0)) ||
          liquidAccounts.find((a) => Number(a.currentBalance || 0) > 0)
        : liquidAccounts.find((a) => a.code === "CASH") || liquidAccounts[0];

    setSettleForm({
      amount: String(Math.round(Number(loan.dueAmount || 0))),
      paymentAccountId: preferredAcc?._id || "",
      date: new Date().toISOString().split("T")[0],
      note: "",
    });
    setSettleOpen(true);
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleLoan) return;
    const numAmt = Number(settleForm.amount);
    if (!numAmt || numAmt <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    if (!settleForm.paymentAccountId) {
      toast.error("Please select an account");
      return;
    }
    setSettling(true);
    try {
      const res = await fetch("/api/admin/loans/repay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loanId: settleLoan._id,
          amount: numAmt,
          paymentAccountId: settleForm.paymentAccountId,
          date: settleForm.date,
          note: settleForm.note,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to record transaction");
        return;
      }
      toast.success(json.message || "Updated successfully");
      setSettleOpen(false);
      setSettleLoan(null);
      fetchAll();
    } catch {
      toast.error("Error recording settlement");
    } finally {
      setSettling(false);
    }
  };

  const handleDelete = async (loan: any) => {
    const result = await Swal.fire({
      title: `Delete "${loan.partyName}"?`,
      html: `<div class="text-xs text-left space-y-1.5">
        <p class="font-bold text-rose-600">Ledger Reversal Warning</p>
        <p>Deleting <b>${loan.loanId}</b> (${fmt(loan.amount)}) will permanently reverse all linked <b>AP/AR</b> and <b>Cash/Bank/MFS</b> ledger entries.</p>
      </div>`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "Yes, Delete & Reverse",
    });
    if (!result.isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/loans/${loan._id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to delete");
        return;
      }
      toast.success("Deleted & ledger reversed");
      fetchAll();
    } catch {
      toast.error("Failed to delete record");
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight flex items-center gap-2 truncate">
          <HandCoins className="h-5 w-5 sm:h-6 sm:w-6 text-primary shrink-0" />
          <span className="truncate">Loans &amp; Personal Dues</span>
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="font-bold shadow-sm"
          >
            <Plus className="h-4 w-4 mr-1" />
            <span>Add Entry</span>
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={fetchAll}
            disabled={loading}
            className="h-9 w-9"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-rose-50 via-pink-50/50 to-white dark:from-rose-950/40 dark:to-slate-950 p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
            Payable Due (AP)
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {fmt(summary.totalPayableDue)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-amber-50 via-orange-50/50 to-white dark:from-amber-950/40 dark:to-slate-950 p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Personal Receivable (AR)
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {fmt(summary.totalReceivableDue)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/50 to-white dark:from-emerald-950/40 dark:to-slate-950 p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Total Settled
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {fmt(summary.totalSettled)}
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 via-blue-50/50 to-white dark:from-indigo-950/40 dark:to-slate-950 p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            Active Entries
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
            {summary.activeCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-muted/60 p-1 border border-border">
            {(
              [
                { key: "all", label: "All" },
                { key: "payable", label: "Payable (AP)" },
                { key: "receivable", label: "Receivable (AR)" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setDirectionFilter(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  directionFilter === t.key
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-muted/60 p-1 border border-border">
            {(["all", "Active", "Paid"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === st
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {st === "all" ? "All Status" : st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex-1 md:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search person, ref, note..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-8 h-9 text-xs bg-card"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : filteredLoans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-14 text-center">
          <HandCoins className="h-10 w-10 text-muted-foreground/50 mx-auto mb-2" />
          <p className="text-sm font-semibold text-foreground">No records found</p>
          <p className="text-xs text-muted-foreground mt-1">
            Click &quot;Add Entry&quot; to record a Personal Receivable (AR) or Payable / Loan (AP).
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="md:hidden space-y-2.5">
            {filteredLoans.map((loan) => {
              const isPayable = loan.direction === "payable";
              return (
                <div
                  key={loan._id}
                  className="rounded-2xl border border-border bg-card p-3.5 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold ${
                            isPayable
                              ? "border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                              : "border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                          }`}
                        >
                          {isPayable ? "Payable (AP)" : "Receivable (AR)"}
                        </Badge>
                        <Badge
                          variant={loan.status === "Paid" ? "secondary" : "default"}
                          className="text-[10px]"
                        >
                          {loan.status}
                        </Badge>
                      </div>
                      <h3 className="text-sm font-bold text-foreground mt-1.5 truncate">
                        {loan.partyName}
                      </h3>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {loan.loanId} • {fmtDate(loan.date)}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        {loan.status !== "Paid" && (
                          <DropdownMenuItem onClick={() => openSettleModal(loan)}>
                            <CreditCard className="h-4 w-4 mr-2 text-primary" />
                            <span>{isPayable ? "Repay Now" : "Collect Now"}</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => {
                            setHistoryLoan(loan);
                            setHistoryOpen(true);
                          }}
                        >
                          <History className="h-4 w-4 mr-2 text-muted-foreground" />
                          <span>Payment History ({loan.payments?.length || 0})</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => handleDelete(loan)}
                          className="text-rose-600 focus:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          <span>Delete &amp; Reverse</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-muted/40 p-2">
                      <p className="text-[10px] text-muted-foreground">Total</p>
                      <p className="text-xs font-bold text-foreground">{fmt(loan.amount)}</p>
                    </div>
                    <div className="rounded-lg bg-emerald-500/10 p-2">
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        {isPayable ? "Paid" : "Collected"}
                      </p>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {fmt(loan.paidAmount)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-rose-500/10 p-2">
                      <p className="text-[10px] text-rose-700 dark:text-rose-400">Due</p>
                      <p className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                        {fmt(loan.dueAmount)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 text-muted-foreground border-b uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Party / Ref</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Settled</th>
                    <th className="py-3 px-4 text-right">Due</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredLoans.map((loan) => {
                    const isPayable = loan.direction === "payable";
                    return (
                      <tr key={loan._id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold gap-1 ${
                              isPayable
                                ? "border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                                : "border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {isPayable ? (
                              <ArrowDownLeft className="h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" />
                            )}
                            {isPayable ? "Payable (AP)" : "Receivable (AR)"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-foreground">{loan.partyName}</div>
                          <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                            <span className="font-mono">{loan.loanId}</span>
                            {loan.phone && (
                              <span className="inline-flex items-center gap-0.5">
                                <Phone className="h-2.5 w-2.5" />
                                {loan.phone}
                              </span>
                            )}
                          </div>
                          {loan.note && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                              {loan.note}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                          <div>{fmtDate(loan.date)}</div>
                          {loan.expectedDate && (
                            <div className="text-[10px] text-amber-600">
                              Due: {fmtDate(loan.expectedDate)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold">{fmt(loan.amount)}</td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600">
                          {fmt(loan.paidAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-rose-600">
                          {fmt(loan.dueAmount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={loan.status === "Paid" ? "secondary" : "default"}
                            className="text-[10px] gap-1"
                          >
                            {loan.status === "Paid" ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {loan.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              {loan.status !== "Paid" && (
                                <DropdownMenuItem onClick={() => openSettleModal(loan)}>
                                  <CreditCard className="h-4 w-4 mr-2 text-primary" />
                                  <span>{isPayable ? "Repay" : "Collect"}</span>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() => {
                                  setHistoryLoan(loan);
                                  setHistoryOpen(true);
                                }}
                              >
                                <History className="h-4 w-4 mr-2 text-muted-foreground" />
                                <span>Payment History</span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleDelete(loan)}
                                className="text-rose-600 focus:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                <span>Delete &amp; Reverse</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Create Loan / Personal Due Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HandCoins className="h-5 w-5 text-primary" />
              Record Loan / Personal Due
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            {/* Direction Switch */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, direction: "payable" }))}
                className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  form.direction === "payable"
                    ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                Payable / Loan Taken (AP)
              </button>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, direction: "receivable" }))}
                className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  form.direction === "receivable"
                    ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                Receivable / Loan Given (AR)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Person / Party Name *</Label>
                <Input
                  required
                  placeholder={form.direction === "payable" ? "e.g. Loan Ammu" : "e.g. Ikbar / Mim"}
                  value={form.partyName}
                  onChange={(e) => setForm((p) => ({ ...p, partyName: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Phone (Optional)</Label>
                <Input
                  placeholder="01XXXXXXXXX"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Amount (৳) *</Label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  required
                  placeholder="Enter amount"
                  value={form.amount}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Date *</Label>
                <Input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.affectAccount}
                  onChange={(e) => setForm((p) => ({ ...p, affectAccount: e.target.checked }))}
                  className="rounded border-border"
                />
                <span>
                  {form.direction === "payable"
                    ? "Deposit received money into Cash/Bank/MFS account"
                    : "Deduct lent money from Cash/Bank/MFS account"}
                </span>
              </label>

              {form.affectAccount && (
                <div className="space-y-1 pt-1">
                  <Label className="text-[11px] font-semibold text-muted-foreground">
                    {form.direction === "payable" ? "Receiving Account *" : "Pay From Account *"}
                  </Label>
                  <select
                    required
                    value={form.accountId}
                    onChange={(e) => setForm((p) => ({ ...p, accountId: e.target.value }))}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">Select Account...</option>
                    {liquidAccounts.map((acc) => {
                      const bal = Number(acc.currentBalance || 0);
                      const disabled = form.direction === "receivable" && bal <= 0;
                      return (
                        <option key={acc._id} value={acc._id} disabled={disabled}>
                          {acc.name} ({acc.category}) — ৳{Math.round(bal).toLocaleString()}
                          {disabled ? " (Insufficient)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Expected Return Date</Label>
                <Input
                  type="date"
                  value={form.expectedDate}
                  onChange={(e) => setForm((p) => ({ ...p, expectedDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Note (Optional)</Label>
                <Input
                  placeholder="Short note..."
                  value={form.note}
                  onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating} className="font-bold">
                {creating && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Save Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Repay / Collect Modal */}
      <Dialog open={settleOpen} onOpenChange={setSettleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {settleLoan?.direction === "payable"
                ? `Repay Payable — ${settleLoan?.partyName}`
                : `Collect Receivable — ${settleLoan?.partyName}`}
            </DialogTitle>
          </DialogHeader>
          {settleLoan && (
            <form onSubmit={handleSettle} className="space-y-4">
              <div className="rounded-xl bg-muted/40 border border-border p-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground font-medium">Outstanding Due:</span>
                <span className="text-base font-extrabold text-rose-600">
                  {fmt(settleLoan.dueAmount)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Amount (৳) *</Label>
                  <Input
                    type="number"
                    min="1"
                    max={settleLoan.dueAmount}
                    step="any"
                    required
                    placeholder="Enter amount"
                    value={settleForm.amount}
                    onChange={(e) => setSettleForm((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Date *</Label>
                  <Input
                    type="date"
                    required
                    value={settleForm.date}
                    onChange={(e) => setSettleForm((p) => ({ ...p, date: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  {settleLoan.direction === "payable" ? "Pay From Account *" : "Deposit To Account *"}
                </Label>
                <select
                  required
                  value={settleForm.paymentAccountId}
                  onChange={(e) =>
                    setSettleForm((p) => ({ ...p, paymentAccountId: e.target.value }))
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">Select Account...</option>
                  {liquidAccounts.map((acc) => {
                    const bal = Number(acc.currentBalance || 0);
                    const disabled = settleLoan.direction === "payable" && bal <= 0;
                    return (
                      <option key={acc._id} value={acc._id} disabled={disabled}>
                        {acc.name} ({acc.category}) — ৳{Math.round(bal).toLocaleString()}
                        {disabled ? " (Insufficient)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Note (Optional)</Label>
                <Input
                  placeholder="Reference or note..."
                  value={settleForm.note}
                  onChange={(e) => setSettleForm((p) => ({ ...p, note: e.target.value }))}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSettleOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={settling} className="font-bold">
                  {settling && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                  {settleLoan.direction === "payable" ? "Confirm Repayment" : "Confirm Collection"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment History Modal */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Settlement History — {historyLoan?.partyName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
            {(!historyLoan?.payments || historyLoan.payments.length === 0) ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No repayments or collections recorded yet.
              </p>
            ) : (
              historyLoan.payments.map((p: any, idx: number) => (
                <div
                  key={p._id || idx}
                  className="rounded-xl border border-border bg-muted/20 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-foreground">{p.accountName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {fmtDate(p.date, true)}
                    </p>
                    {p.note && <p className="text-[11px] text-muted-foreground mt-0.5">{p.note}</p>}
                  </div>
                  <span className="font-extrabold text-emerald-600 text-sm">
                    {fmt(p.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
