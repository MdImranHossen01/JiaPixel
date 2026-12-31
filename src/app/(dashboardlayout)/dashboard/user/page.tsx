"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { IClientProject } from "@/models/ClientProject";
import ProjectCard from "@/components/ProjectCard";
import {
  Loader2,
  CreditCard,
  Calendar,
  FileText,
  Download,
  Receipt,
  History,
  CheckCircle2,
  AlertCircle,
  Clock,
  FolderKanban,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { generateBillPDF, generatePaymentReceiptPDF } from "@/lib/bill-invoice-generator";

const getCurrSym = (bill: any) => (bill?.currency === "USD" ? "$" : "৳");

export default function ClientDashboardPage() {
  const { data: session } = useSession();
  const [projects, setProjects] = useState<IClientProject[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Payment History & Receipts modal
  const [receiptBill, setReceiptBill] = useState<any>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [projectsRes, billsRes] = await Promise.all([
          fetch("/api/client/projects"),
          fetch("/api/client/bills", { cache: "no-store" }),
        ]);

        if (projectsRes.ok) {
          const projectsData = await projectsRes.json();
          if (projectsData.success) setProjects(projectsData.data || []);
        }

        if (billsRes.ok) {
          const billsData = await billsRes.json();
          if (billsData.success) setBills(billsData.data || []);
        }
      } catch (error) {
        console.error("Failed to fetch client dashboard data", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const stats = useMemo(() => {
    const totalBilled = bills.reduce((s, b) => s + Number(b.gTotal || b.total || 0), 0);
    const totalPaid = bills.reduce((s, b) => s + Number(b.cashIn || 0), 0);
    const totalDues = bills.reduce((s, b) => s + Math.max(0, Number(b.currentBillDue || 0)), 0);
    const paidCount = bills.filter((b) => b.status === "Paid").length;
    const dueCount = bills.filter((b) => b.status === "Due" || Number(b.currentBillDue || 0) > 0).length;

    const renewalBills = bills
      .filter((b) => b.renewDate)
      .map((b) => ({
        ...b,
        renewDateObj: new Date(b.renewDate),
        daysLeft: Math.ceil(
          (new Date(b.renewDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        ),
      }))
      .sort((a, b) => a.renewDateObj.getTime() - b.renewDateObj.getTime());

    const nextRenewal =
      renewalBills.find((b) => b.daysLeft >= 0) || renewalBills[renewalBills.length - 1] || null;

    return {
      totalBilled,
      totalPaid,
      totalDues,
      paidCount,
      dueCount,
      renewalBills,
      nextRenewal,
    };
  }, [bills]);

  const handleDownloadInvoice = async (bill: any) => {
    await generateBillPDF(bill, {}, "download");
  };

  const handleDownloadMoneyReceipt = async (bill: any, payment?: any, idx?: number) => {
    const amt = payment ? Number(payment.amount || 0) : Number(bill.cashIn || 0);
    const dt = payment?.date || bill.date || bill.createdAt;
    await generatePaymentReceiptPDF(bill, {}, amt, dt, undefined, !payment, {
      installmentIndex: idx !== undefined ? idx + 1 : undefined,
    });
  };

  const openReceiptHistory = (bill: any) => {
    setReceiptBill(bill);
    setReceiptModalOpen(true);
  };

  if (loading) {
    return (
      <div className="flex h-[55vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10 p-4 md:p-6 max-w-7xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 text-white p-6 shadow-md">
        <div>
          <p className="text-xs uppercase tracking-wider text-white/80 font-semibold">
            Client Portal
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mt-0.5">
            Welcome, {session?.user?.name || "Valued Client"}!
          </h1>
          <p className="text-xs md:text-sm text-white/85 mt-1">
            View &amp; download your invoices, money receipts, renewal dates, and active projects.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {stats.totalDues > 0 && (
            <Link href="/pay">
              <Button variant="secondary" size="sm" className="font-semibold shadow-sm">
                <CreditCard className="h-4 w-4 mr-1.5" />
                Pay Due Now
              </Button>
            </Link>
          )}
          <Link href="/estimate">
            <Button
              size="sm"
              className="bg-white text-indigo-700 hover:bg-white/90 font-semibold shadow-sm"
            >
              Get New Quote
              <ArrowUpRight className="h-4 w-4 ml-1" />
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Colorful Gradient KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 via-blue-50/60 to-white dark:from-indigo-950/40 dark:to-slate-950 p-4 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Total Invoices
              </p>
              <p className="text-2xl font-extrabold text-foreground mt-1">{bills.length}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.paidCount} Paid • {stats.dueCount} Due
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-white dark:from-emerald-950/40 dark:to-slate-950 p-4 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Total Paid
              </p>
              <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
                ৳{stats.totalPaid.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Out of ৳{stats.totalBilled.toLocaleString()} billed
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-rose-50 via-pink-50/60 to-white dark:from-rose-950/40 dark:to-slate-950 p-4 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Outstanding Dues
              </p>
              <p className="text-2xl font-extrabold text-rose-600 mt-1">
                ৳{stats.totalDues.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.totalDues > 0 ? "Settle to avoid interruption" : "All dues cleared!"}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white dark:from-amber-950/40 dark:to-slate-950 p-4 shadow-xs">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Next Renewal
              </p>
              <p className="text-xl font-extrabold text-foreground mt-1 truncate">
                {stats.nextRenewal
                  ? stats.nextRenewal.renewDateObj.toLocaleDateString()
                  : "No Active Renewal"}
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold mt-1">
                {stats.nextRenewal
                  ? `Renew Fee: ${getCurrSym(stats.nextRenewal)}${Number(stats.nextRenewal.renewFee || 0).toLocaleString()} • ${
                      stats.nextRenewal.daysLeft >= 0
                        ? `${stats.nextRenewal.daysLeft}d left`
                        : `${Math.abs(stats.nextRenewal.daysLeft)}d overdue`
                    }`
                  : "Services up to date"}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Calendar className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Renewals Schedule (if any bill has renewDate) */}
      {stats.renewalBills.length > 0 && (
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" />
              Service Renewal Schedule
            </CardTitle>
            <CardDescription className="text-xs">
              Domain, hosting &amp; maintenance renewal dates and prices for your active services
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.renewalBills.map((rb: any) => {
              const isOverdue = rb.daysLeft < 0;
              const isSoon = rb.daysLeft >= 0 && rb.daysLeft <= 30;
              return (
                <div
                  key={rb._id}
                  className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-primary">
                        #{rb.invoiceNo}
                      </span>
                      <p className="font-semibold text-sm text-foreground truncate mt-0.5">
                        {(rb.items || []).map((i: any) => i.name).join(", ")}
                      </p>
                    </div>
                    <Badge
                      variant={isOverdue ? "destructive" : isSoon ? "secondary" : "default"}
                      className="text-[10px] shrink-0"
                    >
                      {isOverdue
                        ? `${Math.abs(rb.daysLeft)}d Overdue`
                        : `${rb.daysLeft}d Left`}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border/60">
                    <div>
                      <span className="text-muted-foreground block text-[11px]">Renew Date</span>
                      <span className="font-bold text-foreground">
                        {rb.renewDateObj.toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground block text-[11px]">Renew Price</span>
                      <span className="font-extrabold text-primary">
                        {getCurrSym(rb)}
                        {Number(rb.renewFee || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Invoices, Money Receipts & Renewal Details */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              My Invoices &amp; Money Receipts
            </CardTitle>
            <CardDescription className="text-xs">
              Download official PDF invoices, view payment history, and print money receipts.
            </CardDescription>
          </div>
          <Badge variant="secondary">{bills.length} Invoices</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {bills.length === 0 ? (
            <div className="text-center py-14">
              <FileText className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-foreground">No Invoices Found</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Invoices created for your email or mobile number will appear here automatically.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-border">
                {bills.map((bill) => {
                  const sym = getCurrSym(bill);
                  return (
                    <div key={bill._id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-bold text-primary">
                            #{bill.invoiceNo}
                          </span>
                          <p className="font-semibold text-sm text-foreground mt-0.5">
                            {(bill.items || []).map((i: any) => i.name).join(", ")}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {new Date(bill.date || bill.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge
                          variant={bill.status === "Paid" ? "default" : "destructive"}
                          className="text-[10px] shrink-0"
                        >
                          {bill.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Total</span>
                          <span className="font-bold">
                            {sym}
                            {Number(bill.gTotal || bill.total || 0).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Paid</span>
                          <span className="font-bold text-emerald-600">
                            {sym}
                            {Number(bill.cashIn || 0).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Due</span>
                          <span className="font-bold text-rose-600">
                            {sym}
                            {Number(bill.currentBillDue || 0).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {(bill.renewDate || Number(bill.renewFee || 0) > 0) && (
                        <div className="flex items-center justify-between text-xs bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 rounded-lg px-3 py-2">
                          <span className="text-amber-800 dark:text-amber-300 font-medium">
                            Renew: {bill.renewDate ? new Date(bill.renewDate).toLocaleDateString() : "—"}
                          </span>
                          <span className="font-bold text-amber-900 dark:text-amber-200">
                            {sym}
                            {Number(bill.renewFee || 0).toLocaleString()}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 h-8 text-xs"
                          onClick={() => handleDownloadInvoice(bill)}
                        >
                          <Download className="h-3.5 w-3.5 mr-1" /> Invoice PDF
                        </Button>
                        {Number(bill.cashIn || 0) > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1 h-8 text-xs"
                            onClick={() => openReceiptHistory(bill)}
                          >
                            <Receipt className="h-3.5 w-3.5 mr-1" /> Receipts
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice #</TableHead>
                      <TableHead>Services</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Grand Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Due</TableHead>
                      <TableHead>Renew Date &amp; Price</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.map((bill) => {
                      const sym = getCurrSym(bill);
                      return (
                        <TableRow key={bill._id}>
                          <TableCell className="font-mono font-bold text-xs text-primary">
                            #{bill.invoiceNo}
                          </TableCell>
                          <TableCell
                            className="max-w-[220px] truncate text-xs font-medium"
                            title={(bill.items || []).map((i: any) => i.name).join(", ")}
                          >
                            {(bill.items || []).map((i: any) => i.name).join(", ")}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {new Date(bill.date || bill.createdAt).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold whitespace-nowrap">
                            {sym}
                            {Number(bill.gTotal || bill.total || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold text-emerald-600 whitespace-nowrap">
                            {sym}
                            {Number(bill.cashIn || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold text-rose-600 whitespace-nowrap">
                            {sym}
                            {Number(bill.currentBillDue || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {bill.renewDate || Number(bill.renewFee || 0) > 0 ? (
                              <div>
                                <div className="font-semibold text-foreground">
                                  {bill.renewDate
                                    ? new Date(bill.renewDate).toLocaleDateString()
                                    : "—"}
                                </div>
                                {Number(bill.renewFee || 0) > 0 && (
                                  <div className="text-[11px] font-bold text-amber-600">
                                    Renew: {sym}
                                    {Number(bill.renewFee).toLocaleString()}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={bill.status === "Paid" ? "default" : "destructive"}
                              className="text-[10px]"
                            >
                              {bill.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs"
                                onClick={() => handleDownloadInvoice(bill)}
                                title="Download Invoice PDF"
                              >
                                <Download className="h-3.5 w-3.5 mr-1" />
                                Invoice
                              </Button>
                              {Number(bill.cashIn || 0) > 0 && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-8 text-xs"
                                  onClick={() => openReceiptHistory(bill)}
                                  title="View Money Receipts & Payment History"
                                >
                                  <Receipt className="h-3.5 w-3.5 mr-1" />
                                  Receipt
                                </Button>
                              )}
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

      {/* Active Projects Section */}
      {projects.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2 text-foreground">
            <FolderKanban className="h-5 w-5 text-primary" />
            My Active Projects ({projects.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project: any) => (
              <ProjectCard key={project._id} project={project} />
            ))}
          </div>
        </div>
      )}

      {/* Money Receipt & Payment History Modal */}
      <Dialog open={receiptModalOpen} onOpenChange={setReceiptModalOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Money Receipts — Invoice #{receiptBill?.invoiceNo}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Download your official summary receipt or individual installment receipts.
            </DialogDescription>
          </DialogHeader>

          {receiptBill && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/40 border border-border p-3 text-xs">
                <div>
                  <span className="text-muted-foreground block">Grand Total</span>
                  <span className="font-bold text-sm">
                    {getCurrSym(receiptBill)}
                    {Number(receiptBill.gTotal || receiptBill.total || 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Total Paid</span>
                  <span className="font-bold text-sm text-emerald-600">
                    {getCurrSym(receiptBill)}
                    {Number(receiptBill.cashIn || 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Remaining Due</span>
                  <span className="font-bold text-sm text-rose-600">
                    {getCurrSym(receiptBill)}
                    {Number(receiptBill.currentBillDue || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={() => handleDownloadMoneyReceipt(receiptBill)}
                >
                  <Receipt className="h-4 w-4 mr-1.5" />
                  Download Full Money Receipt
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-xs"
                  onClick={() => handleDownloadInvoice(receiptBill)}
                >
                  <Download className="h-4 w-4 mr-1.5" />
                  Download Invoice PDF
                </Button>
              </div>

              {Array.isArray(receiptBill.payments) && receiptBill.payments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Payment History ({receiptBill.payments.length})
                  </h4>
                  <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                    {receiptBill.payments.map((p: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 flex items-center justify-between gap-2 text-xs bg-card"
                      >
                        <div>
                          <div className="font-semibold text-foreground">
                            Payment #{idx + 1} • {p.method || "Cash"}
                          </div>
                          <div className="text-muted-foreground text-[11px]">
                            {p.date ? new Date(p.date).toLocaleDateString() : ""}
                            {p.note ? ` — ${p.note}` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-600">
                            {getCurrSym(receiptBill)}
                            {Number(p.amount || 0).toLocaleString()}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] px-2"
                            onClick={() => handleDownloadMoneyReceipt(receiptBill, p, idx)}
                          >
                            <Receipt className="h-3 w-3 mr-1" />
                            Receipt
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setReceiptModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
