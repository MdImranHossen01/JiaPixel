"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Loader2,
  Plus,
  RefreshCw,
  Landmark,
  Wallet,
  Smartphone,
  CreditCard,
  MoreHorizontal,
  ArrowUpCircle,
  ArrowDownCircle,
  ArrowLeftRight,
  Edit,
  History,
  BookOpen,
  Trash2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";

const ACCOUNT_CURRENCIES = [
  { code: "BDT", label: "BDT (৳)", symbol: "৳" },
  { code: "USD", label: "USD ($)", symbol: "$" },
  { code: "GBP", label: "GBP (£)", symbol: "£" },
  { code: "EUR", label: "EUR (€)", symbol: "€" },
  { code: "CAD", label: "CAD (C$)", symbol: "C$" },
  { code: "AUD", label: "AUD (A$)", symbol: "A$" },
] as const;

type AccountCurrency = (typeof ACCOUNT_CURRENCIES)[number]["code"];

const getCurrencySymbol = (code?: string) =>
  ACCOUNT_CURRENCIES.find((c) => c.code === code)?.symbol || "৳";

export default function AccountsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    liquidBalance: 0,
    bankBalance: 0,
    cashBalance: 0,
    mfsBalance: 0,
  });
  const [loading, setLoading] = useState(true);

  // Add/Edit Account Modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any>(null);
  const [accName, setAccName] = useState("");
  const [accCategory, setAccCategory] = useState<"Bank" | "MFS" | "Cash" | "Other">("Bank");
  const [accCurrency, setAccCurrency] = useState<AccountCurrency>("BDT");
  const [accOpeningBalance, setAccOpeningBalance] = useState<string>("");
  const [accNumber, setAccNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [bankAccountType, setBankAccountType] = useState<"Savings" | "Current">("Current");
  const [mfsProvider, setMfsProvider] = useState("bKash");
  const [mfsType, setMfsType] = useState<"Merchant" | "Agent" | "Personal">("Personal");
  const [accDescription, setAccDescription] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);

  // Credit / Debit Modal
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryAccount, setEntryAccount] = useState<any>(null);
  const [entryType, setEntryType] = useState<"debit" | "credit">("debit");
  const [entryAmount, setEntryAmount] = useState<string>("");
  const [entryDescription, setEntryDescription] = useState("");
  const [entryReference, setEntryReference] = useState("");
  const [savingEntry, setSavingEntry] = useState(false);

  // Transfer Modal
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [transferAmount, setTransferAmount] = useState<string>("");
  const [transferNote, setTransferNote] = useState("");
  const [savingTransfer, setSavingTransfer] = useState(false);

  // Transaction History Modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyAccount, setHistoryAccount] = useState<any>(null);
  const [historyTxs, setHistoryTxs] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState("");

  const fetchAccounts = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/accounts");
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
        if (data.summary) setSummary(data.summary);
      } else {
        toast.error("Failed to fetch accounts");
      }
    } catch {
      toast.error("Error loading accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const openAddModal = () => {
    setEditingAccount(null);
    setAccName("");
    setAccCategory("Bank");
    setAccCurrency("BDT");
    setAccOpeningBalance("");
    setAccNumber("");
    setBankName("");
    setBranchName("");
    setBankAccountType("Current");
    setMfsProvider("bKash");
    setMfsType("Personal");
    setAccDescription("");
    setAccountModalOpen(true);
  };

  const openEditModal = (acc: any) => {
    setEditingAccount(acc);
    setAccName(acc.name || "");
    setAccCategory(acc.category || "Bank");
    setAccCurrency(
      ACCOUNT_CURRENCIES.some((c) => c.code === acc.currency)
        ? (acc.currency as AccountCurrency)
        : "BDT"
    );
    setAccOpeningBalance(acc.openingBalance ? String(acc.openingBalance) : "");
    setAccNumber(acc.accountNumber || "");
    setBankName(acc.bankName || "");
    setBranchName(acc.branchName || "");
    setBankAccountType(acc.bankAccountType || "Current");
    setMfsProvider(acc.mfsProvider || "bKash");
    setMfsType(acc.mfsType || "Personal");
    setAccDescription(acc.description || "");
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      toast.error("Account name is required");
      return;
    }
    setSavingAccount(true);
    try {
      const payload = {
        name: accName,
        category: accCategory,
        currency: accCurrency,
        type: "asset",
        openingBalance: Math.max(0, Number(accOpeningBalance) || 0),
        accountNumber: accNumber,
        bankName,
        branchName,
        bankAccountType,
        mfsProvider,
        mfsType,
        description: accDescription,
      };
      const url = editingAccount
        ? `/api/admin/accounts/${editingAccount._id}`
        : "/api/admin/accounts";
      const method = editingAccount ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success(editingAccount ? "Account updated!" : "Account added!");
        setAccountModalOpen(false);
        fetchAccounts();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to save account");
      }
    } catch {
      toast.error("Error saving account");
    } finally {
      setSavingAccount(false);
    }
  };

  const openEntryModal = (acc: any, mode: "add_money" | "expense") => {
    setEntryAccount(acc);
    // For asset accounts: Add Money = debit, Expense = credit
    // For liability accounts (AP): Add = credit, Pay = debit
    const ledgerType =
      acc.type === "asset"
        ? mode === "add_money"
          ? "debit"
          : "credit"
        : mode === "add_money"
          ? "credit"
          : "debit";
    setEntryType(ledgerType);
    setEntryAmount("");
    setEntryDescription("");
    setEntryReference("");
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numEntryAmount = Number(entryAmount) || 0;
    if (!entryAccount || numEntryAmount <= 0 || !entryDescription.trim()) {
      toast.error("Amount and description are required");
      return;
    }
    setSavingEntry(true);
    try {
      const res = await fetch("/api/admin/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: entryAccount._id,
          type: entryType,
          amount: numEntryAmount,
          description: entryDescription,
          reference: entryReference,
        }),
      });
      if (res.ok) {
        toast.success("Transaction recorded!");
        setEntryModalOpen(false);
        fetchAccounts();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to record transaction");
      }
    } catch {
      toast.error("Error recording transaction");
    } finally {
      setSavingEntry(false);
    }
  };

  const openTransferModal = (fromAcc: any) => {
    setFromAccountId(fromAcc._id);
    const other = accounts.find((a) => a._id !== fromAcc._id && a.type === "asset");
    setToAccountId(other ? other._id : "");
    setTransferAmount("");
    setTransferNote("");
    setTransferModalOpen(true);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      toast.error("Select different source and destination accounts");
      return;
    }
    const numTransferAmount = Number(transferAmount) || 0;
    if (numTransferAmount <= 0) {
      toast.error("Enter a valid transfer amount");
      return;
    }
    setSavingTransfer(true);
    try {
      const res = await fetch("/api/admin/accounts/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAccountId,
          toAccountId,
          amount: numTransferAmount,
          description: transferNote,
        }),
      });
      if (res.ok) {
        toast.success("Funds transferred!");
        setTransferModalOpen(false);
        fetchAccounts();
      } else {
        const err = await res.json();
        toast.error(err.message || "Transfer failed");
      }
    } catch {
      toast.error("Error transferring funds");
    } finally {
      setSavingTransfer(false);
    }
  };

  const openHistoryModal = async (acc: any) => {
    setHistoryAccount(acc);
    setHistorySearch("");
    setHistoryTxs([]);
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/admin/ledger?accountId=${acc._id}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryTxs(data.transactions || []);
      }
    } catch {
      toast.error("Failed to load transaction history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDeleteAccount = async (acc: any) => {
    const confirm = await Swal.fire({
      title: `Delete ${acc.name}?`,
      text: "This will remove the account from your list.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, delete",
    });
    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/accounts/${acc._id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Account deleted");
        fetchAccounts();
      } else {
        const err = await res.json();
        toast.error(err.message || "Cannot delete account");
      }
    } catch {
      toast.error("Error deleting account");
    }
  };

  const getTypeBadge = (acc: any) => {
    if (acc.code === "AP") return <Badge variant="destructive">Payable</Badge>;
    if (acc.code === "AR") return <Badge className="bg-amber-600 text-white">Receivable</Badge>;
    if (acc.category === "Bank") return <Badge className="bg-slate-800 text-white">Bank</Badge>;
    if (acc.category === "Cash") return <Badge className="bg-emerald-700 text-white">Cash</Badge>;
    if (acc.category === "MFS") return <Badge className="bg-sky-600 text-white">MFS</Badge>;
    return <Badge variant="secondary">{acc.category}</Badge>;
  };

  const getAccountIcon = (acc: any) => {
    if (acc.category === "Bank") return <Landmark className="w-4 h-4 text-indigo-600" />;
    if (acc.category === "Cash") return <Wallet className="w-4 h-4 text-emerald-600" />;
    if (acc.category === "MFS") return <Smartphone className="w-4 h-4 text-sky-600" />;
    if (acc.code === "AP") return <ArrowUpCircle className="w-4 h-4 text-rose-600" />;
    return <ArrowDownCircle className="w-4 h-4 text-amber-600" />;
  };

  const filteredHistoryTxs = historyTxs.filter((tx) => {
    if (!historySearch.trim()) return true;
    const q = historySearch.toLowerCase();
    return (
      (tx.description || "").toLowerCase().includes(q) ||
      (tx.reference || "").toLowerCase().includes(q)
    );
  });

  const openGeneralTransferModal = () => {
    const liquid = accounts.filter((a) => !["AR", "AP"].includes((a.code || "").toUpperCase()));
    const fromAcc = liquid.find((a) => Number(a.currentBalance || 0) > 0) || liquid[0];
    const toAcc = liquid.find((a) => a._id !== fromAcc?._id);
    setFromAccountId(fromAcc && Number(fromAcc.currentBalance || 0) > 0 ? fromAcc._id : "");
    setToAccountId(toAcc ? toAcc._id : "");
    setTransferAmount("");
    setTransferNote("");
    setTransferModalOpen(true);
  };

  const renderAccountActions = (acc: any) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full">
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          onClick={() => openEntryModal(acc, "add_money")}
          className="cursor-pointer text-emerald-600 font-medium"
        >
          <Plus className="w-4 h-4 mr-2" />
          Credit + (Add Money)
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openEntryModal(acc, "expense")}
          className="cursor-pointer text-rose-600 font-medium"
        >
          <ArrowDownCircle className="w-4 h-4 mr-2" />
          Debit - (Expense)
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openTransferModal(acc)}
          className="cursor-pointer text-amber-600 font-medium"
        >
          <ArrowLeftRight className="w-4 h-4 mr-2" />
          Transfer Funds
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openEditModal(acc)}
          className="cursor-pointer"
        >
          <Edit className="w-4 h-4 mr-2 text-amber-600" />
          Edit Account
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openHistoryModal(acc)}
          className="cursor-pointer"
        >
          <History className="w-4 h-4 mr-2 text-indigo-600" />
          Transaction History
        </DropdownMenuItem>
        {acc.code === "AR" && (
          <DropdownMenuItem
            onClick={() => router.push("/admin/ledger/receivable")}
            className="cursor-pointer text-primary font-medium"
          >
            <ArrowDownCircle className="w-4 h-4 mr-2" />
            Personal Receivables
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => router.push(`/admin/ledger?accountId=${acc._id}`)}
          className="cursor-pointer"
        >
          <BookOpen className="w-4 h-4 mr-2" />
          View in Full Ledger
        </DropdownMenuItem>
        {!acc.isSystem && !["CASH", "AP", "AR"].includes(acc.code) && (
          <DropdownMenuItem
            onClick={() => handleDeleteAccount(acc)}
            className="cursor-pointer text-rose-600"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete Account
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const renderAccountDetails = (acc: any) => {
    if (acc.category === "Bank" && acc.bankName) {
      return (
        <div>
          <span className="font-medium text-foreground">{acc.bankName}</span>
          {acc.branchName ? ` (${acc.branchName})` : ""}
          {acc.accountNumber ? ` • ${acc.accountNumber}` : ""}
        </div>
      );
    }
    if (acc.category === "MFS" && acc.mfsProvider) {
      return (
        <div>
          <span className="font-medium text-foreground">{acc.mfsProvider}</span>
          {acc.mfsType ? ` (${acc.mfsType})` : ""}
          {acc.accountNumber ? ` • ${acc.accountNumber}` : ""}
        </div>
      );
    }
    return <span className="italic">Direct account</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl md:text-3xl font-bold tracking-tight whitespace-nowrap truncate">
            Bank, Cash &amp; MFS Accounts
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openGeneralTransferModal} className="gap-1.5">
            <ArrowLeftRight className="w-4 h-4" />
            Transfer
          </Button>
          <Button onClick={openAddModal} className="gap-1.5">
            <Plus className="w-4 h-4" />
            Add Account
          </Button>
          <Button variant="outline" size="icon" onClick={fetchAccounts} title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Liquid Balance
              </p>
              <p className="text-2xl font-extrabold mt-1">
                ৳{Number(summary.liquidBalance || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-600">
              <Landmark className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Bank Balance
              </p>
              <p className="text-2xl font-extrabold mt-1">
                ৳{Number(summary.bankBalance || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600">
              <Landmark className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Cash in Hand
              </p>
              <p className="text-2xl font-extrabold mt-1">
                ৳{Number(summary.cashBalance || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600">
              <Wallet className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Mobile Wallets
              </p>
              <p className="text-2xl font-extrabold mt-1">
                ৳{Number(summary.mfsBalance || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-600">
              <Smartphone className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Connected Accounts Table */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" />
            All Connected Accounts
          </CardTitle>
          <Badge variant="outline">{accounts.length} Accounts</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-14 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden px-[2px] py-2 space-y-2.5">
                {accounts.map((acc) => (
                  <div
                    key={acc._id}
                    className="rounded-xl border bg-card p-3.5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="mt-0.5 shrink-0">{getAccountIcon(acc)}</div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm leading-snug break-words">
                            {acc.name}
                          </div>
                          {acc.description && (
                            <div className="text-xs text-muted-foreground mt-0.5 break-words">
                              {acc.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {getTypeBadge(acc)}
                        {renderAccountActions(acc)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <div className="min-w-0 break-all">{renderAccountDetails(acc)}</div>
                      <span className="font-mono text-[11px] bg-muted/60 px-1.5 py-0.5 rounded">
                        {acc.code}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Opening Balance
                        </div>
                        <div className="text-sm font-medium mt-0.5">
                          {getCurrencySymbol(acc.currency)}
                          {Number(acc.openingBalance || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Live Balance
                        </div>
                        <div className="text-base font-bold text-primary mt-0.5">
                          {getCurrencySymbol(acc.currency)}
                          {Number(acc.currentBalance || 0).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Details / Bank Info</TableHead>
                      <TableHead className="text-right">Opening Balance</TableHead>
                      <TableHead className="text-right">Current Live Balance</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map((acc) => (
                      <TableRow key={acc._id}>
                        <TableCell>
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5">{getAccountIcon(acc)}</div>
                            <div>
                              <div className="font-semibold">{acc.name}</div>
                              {acc.description && (
                                <div className="text-xs text-muted-foreground">{acc.description}</div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{getTypeBadge(acc)}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {acc.code}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {renderAccountDetails(acc)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {getCurrencySymbol(acc.currency)}{Number(acc.openingBalance || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-bold text-primary">
                          {getCurrencySymbol(acc.currency)}{Number(acc.currentBalance || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          {renderAccountActions(acc)}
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

      {/* Add / Edit Account Modal */}
      <Dialog open={accountModalOpen} onOpenChange={setAccountModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingAccount ? "Edit Account" : "Add New Account"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveAccount} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Account Name *</Label>
                <Input
                  placeholder="e.g., DBBL Main / bKash Merchant"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={accCategory}
                  onValueChange={(v: any) => setAccCategory(v)}
                  disabled={!!editingAccount}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bank">Bank Account</SelectItem>
                    <SelectItem value="MFS">MFS (bKash / Nagad / Rocket)</SelectItem>
                    {editingAccount?.category === "Cash" && (
                      <SelectItem value="Cash">Cash</SelectItem>
                    )}
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {accCategory === "Bank" && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-muted/30 border">
                <div className="space-y-1.5">
                  <Label className="text-xs">Bank Name</Label>
                  <Input
                    placeholder="e.g., Dutch-Bangla Bank"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Branch Name</Label>
                  <Input
                    placeholder="e.g., Mirpur"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Account Number</Label>
                  <Input
                    placeholder="Account number"
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Account Type</Label>
                  <Select value={bankAccountType} onValueChange={(v: any) => setBankAccountType(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Current">Current</SelectItem>
                      <SelectItem value="Savings">Savings</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {accCategory === "MFS" && (
              <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-muted/30 border">
                <div className="space-y-1.5">
                  <Label className="text-xs">Provider</Label>
                  <Select value={mfsProvider} onValueChange={setMfsProvider}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bKash">bKash</SelectItem>
                      <SelectItem value="Nagad">Nagad</SelectItem>
                      <SelectItem value="Rocket">Rocket</SelectItem>
                      <SelectItem value="Upay">Upay</SelectItem>
                      <SelectItem value="Pathao Pay">Pathao Pay</SelectItem>
                      <SelectItem value="Muktopay">Muktopay</SelectItem>
                      <SelectItem value="Gpay">Gpay</SelectItem>
                      <SelectItem value="MCash">MCash</SelectItem>
                      <SelectItem value="Celfin">Celfin</SelectItem>
                      <SelectItem value="Tally Pay">Tally Pay</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Wallet Type</Label>
                  <Select value={mfsType} onValueChange={(v: any) => setMfsType(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Personal">Personal</SelectItem>
                      <SelectItem value="Merchant">Merchant</SelectItem>
                      <SelectItem value="Agent">Agent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Mobile Number</Label>
                  <Input
                    placeholder="01XXXXXXXXX"
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Currency *</Label>
                <Select
                  value={accCurrency}
                  onValueChange={(v: AccountCurrency) => setAccCurrency(v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_CURRENCIES.map((cur) => (
                      <SelectItem key={cur.code} value={cur.code}>
                        {cur.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!editingAccount && (
                <div className="space-y-1.5">
                  <Label>Opening Balance ({getCurrencySymbol(accCurrency)})</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={accOpeningBalance}
                    onChange={(e) => setAccOpeningBalance(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Description (Optional)</Label>
              <Input
                placeholder="Short note about this account"
                value={accDescription}
                onChange={(e) => setAccDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAccountModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingAccount}>
                {savingAccount && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editingAccount ? "Update Account" : "Create Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Credit / Debit Entry Modal */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {entryType === "debit" ? "Credit + (Add Money)" : "Debit - (Expense)"} —{" "}
              {entryAccount?.name}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEntry} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Amount (৳) *</Label>
              <Input
                type="number"
                min={1}
                placeholder="0"
                value={entryAmount}
                onChange={(e) => setEntryAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description *</Label>
              <Input
                placeholder="e.g., Client deposit / Server renewal cost"
                value={entryDescription}
                onChange={(e) => setEntryDescription(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reference (Optional)</Label>
              <Input
                placeholder="e.g., INV-0000105"
                value={entryReference}
                onChange={(e) => setEntryReference(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEntryModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingEntry}>
                {savingEntry && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Transfer Funds Modal */}
      <Dialog open={transferModalOpen} onOpenChange={setTransferModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Internal Fund Transfer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTransferSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>From Account</Label>
              <Select value={fromAccountId} onValueChange={setFromAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select source account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts
                    .filter((a) => !["AR", "AP"].includes((a.code || "").toUpperCase()))
                    .map((a) => {
                      const noBal = Number(a.currentBalance || 0) <= 0;
                      return (
                        <SelectItem key={a._id} value={a._id} disabled={noBal}>
                          {a.name} (৳{Number(a.currentBalance || 0).toLocaleString()}){noBal ? " — No Balance" : ""}
                        </SelectItem>
                      );
                    })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>To Account</Label>
              <Select value={toAccountId} onValueChange={setToAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select destination account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts
                    .filter((a) => !["AR", "AP"].includes((a.code || "").toUpperCase()) && a._id !== fromAccountId)
                    .map((a) => (
                      <SelectItem key={a._id} value={a._id}>
                        {a.name} (৳{Number(a.currentBalance || 0).toLocaleString()})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (৳) *</Label>
              <Input
                type="number"
                min={1}
                placeholder="0"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Note (Optional)</Label>
              <Input
                placeholder="e.g., Cash deposit to bank"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingTransfer}>
                {savingTransfer && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Transfer Funds
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Transaction History Modal */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-[calc(100%-4px)] sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] flex flex-col px-[2px] py-3 sm:p-6 gap-2.5 sm:gap-4">
          <DialogHeader className="px-2 sm:px-0 space-y-0 text-left">
            <DialogTitle className="flex items-center gap-1.5 text-sm sm:text-lg font-bold leading-tight min-w-0 pr-7">
              <History className="w-4 h-4 sm:w-5 sm:h-5 text-primary shrink-0" />
              <span className="truncate whitespace-nowrap">
                {historyAccount?.name} — History
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="px-2 sm:px-0 space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 border px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Live Balance
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-primary leading-tight">
                  {getCurrencySymbol(historyAccount?.currency)}
                  {Number(historyAccount?.currentBalance || 0).toLocaleString()}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setHistoryOpen(false);
                  router.push(`/admin/ledger?accountId=${historyAccount?._id}`);
                }}
                className="gap-1.5 shrink-0 h-8 text-xs sm:text-sm"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Full Ledger
              </Button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search transactions or ref..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto border-0 sm:border sm:rounded-lg">
            {historyLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : filteredHistoryTxs.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No transactions recorded for this account.
              </div>
            ) : (
              <>
                {/* Mobile Transaction Cards */}
                <div className="md:hidden px-[2px] py-1 space-y-2">
                  {filteredHistoryTxs.map((tx) => {
                    const sym = getCurrencySymbol(historyAccount?.currency);
                    const isDebit = tx.type === "debit";
                    return (
                      <div
                        key={tx._id}
                        className={`rounded-xl border border-l-[3px] bg-card p-3 shadow-xs space-y-2 ${
                          isDebit ? "border-l-amber-500" : "border-l-emerald-500"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="font-semibold text-[13px] leading-snug text-foreground break-words">
                              {tx.description}
                            </div>
                            {tx.reference && (
                              <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                                {tx.reference}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap shrink-0">
                            {new Date(tx.date).toLocaleDateString()}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                isDebit
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              }`}
                            >
                              {isDebit ? "Debit" : "Credit"}
                            </span>
                            <span
                              className={`text-sm font-bold ${
                                isDebit ? "text-amber-600" : "text-emerald-600"
                              }`}
                            >
                              {sym}
                              {Number(tx.amount).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase tracking-wide text-muted-foreground mr-1">
                              Bal
                            </span>
                            <span className="text-sm font-bold text-foreground">
                              {sym}
                              {Number(tx.balanceAfter || 0).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Transaction Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Debit</TableHead>
                        <TableHead className="text-right">Credit</TableHead>
                        <TableHead className="text-right">Running Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredHistoryTxs.map((tx) => {
                        const sym = getCurrencySymbol(historyAccount?.currency);
                        return (
                          <TableRow key={tx._id}>
                            <TableCell className="text-xs whitespace-nowrap">
                              {new Date(tx.date).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium text-sm">{tx.description}</div>
                              {tx.reference && (
                                <Badge variant="outline" className="text-[10px] mt-0.5 font-mono">
                                  Ref: {tx.reference}
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-amber-600">
                              {tx.type === "debit" ? `${sym}${Number(tx.amount).toLocaleString()}` : "—"}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-emerald-600">
                              {tx.type === "credit" ? `${sym}${Number(tx.amount).toLocaleString()}` : "—"}
                            </TableCell>
                            <TableCell className="text-right font-bold">
                              {sym}{Number(tx.balanceAfter || 0).toLocaleString()}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="flex flex-row items-center justify-between sm:justify-between gap-2 pt-2 px-2 sm:px-0 border-t">
            <span className="text-xs text-muted-foreground">
              {filteredHistoryTxs.length} transactions
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setHistoryOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

