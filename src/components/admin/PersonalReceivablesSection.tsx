"use client";

import React, { useState, useEffect, useCallback } from "react";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Search,
  Loader2,
  MoreHorizontal,
  HandCoins,
  Phone,
  Calendar,
  Edit,
  Trash2,
  UserCheck,
  Wallet,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";

interface PersonalReceivablesSectionProps {
  onLedgerChanged?: () => void;
}

export default function PersonalReceivablesSection({
  onLedgerChanged,
}: PersonalReceivablesSectionProps) {
  const [items, setItems] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalReceivable: 0,
    totalCollected: 0,
    totalDue: 0,
    openCount: 0,
    totalCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [search, setSearch] = useState("");

  // Add / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [personName, setPersonName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [sourceAccountId, setSourceAccountId] = useState("none");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Collect Payment Modal
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectTarget, setCollectTarget] = useState<any>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [depositAccountId, setDepositAccountId] = useState("none");
  const [collectDate, setCollectDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [collectNote, setCollectNote] = useState("");
  const [collecting, setCollecting] = useState(false);

  const fetchItems = useCallback(
    async (targetStatus = statusFilter, targetSearch = search) => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        params.set("status", targetStatus);
        if (targetSearch.trim()) params.set("search", targetSearch.trim());

        const res = await fetch(`/api/admin/personal-receivables?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setItems(data.items || []);
          setAccounts(data.accounts || []);
          if (data.summary) setSummary(data.summary);
        } else {
          toast.error("Failed to load personal receivables");
        }
      } catch {
        toast.error("Error loading personal receivables");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, search]
  );

  useEffect(() => {
    fetchItems(statusFilter, search);
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchItems(statusFilter, search);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setPersonName("");
    setPhone("");
    setAmount("");
    setDate(new Date().toISOString().slice(0, 10));
    setDueDate("");
    setSourceAccountId("none");
    setNote("");
    setFormOpen(true);
  };

  const openEditModal = (item: any) => {
    setEditingItem(item);
    setPersonName(item.personName || "");
    setPhone(item.phone || "");
    setAmount(String(item.amount || ""));
    setDate(item.date ? new Date(item.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    setDueDate(item.dueDate ? new Date(item.dueDate).toISOString().slice(0, 10) : "");
    setSourceAccountId("none");
    setNote(item.note || "");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) {
      toast.error("Person name is required");
      return;
    }
    if (!editingItem && (Number(amount) <= 0 || !Number.isFinite(Number(amount)))) {
      toast.error("Enter a valid amount");
      return;
    }

    setSaving(true);
    try {
      const url = editingItem
        ? `/api/admin/personal-receivables/${editingItem._id}`
        : "/api/admin/personal-receivables";
      const method = editingItem ? "PUT" : "POST";
      const payload = editingItem
        ? { personName, phone, dueDate: dueDate || null, note }
        : {
            personName,
            phone,
            amount: Number(amount),
            date,
            dueDate: dueDate || undefined,
            sourceAccountId: sourceAccountId === "none" ? undefined : sourceAccountId,
            note,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        toast.success(editingItem ? "Updated successfully!" : "Personal receivable added!");
        setFormOpen(false);
        fetchItems(statusFilter, search);
        onLedgerChanged?.();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to save");
      }
    } catch {
      toast.error("Error saving personal receivable");
    } finally {
      setSaving(false);
    }
  };

  const openCollectModal = (item: any) => {
    const remaining = Math.max(0, Number(item.amount || 0) - Number(item.paidAmount || 0));
    setCollectTarget(item);
    setCollectAmount(String(remaining));
    const cashAcc = accounts.find((a) => a.code === "CASH") || accounts[0];
    setDepositAccountId(cashAcc ? cashAcc._id : "none");
    setCollectDate(new Date().toISOString().slice(0, 10));
    setCollectNote("");
    setCollectOpen(true);
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const numAmt = Number(collectAmount || 0);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      toast.error("Enter a valid collection amount");
      return;
    }

    setCollecting(true);
    try {
      const res = await fetch(`/api/admin/personal-receivables/${collectTarget._id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: numAmt,
          depositAccountId: depositAccountId === "none" ? undefined : depositAccountId,
          date: collectDate,
          note: collectNote,
        }),
      });
      if (res.ok) {
        toast.success("Payment collected & synced with ledger!");
        setCollectOpen(false);
        fetchItems(statusFilter, search);
        onLedgerChanged?.();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to record collection");
      }
    } catch {
      toast.error("Error recording collection");
    } finally {
      setCollecting(false);
    }
  };

  const handleDelete = async (item: any) => {
    const confirm = await Swal.fire({
      title: `Delete ${item.personName}?`,
      text: "Any remaining due balance will be reversed from Accounts Receivable.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, delete",
    });
    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/personal-receivables/${item._id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Personal receivable deleted");
        fetchItems(statusFilter, search);
        onLedgerChanged?.();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to delete");
      }
    } catch {
      toast.error("Error deleting personal receivable");
    }
  };

  const getStatusBadge = (status: string) => {
    if (status === "paid") {
      return (
        <Badge className="bg-emerald-600 text-white text-[10px] px-2 py-0.5">
          Paid
        </Badge>
      );
    }
    if (status === "partial") {
      return (
        <Badge className="bg-sky-600 text-white text-[10px] px-2 py-0.5">
          Partial
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-600 text-white text-[10px] px-2 py-0.5">
        Due
      </Badge>
    );
  };

  const renderActions = (item: any) => {
    const remaining = Math.max(0, Number(item.amount || 0) - Number(item.paidAmount || 0));
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full">
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {remaining > 0 && (
            <DropdownMenuItem
              onClick={() => openCollectModal(item)}
              className="cursor-pointer text-emerald-600 font-medium"
            >
              <HandCoins className="w-4 h-4 mr-2" />
              Collect Payment
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => openEditModal(item)} className="cursor-pointer">
            <Edit className="w-4 h-4 mr-2 text-amber-600" />
            Edit Details
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => handleDelete(item)}
            className="cursor-pointer text-rose-600"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Summary KPIs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 truncate">
                Personal Due
              </span>
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0" />
            </div>
            <div className="text-base sm:text-2xl font-extrabold mt-1 text-foreground">
              ৳{summary.totalDue.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground truncate">
                Collected
              </span>
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="text-base sm:text-2xl font-extrabold mt-1 text-emerald-600">
              ৳{summary.totalCollected.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground truncate">
                Open People
              </span>
              <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" />
            </div>
            <div className="text-base sm:text-2xl font-extrabold mt-1">
              {summary.openCount}
              <span className="text-xs font-normal text-muted-foreground ml-1">
                / {summary.totalCount}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Controls: Add + Search + Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { value: "open", label: "Open" },
            { value: "all", label: "All" },
            { value: "due", label: "Due" },
            { value: "partial", label: "Partial" },
            { value: "paid", label: "Paid" },
          ].map((tab) => (
            <Button
              key={tab.value}
              type="button"
              size="sm"
              variant={statusFilter === tab.value ? "default" : "outline"}
              onClick={() => setStatusFilter(tab.value)}
              className="h-8 px-3 text-xs shrink-0"
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search person, phone, ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </form>
          <Button onClick={openAddModal} size="sm" className="gap-1.5 h-9 shrink-0">
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </Button>
        </div>
      </div>

      {/* List: Mobile Cards + Desktop Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-14 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-3">
              <Wallet className="w-8 h-8 text-muted-foreground mx-auto opacity-60" />
              <div className="text-sm text-muted-foreground">
                No personal receivables found.
              </div>
              <Button size="sm" onClick={openAddModal} className="gap-1.5">
                <Plus className="w-4 h-4" />
                Add Personal Receivable
              </Button>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden px-[2px] py-2 space-y-2.5">
                {items.map((item) => {
                  const total = Number(item.amount || 0);
                  const paid = Number(item.paidAmount || 0);
                  const remaining = Math.max(0, total - paid);
                  return (
                    <div
                      key={item._id}
                      className={`rounded-xl border border-l-[3px] bg-card p-3 shadow-xs space-y-2.5 ${
                        item.status === "paid"
                          ? "border-l-emerald-500"
                          : item.status === "partial"
                            ? "border-l-sky-500"
                            : "border-l-amber-500"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm leading-snug text-foreground break-words">
                            {item.personName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[11px] text-muted-foreground">
                            {item.phone && (
                              <a
                                href={`tel:${item.phone}`}
                                className="inline-flex items-center gap-1 text-primary font-medium"
                              >
                                <Phone className="w-3 h-3" />
                                {item.phone}
                              </a>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(item.date).toLocaleDateString()}
                            </span>
                            {item.dueDate && (
                              <span className="text-amber-600 font-medium">
                                Due: {new Date(item.dueDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {getStatusBadge(item.status)}
                          {renderActions(item)}
                        </div>
                      </div>

                      {item.note && (
                        <p className="text-xs text-muted-foreground leading-relaxed break-words">
                          {item.note}
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-center">
                        <div>
                          <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                            Total
                          </div>
                          <div className="text-xs font-bold mt-0.5">
                            ৳{total.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                            Paid
                          </div>
                          <div className="text-xs font-bold text-emerald-600 mt-0.5">
                            ৳{paid.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                            Due
                          </div>
                          <div className="text-xs font-extrabold text-amber-600 mt-0.5">
                            ৳{remaining.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          {item.reference || "PAR"}
                        </span>
                        {remaining > 0 && (
                          <Button
                            size="sm"
                            onClick={() => openCollectModal(item)}
                            className="h-7 px-3 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <HandCoins className="w-3.5 h-3.5" />
                            Collect
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Date / Due</TableHead>
                      <TableHead>Note / Ref</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Remaining Due</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const total = Number(item.amount || 0);
                      const paid = Number(item.paidAmount || 0);
                      const remaining = Math.max(0, total - paid);
                      return (
                        <TableRow key={item._id}>
                          <TableCell>
                            <div className="font-semibold">{item.personName}</div>
                            {item.phone && (
                              <div className="text-xs text-muted-foreground">{item.phone}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            <div>{new Date(item.date).toLocaleDateString()}</div>
                            {item.dueDate && (
                              <div className="text-amber-600 font-medium">
                                Due: {new Date(item.dueDate).toLocaleDateString()}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[240px]">
                            {item.note && (
                              <div className="text-xs text-muted-foreground truncate">
                                {item.note}
                              </div>
                            )}
                            {item.reference && (
                              <Badge variant="outline" className="text-[10px] font-mono mt-0.5">
                                {item.reference}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>{getStatusBadge(item.status)}</TableCell>
                          <TableCell className="text-right font-medium">
                            ৳{total.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-600">
                            ৳{paid.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-bold text-amber-600">
                            ৳{remaining.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {remaining > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openCollectModal(item)}
                                  className="h-7 px-2.5 text-xs text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                >
                                  <HandCoins className="w-3.5 h-3.5 mr-1" />
                                  Collect
                                </Button>
                              )}
                              {renderActions(item)}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Personal Receivable Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-[calc(100%-4px)] sm:max-w-md px-3 py-4 sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base sm:text-lg font-bold truncate pr-6">
              {editingItem ? "Edit Personal Receivable" : "Add Personal Receivable"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3.5 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Person Name *</Label>
                <Input
                  placeholder="e.g., Mim / Ikbar / Rahim"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone (Optional)</Label>
                <Input
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            {!editingItem && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Amount (৳) *</Label>
                  <Input
                    type="number"
                    min={1}
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Expected Return Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
              {!editingItem && (
                <div className="space-y-1.5">
                  <Label>Deduct From Account</Label>
                  <Select value={sourceAccountId} onValueChange={setSourceAccountId}>
                    <SelectTrigger>
                      <SelectValue placeholder="None (AR only)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (Record Due Only)</SelectItem>
                      {accounts.map((a) => (
                        <SelectItem key={a._id} value={a._id}>
                          {a.name} (৳{Number(a.currentBalance || 0).toLocaleString()})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Note / Reason (Optional)</Label>
              <Input
                placeholder="e.g., Personal loan / Advance"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <DialogFooter className="flex flex-row justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                {editingItem ? "Update" : "Save Entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Collect Payment Modal */}
      <Dialog open={collectOpen} onOpenChange={setCollectOpen}>
        <DialogContent className="max-w-[calc(100%-4px)] sm:max-w-md px-3 py-4 sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base sm:text-lg font-bold truncate pr-6">
              Collect — {collectTarget?.personName}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCollectSubmit} className="space-y-3.5 pt-1">
            <div className="rounded-lg bg-muted/50 border px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-muted-foreground font-medium">Remaining Due</span>
              <span className="text-base font-extrabold text-amber-600">
                ৳
                {Math.max(
                  0,
                  Number(collectTarget?.amount || 0) - Number(collectTarget?.paidAmount || 0)
                ).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Received Amount (৳) *</Label>
                <Input
                  type="number"
                  min={1}
                  max={Math.max(
                    1,
                    Number(collectTarget?.amount || 0) - Number(collectTarget?.paidAmount || 0)
                  )}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={collectDate}
                  onChange={(e) => setCollectDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Receive Into Account</Label>
              <Select value={depositAccountId} onValueChange={setDepositAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Reduce AR Only)</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a._id} value={a._id}>
                      {a.name} (৳{Number(a.currentBalance || 0).toLocaleString()})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Note (Optional)</Label>
              <Input
                placeholder="e.g., Partial payment via bKash"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
              />
            </div>

            <DialogFooter className="flex flex-row justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCollectOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={collecting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {collecting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                Confirm Collection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
