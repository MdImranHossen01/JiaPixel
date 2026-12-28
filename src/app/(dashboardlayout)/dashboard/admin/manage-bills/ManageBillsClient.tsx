"use client";

import React, { useState, useEffect } from "react";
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Loader2,
  Plus,
  Trash2,
  Printer,
  DollarSign,
  Search,
  CreditCard,
  FileText,
  Briefcase,
  Calendar,
  User,
  Mail,
  Phone,
  MapPin,
  Eye,
  ExternalLink,
  ChevronDown,
  MoreVertical,
  X,
  Share2,
  AlertTriangle,
  ShieldAlert,
  History,
  Receipt,
  Truck,
  Download
} from "lucide-react";
import { generateBillPDF, generatePaymentReceiptPDF } from "@/lib/bill-invoice-generator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import Swal from "sweetalert2";

interface BillItemInput {
  name: string;
  quantity: number;
  price: number;
  link?: string;
}

export default function ManageBillsClient() {
  const [bills, setBills] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Date range states (defaults to current month)
  const getInitialDates = () => {
    const now = new Date();
    const startYear = now.getFullYear();
    const startMonth = String(now.getMonth() + 1).padStart(2, "0");
    const defaultStart = `${startYear}-${startMonth}-01`;
    
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const defaultEnd = `${startYear}-${startMonth}-${String(lastDay).padStart(2, "0")}`;
    
    return { defaultStart, defaultEnd };
  };

  const { defaultStart, defaultEnd } = getInitialDates();
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [useDateRange, setUseDateRange] = useState(true);

  // Selected Bill for viewing/printing
  const [selectedBill, setSelectedBill] = useState<any>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);

  // Payment History & Collect Next Payment states
  const [historyBill, setHistoryBill] = useState<any>(null);
  const [historyInstallments, setHistoryInstallments] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectMethod, setCollectMethod] = useState<string>("Cash");
  const [collectNote, setCollectNote] = useState<string>("");
  const [collectLoading, setCollectLoading] = useState(false);

  // Dialog state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);

  // Form states
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [businessName, setBusinessName] = useState("");

  // Auto suggestion states
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [activeSuggestions, setActiveSuggestions] = useState<any[]>([]);
  const [showSuggestionsFor, setShowSuggestionsFor] = useState<"name" | "email" | "phone" | null>(null);

  const fetchSuggestions = async () => {
    try {
      const res = await fetch("/api/admin/suggest-clients");
      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          setSuggestions(result.data || []);
        }
      }
    } catch (err) {
      console.error("Error fetching suggestions:", err);
    }
  };

  const handleNameChange = (val: string) => {
    setClientName(val);
    if (!val) {
      setActiveSuggestions([]);
      setShowSuggestionsFor(null);
      return;
    }
    const filtered = suggestions.filter(s =>
      s.name.toLowerCase().includes(val.toLowerCase())
    );
    setActiveSuggestions(filtered);
    setShowSuggestionsFor("name");
  };

  const handleEmailChange = (val: string) => {
    setClientEmail(val);
    if (!val) {
      setActiveSuggestions([]);
      setShowSuggestionsFor(null);
      return;
    }
    const filtered = suggestions.filter(s =>
      s.email.toLowerCase().includes(val.toLowerCase())
    );
    setActiveSuggestions(filtered);
    setShowSuggestionsFor("email");
  };

  const handlePhoneChange = (val: string) => {
    setClientPhone(val);
    if (!val) {
      setActiveSuggestions([]);
      setShowSuggestionsFor(null);
      return;
    }
    const filtered = suggestions.filter(s =>
      s.phone.includes(val)
    );
    setActiveSuggestions(filtered);
    setShowSuggestionsFor("phone");
  };

  const handleSelectSuggestion = (suggestion: any) => {
    setClientName(suggestion.name || "");
    setClientEmail(suggestion.email || "");
    setClientPhone(suggestion.phone || "");
    setClientAddress(suggestion.address || "");
    setBusinessName(suggestion.businessName || "");
    setActiveSuggestions([]);
    setShowSuggestionsFor(null);
  };
  const [billItems, setBillItems] = useState<BillItemInput[]>([
    { name: "", quantity: 1, price: 0 }
  ]);
  const [serviceCharge, setServiceCharge] = useState<number>(0);
  const [discountType, setDiscountType] = useState<"fixed" | "percentage">("fixed");
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [prevDue, setPrevDue] = useState<number>(0);
  const [cashIn, setCashIn] = useState<number>(0);
  const [renewDate, setRenewDate] = useState("");
  const [renewFee, setRenewFee] = useState<number>(0);
  const [billStatus, setBillStatus] = useState<"Paid" | "Due" | "Fraud">("Due");
  const [currency, setCurrency] = useState<"BDT" | "USD">("BDT");
  const [adminNote, setAdminNote] = useState("");
  const [selectedProjects, setSelectedProjects] = useState<Record<string, boolean>>({});
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectSearchTerm, setProjectSearchTerm] = useState("");
  const [openLinkIdx, setOpenLinkIdx] = useState<number | null>(null);

  useEffect(() => {
    fetchBills();
    fetchProjects();
    fetchSuggestions();
  }, []);

  const openHistoryModal = async (bill: any) => {
    setHistoryBill(bill);
    setHistoryInstallments([]);
    setIsHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/admin/bills/${bill._id}/transactions`);
      if (res.ok) {
        const data = await res.json();
        setHistoryBill(data.bill || bill);
        setHistoryInstallments(data.installments || []);
      } else {
        toast.error("Failed to load payment history");
      }
    } catch {
      toast.error("Error loading payment history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const openCollectPaymentModal = (bill: any) => {
    setHistoryBill(bill);
    setCollectAmount(Math.max(0, Number(bill.currentBillDue || 0)));
    setCollectMethod("Cash");
    setCollectNote("");
    setIsCollectOpen(true);
  };

  const handleCollectPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyBill || collectAmount <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    setCollectLoading(true);
    try {
      const res = await fetch(`/api/admin/bills/${historyBill._id}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: collectAmount,
          method: collectMethod,
          note: collectNote,
        }),
      });
      if (res.ok) {
        toast.success("Payment recorded successfully!");
        setIsCollectOpen(false);
        await fetchBills();
        if (isHistoryOpen) {
          await openHistoryModal(historyBill);
        }
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to record payment");
      }
    } catch {
      toast.error("Error recording payment");
    } finally {
      setCollectLoading(false);
    }
  };

  const handleCreateChalanFromBill = async (bill: any) => {
    try {
      const res = await fetch("/api/admin/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: bill.clientName,
          clientEmail: bill.clientEmail || "",
          clientPhone: bill.clientPhone,
          clientAddress: bill.clientAddress,
          businessName: bill.businessName || "",
          items: bill.items,
          subtotal: 0,
          total: 0,
          gTotal: 0,
          status: "Paid",
          currency: bill.currency || "BDT",
          documentType: "chalan",
        }),
      });
      if (res.ok) {
        const chalan = await res.json();
        toast.success(`Delivery Chalan ${chalan.invoiceNo} created!`);
        generateBillPDF(chalan, {}, "download");
      } else {
        toast.error("Failed to create Delivery Chalan");
      }
    } catch {
      toast.error("Error creating Delivery Chalan");
    }
  };

  const fetchBills = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/bills?filter=all");
      if (!res.ok) throw new Error("Failed to fetch bills");
      const data = await res.json();
      setBills(data);
    } catch (error) {
      toast.error("Failed to load bills");
    } finally {
      setLoading(false);
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await fetch("/api/projects?limit=100");
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects || []);
      }
    } catch (err) {
      console.error("Error fetching projects:", err);
    }
  };

  const handleToggleFraud = async (bill: any) => {
    const isCurrentlyFraud = bill.status === "Fraud";
    const confirmText = isCurrentlyFraud 
      ? `Are you sure you want to unmark invoice #${bill.invoiceNo} as fraud?` 
      : `Are you sure you want to mark invoice #${bill.invoiceNo} (${bill.clientName}) as FRAUD?`;

    const result = await Swal.fire({
      title: isCurrentlyFraud ? "Remove Fraud Status?" : "Mark as Fraud?",
      text: confirmText,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: isCurrentlyFraud ? "#3b82f6" : "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: isCurrentlyFraud ? "Yes, remove fraud mark" : "Yes, mark as Fraud!"
    });

    if (result.isConfirmed) {
      try {
        const newStatus = isCurrentlyFraud ? (bill.currentBillDue <= 0 ? "Paid" : "Due") : "Fraud";
        const res = await fetch(`/api/admin/bills/${bill._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus })
        });

        if (!res.ok) throw new Error("Failed to update status");
        toast.success(isCurrentlyFraud ? "Fraud status removed" : "Marked as Fraud successfully");
        fetchBills();
      } catch (error) {
        toast.error("Failed to update status");
      }
    }
  };

  const handleUpdateStatus = async (billId: string, currentDue: number) => {
    const { value: paidAmount } = await Swal.fire({
      title: "Update Payment Cash-in",
      input: "number",
      inputLabel: "Amount Paid (৳)",
      inputValue: currentDue,
      showCancelButton: true,
      inputValidator: (value) => {
        if (!value || isNaN(Number(value)) || Number(value) < 0) {
          return "Please enter a valid positive amount";
        }
      }
    });

    if (paidAmount !== undefined) {
      try {
        const amount = Number(paidAmount);
        const bill = bills.find(b => b._id === billId);
        if (!bill) return;

        const newCashIn = (bill.cashIn || 0) + amount;
        const newDue = Math.max(0, bill.gTotal - newCashIn);
        const newStatus = newDue <= 0 ? "Paid" : "Due";

        const res = await fetch(`/api/admin/bills/${billId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cashIn: newCashIn,
            currentBillDue: newDue,
            status: newStatus
          })
        });

        if (!res.ok) throw new Error("Failed to update bill");
        toast.success("Payment updated successfully");
        fetchBills();
      } catch (error) {
        toast.error("Failed to update payment");
      }
    }
  };

  // Calculations for current form invoice
  const subtotal = billItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const discount = discountType === "percentage"
    ? Math.round((subtotal * discountValue) / 100)
    : discountValue;
  const total = Math.max(0, subtotal + serviceCharge - discount);
  const gTotal = total + prevDue;
  const currentBillDue = Math.max(0, gTotal - cashIn);
  const calculatedStatus = currentBillDue <= 0 ? "Paid" : "Due";
  const currencySymbol = currency === "USD" ? "$" : "৳";

  const getCurrencySymbol = (curr?: string) => curr === "USD" ? "$" : "৳";
  const formatRenewalDate = (dateVal: string | Date) => {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d.getDate()}-${months[d.getMonth()]}-${d.getFullYear()}`;
  };

  const cleanWhatsApp = (num?: string) => {
    const trimmed = String(num || "").trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("@")) {
      return encodeURIComponent(trimmed.slice(1));
    }
    const digits = trimmed.replace(/[^\d]/g, "");
    if (digits.length === 11 && digits.startsWith("0")) return `88${digits}`;
    if (digits.length === 10 && digits.startsWith("1")) return `880${digits}`;
    return digits;
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label} copied to clipboard!`);
    }).catch(() => {
      toast.error("Failed to copy text");
    });
  };

  // Client-side search, status and date filter
  const filteredBills = bills.filter((b) => {
    const matchesSearch =
      b.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.clientEmail && b.clientEmail.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (b.clientPhone && b.clientPhone.includes(searchTerm)) ||
      (b.invoiceNo && b.invoiceNo.includes(searchTerm)) ||
      (b.businessName && b.businessName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (b.items && b.items.some((item: any) => item.name.toLowerCase().includes(searchTerm.toLowerCase())));

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "paid" && b.status === "Paid") ||
      (statusFilter === "due" && b.status === "Due") ||
      (statusFilter === "fraud" && b.status === "Fraud");

    let matchesDate = true;
    if (useDateRange && startDate && endDate) {
      const billDate = new Date(b.createdAt);
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      matchesDate = billDate >= start && billDate <= end;
    }

    return matchesSearch && matchesStatus && matchesDate;
  });

  // Base filtered bills (search + date range, before status filter) for per-tab counts
  const baseFilteredBills = bills.filter((b) => {
    const matchesSearch =
      !searchTerm ||
      b.clientName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.clientEmail?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.clientPhone?.includes(searchTerm) ||
      b.invoiceNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.items && b.items.some((item: any) => item.name.toLowerCase().includes(searchTerm.toLowerCase())));

    let matchesDate = true;
    if (useDateRange && startDate && endDate) {
      const billDate = new Date(b.createdAt);
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      matchesDate = billDate >= start && billDate <= end;
    }

    return matchesSearch && matchesDate;
  });

  const billStatusCounts: Record<string, number> = {
    all: baseFilteredBills.length,
    paid: baseFilteredBills.filter((b) => b.status === "Paid").length,
    due: baseFilteredBills.filter((b) => b.status === "Due").length,
    fraud: baseFilteredBills.filter((b) => b.status === "Fraud").length,
  };

  // Cumulative Metrics calculated from filtered bills
  const bdtTotalBilled = filteredBills.filter(b => b.currency !== "USD").reduce((sum, b) => sum + (b.gTotal || 0), 0);
  const bdtTotalCollected = filteredBills.filter(b => b.currency !== "USD").reduce((sum, b) => sum + (b.cashIn || 0), 0);
  const bdtAccountsReceivable = filteredBills.filter(b => b.currency !== "USD").reduce((sum, b) => sum + (b.currentBillDue || 0), 0);

  const usdTotalBilled = filteredBills.filter(b => b.currency === "USD").reduce((sum, b) => sum + (b.gTotal || 0), 0);
  const usdTotalCollected = filteredBills.filter(b => b.currency === "USD").reduce((sum, b) => sum + (b.cashIn || 0), 0);
  const usdAccountsReceivable = filteredBills.filter(b => b.currency === "USD").reduce((sum, b) => sum + (b.currentBillDue || 0), 0);

  // Invoices renewing in next 30 days (inclusive of today)
  const upcomingRenewals = filteredBills.filter((b) => {
    if (!b.renewDate) return false;
    const renew = new Date(b.renewDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const thirtyDaysLater = new Date(today);
    thirtyDaysLater.setDate(today.getDate() + 30);
    thirtyDaysLater.setHours(23, 59, 59, 999);

    return renew >= today && renew <= thirtyDaysLater;
  });

  const upcomingRenewalsCount = upcomingRenewals.length;
  const bdtUpcomingRenewalsAmount = upcomingRenewals.filter(b => b.currency !== "USD").reduce((sum, b) => sum + (b.currentBillDue || 0), 0);
  const usdUpcomingRenewalsAmount = upcomingRenewals.filter(b => b.currency === "USD").reduce((sum, b) => sum + (b.currentBillDue || 0), 0);

  const toggleProjectSelection = (projectId: string) => {
    setSelectedProjects(prev => {
      const copy = { ...prev };
      if (copy[projectId]) {
        delete copy[projectId];
      } else {
        copy[projectId] = true;
      }
      return copy;
    });
  };

  const handleAddSelectedProjects = () => {
    const newItems: BillItemInput[] = [];

    Object.keys(selectedProjects).forEach((projectId) => {
      const project = projects.find(p => p._id === projectId);
      if (!project) return;

      newItems.push({ name: project.title, price: 0, quantity: 1 });
    });

    if (newItems.length === 0) return;

    if (billItems.length === 1 && billItems[0].name === "" && billItems[0].price === 0) {
      setBillItems(newItems);
    } else {
      const existingNames = billItems.map(item => item.name);
      const filteredNewItems = newItems.filter(item => !existingNames.includes(item.name));
      if (filteredNewItems.length > 0) {
        setBillItems(prev => [...prev, ...filteredNewItems]);
      }
    }

    setSelectedProjects({});
    setProjectPickerOpen(false);
    setProjectSearchTerm("");
  };

  const addBillItem = () => {
    setBillItems(prev => [...prev, { name: "", quantity: 1, price: 0, link: "" }]);
  };

  const removeBillItem = (index: number) => {
    if (billItems.length === 1) return;
    setBillItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof BillItemInput, value: any) => {
    setBillItems(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const openCreateModal = () => {
    setEditingBill(null);
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setClientAddress("");
    setBusinessName("");
    setBillItems([{ name: "", quantity: 1, price: 0, link: "" }]);
    setOpenLinkIdx(null);
    setServiceCharge(0);
    setDiscountType("fixed");
    setDiscountValue(0);
    setPrevDue(0);
    setCashIn(0);
    setRenewDate("");
    setRenewFee(0);
    setBillStatus("Due");
    setCurrency("BDT");
    setAdminNote("");
    setSelectedProjects({});
    setProjectPickerOpen(false);
    setProjectSearchTerm("");
    setIsCreateOpen(true);
  };

  const openEditModal = (bill: any) => {
    setEditingBill(bill);
    setClientName(bill.clientName);
    setClientEmail(bill.clientEmail || "");
    setClientPhone(bill.clientPhone);
    setClientAddress(bill.clientAddress);
    setBusinessName(bill.businessName || "");
    setBillItems(bill.items.map((it: any) => ({ name: it.name, quantity: it.quantity, price: it.price, link: it.link || "" })));
    setOpenLinkIdx(null);
    setServiceCharge(bill.serviceCharge || 0);
    setDiscountType(bill.discountType || "fixed");
    setDiscountValue(bill.discountValue || 0);
    setPrevDue(bill.prevDue || 0);
    setCashIn(bill.cashIn || 0);
    setRenewDate(bill.renewDate ? new Date(bill.renewDate).toISOString().split("T")[0] : "");
    setRenewFee(bill.renewFee || 0);
    setBillStatus(bill.status);
    setCurrency(bill.currency || "BDT");
    setAdminNote(bill.adminNote || "");
    setSelectedProjects({});
    setProjectPickerOpen(false);
    setProjectSearchTerm("");
    setIsCreateOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !clientEmail || !clientPhone || !clientAddress) {
      toast.error("Please fill in client details");
      return;
    }

    if (billItems.some(it => !it.name || it.price < 0 || it.quantity < 1)) {
      toast.error("Please complete all service items correctly");
      return;
    }

    setFormLoading(true);

    const payload = {
      clientName,
      clientEmail,
      clientPhone,
      clientAddress,
      businessName,
      items: billItems,
      subtotal,
      serviceCharge,
      discountType,
      discountValue,
      discount,
      total,
      prevDue,
      gTotal,
      cashIn,
      currentBillDue,
      status: calculatedStatus,
      renewDate: renewDate ? new Date(renewDate) : undefined,
      renewFee,
      currency,
      adminNote,
    };

    try {
      const url = editingBill ? `/api/admin/bills/${editingBill._id}` : "/api/admin/bills";
      const method = editingBill ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to save bill");

      toast.success(editingBill ? "Invoice updated successfully" : "Invoice created successfully");
      setIsCreateOpen(false);
      fetchBills();
      fetchSuggestions();
    } catch (error: any) {
      toast.error(error.message || "An error occurred");
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteBill = async (id: string) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: "You will not be able to recover this invoice!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#3b82f6",
      confirmButtonText: "Yes, delete it!"
    });

    if (result.isConfirmed) {
      try {
        const res = await fetch(`/api/admin/bills/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to delete bill");
        toast.success("Invoice deleted successfully");
        fetchBills();
      } catch (error) {
        toast.error("Failed to delete invoice");
      }
    }
  };

  const printInvoice = () => {
    const printContent = document.getElementById("invoice-print-area")?.innerHTML;
    if (!printContent) return;

    const printFrame = document.createElement("iframe");
    printFrame.style.position = "fixed";
    printFrame.style.right = "0";
    printFrame.style.bottom = "0";
    printFrame.style.width = "0";
    printFrame.style.height = "0";
    printFrame.style.border = "0";
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow?.document;
    if (!frameDoc) {
      document.body.removeChild(printFrame);
      return;
    }

    frameDoc.open();
    frameDoc.write(`
      <html>
        <head>
          <title>Invoice - ${selectedBill?.invoiceNo}</title>
          <base href="${window.location.origin}/" />
          <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
          <style>
            @page {
              size: A4;
              margin: 0.5in;
            }
            * { box-sizing: border-box; }
            body {
              font-family: sans-serif;
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            #invoice-print-area {
              padding: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }
            .text-primary { color: oklch(0.648 0.2 131.684); }
            .text-rose-600 { color: #dc2626 !important; }
            .text-emerald-600 { color: #059669 !important; }
            @media print {
              .no-print { display: none; }
              .text-rose-600 { color: #dc2626 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .text-emerald-600 { color: #059669 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          ${printContent}
        </body>
      </html>
    `);
    frameDoc.close();

    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      setTimeout(() => {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
        setTimeout(() => {
          if (printFrame.parentNode) document.body.removeChild(printFrame);
        }, 1500);
      }, 250);
    };

    printFrame.onload = triggerPrint;
    setTimeout(triggerPrint, 1200);
  };

  // Normalize BD phone to E.164 digits (8801XXXXXXXXX) for Meta Custom Audience
  const normalizePhoneForMeta = (raw?: string) => {
    if (!raw) return "";
    const first = String(raw).split(/[,/\n;]+/)[0] || "";
    const digits = first.replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("880") && digits.length >= 13) return digits;
    if (digits.startsWith("01") && digits.length === 11) return `88${digits}`;
    if (digits.startsWith("1") && digits.length === 10) return `880${digits}`;
    return digits;
  };

  const getExportableClients = (mode: "paid" | "due" | "paid_due" | "fraud" | "all") => {
    const filtered = bills.filter((b) => {
      if (mode === "paid") return b.status === "Paid";
      if (mode === "due") return b.status === "Due";
      if (mode === "paid_due") return b.status === "Paid" || b.status === "Due";
      if (mode === "fraud") return b.status === "Fraud";
      return true;
    });

    // Deduplicate by normalized phone or lowercase email while summing total value
    const clientMap = new Map<string, {
      email: string;
      phone: string;
      fn: string;
      ln: string;
      fullName: string;
      businessName: string;
      status: string;
      totalValue: number;
      paidAmount: number;
      dueAmount: number;
    }>();

    for (const bill of filtered) {
      const email = String(bill.clientEmail || "").trim().toLowerCase();
      const phone = normalizePhoneForMeta(bill.clientPhone);
      const key = phone || email;
      if (!key) continue;

      const fullName = String(bill.clientName || "").trim();
      const parts = fullName.split(/\s+/).filter(Boolean);
      const fn = parts[0] || "";
      const ln = parts.length > 1 ? parts.slice(1).join(" ") : "";

      const existing = clientMap.get(key);
      if (existing) {
        if (!existing.email && email) existing.email = email;
        if (!existing.phone && phone) existing.phone = phone;
        existing.totalValue += Number(bill.total || 0);
        existing.paidAmount += Number(bill.cashIn || 0);
        existing.dueAmount += Number(bill.currentBillDue || 0);
        if (bill.status === "Paid") existing.status = "Paid";
      } else {
        clientMap.set(key, {
          email,
          phone,
          fn,
          ln,
          fullName,
          businessName: String(bill.businessName || "").trim(),
          status: bill.status || "",
          totalValue: Number(bill.total || 0),
          paidAmount: Number(bill.cashIn || 0),
          dueAmount: Number(bill.currentBillDue || 0),
        });
      }
    }

    return Array.from(clientMap.values());
  };

  const handleExportClientsCSV = (mode: "paid" | "due" | "paid_due" | "fraud" | "all") => {
    const clients = getExportableClients(mode);
    if (clients.length === 0) {
      toast.error("ডাউনলোড করার মতো কোনো ক্লায়েন্ট পাওয়া যায়নি।");
      return;
    }

    const escapeCsv = (val: string | number) => {
      const str = String(val ?? "");
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    // Format as "880 1XXXXXXXXX" so Excel treats it as Text (no E+12 and no "+" formula issue) while Meta strips spaces
    const formatPhoneForCsv = (p: string) => {
      if (!p) return "";
      if (p.startsWith("880") && p.length === 13) return `880 ${p.slice(3)}`;
      return p;
    };

    // Meta Ads Manager Customer List standard headers (email, phone, fn, ln, country, value)
    const headers = ["email", "phone", "fn", "ln", "country", "value", "status", "paid_amount", "due_amount", "business_name"];
    const rows = clients.map((c) => [
      escapeCsv(c.email),
      escapeCsv(formatPhoneForCsv(c.phone)),
      escapeCsv(c.fn),
      escapeCsv(c.ln),
      "BD",
      escapeCsv(c.totalValue),
      escapeCsv(c.status),
      escapeCsv(c.paidAmount),
      escapeCsv(c.dueAmount),
      escapeCsv(c.businessName),
    ].join(","));

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const today = new Date().toISOString().split("T")[0];
    const labelMap = {
      paid: "paid-clients",
      due: "due-clients",
      paid_due: "paid-and-due-clients",
      fraud: "fraud-clients",
      all: "all-clients",
    };
    link.href = url;
    link.setAttribute("download", `jiapixel-${labelMap[mode]}-${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(`${clients.length} জন ইউনিক ক্লায়েন্টের CSV ডাউনলোড হয়েছে!`);
  };

  const paidClientsCount = getExportableClients("paid").length;
  const dueClientsCount = getExportableClients("due").length;
  const paidDueClientsCount = getExportableClients("paid_due").length;
  const fraudClientsCount = getExportableClients("fraud").length;
  const allClientsCount = getExportableClients("all").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-gray-900 p-6 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">Billing System</h1>
          <p className="text-muted-foreground mt-1">
            Generate and manage invoices, renew dates, service charges, and customer dues.
          </p>
          <p className="text-xs text-muted-foreground font-medium mt-1.5">
            Showing <span className="font-bold text-foreground">{filteredBills.length}</span> matching invoice(s) out of{" "}
            <span className="font-bold text-foreground">{bills.length}</span> total bills
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="font-medium shadow-sm flex items-center gap-2 border-emerald-600/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30">
                <Download className="w-4 h-4" /> Export CSV
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onClick={() => handleExportClientsCSV("paid")} className="cursor-pointer flex items-center justify-between">
                <span>Paid Clients (Meta CSV)</span>
                <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  {paidClientsCount}
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportClientsCSV("due")} className="cursor-pointer flex items-center justify-between">
                <span>Due Clients (Meta CSV)</span>
                <Badge variant="secondary" className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                  {dueClientsCount}
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportClientsCSV("paid_due")} className="cursor-pointer flex items-center justify-between">
                <span>Paid + Due Only (Meta CSV)</span>
                <Badge variant="secondary" className="text-[10px]">
                  {paidDueClientsCount}
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportClientsCSV("fraud")} className="cursor-pointer flex items-center justify-between">
                <span>Fraud Clients (Exclusion CSV)</span>
                <Badge variant="secondary" className="text-[10px] bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
                  {fraudClientsCount}
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportClientsCSV("all")} className="cursor-pointer flex items-center justify-between font-semibold">
                <span>All Clients (Incl. Fraud)</span>
                <Badge variant="secondary" className="text-[10px]">
                  {allClientsCount}
                </Badge>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button onClick={openCreateModal} className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-md transition-all flex items-center gap-2">
            <Plus className="w-4 h-4" /> Create Invoice
          </Button>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="bg-blue-500/5 border-blue-500/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Billed</CardTitle>
            <FileText className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-lg font-bold text-gray-800 dark:text-gray-200">৳{bdtTotalBilled.toLocaleString()} BDT</div>
            <div className="text-lg font-bold text-blue-700 dark:text-blue-400">${usdTotalBilled.toLocaleString()} USD</div>
            <p className="text-xs text-muted-foreground pt-1">Cumulative client invoicing</p>
          </CardContent>
        </Card>
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Collected (Cash-in)</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-lg font-bold text-gray-800 dark:text-gray-200">৳{bdtTotalCollected.toLocaleString()} BDT</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400">${usdTotalCollected.toLocaleString()} USD</div>
            <p className="text-xs text-muted-foreground pt-1">Payments received</p>
          </CardContent>
        </Card>
        <Card className="bg-rose-500/5 border-rose-500/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accounts Receivable</CardTitle>
            <CreditCard className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-lg font-bold text-gray-800 dark:text-gray-200">৳{bdtAccountsReceivable.toLocaleString()} BDT</div>
            <div className="text-lg font-bold text-rose-700 dark:text-rose-400">${usdAccountsReceivable.toLocaleString()} USD</div>
            <p className="text-xs text-muted-foreground pt-1">Outstanding due balances</p>
          </CardContent>
        </Card>
        <Card className="bg-amber-500/5 border-amber-500/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Renewals (30 Days)</CardTitle>
            <Calendar className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-lg font-bold text-gray-800 dark:text-gray-200">৳{bdtUpcomingRenewalsAmount.toLocaleString()} BDT</div>
            <div className="text-lg font-bold text-amber-700 dark:text-amber-400">${usdUpcomingRenewalsAmount.toLocaleString()} USD</div>
            <p className="text-xs text-muted-foreground pt-1">{upcomingRenewalsCount} invoice(s) due</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-gray-900 p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm w-full">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-[190px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search name, phone or bill no..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Checkbox
              id="use-date-range"
              checked={useDateRange}
              onCheckedChange={(checked) => setUseDateRange(!!checked)}
            />
            <Label htmlFor="use-date-range" className="text-xs font-semibold cursor-pointer select-none">
              Filter by Date
            </Label>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={startDate}
              disabled={!useDateRange}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-[115px] h-8 px-1.5 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <span className={`text-xs font-semibold ${!useDateRange ? "opacity-50" : ""}`}>to</span>
            <Input
              type="date"
              value={endDate}
              disabled={!useDateRange}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-[115px] h-8 px-1.5 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["all", "paid", "due", "fraud"].map((filter) => (
            <Button
              key={filter}
              variant={statusFilter === filter ? "default" : "outline"}
              onClick={() => setStatusFilter(filter)}
              className="capitalize font-bold h-8 px-3 text-xs gap-1.5"
            >
              <span>{filter}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold ${
                statusFilter === filter
                  ? "bg-white/20 text-white"
                  : "bg-muted text-muted-foreground"
              }`}>
                {billStatusCounts[filter] ?? 0}
              </span>
            </Button>
          ))}
        </div>
      </div>

      {/* Invoices Table */}
      <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <span className="ml-3 font-medium text-gray-600 dark:text-gray-400">Loading invoices...</span>
            </div>
          ) : filteredBills.length === 0 ? (
            <div className="text-center py-16">
              <FileText className="w-12 h-12 text-gray-300 dark:text-gray-700 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">No Invoices Found</h3>
              <p className="text-muted-foreground">Get started by creating a new invoice.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50 dark:bg-gray-950">
                  <TableHead className="w-[100px] font-bold">Invoice No</TableHead>
                  <TableHead className="font-bold">Client</TableHead>
                  <TableHead className="font-bold">Services</TableHead>
                  <TableHead className="font-bold text-right">Grand Total</TableHead>
                  <TableHead className="font-bold text-right">Paid</TableHead>
                  <TableHead className="font-bold text-right">Due</TableHead>
                  <TableHead className="font-bold">Status</TableHead>
                  <TableHead className="font-bold">Renew Date</TableHead>
                  <TableHead className="font-bold text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBills.map((bill) => (
                  <TableRow key={bill._id} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30">
                    <TableCell className="font-medium">
                      <a
                        href={`/bills/${bill.invoiceNo}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          const shareUrl = `${window.location.origin}/bills/${bill.invoiceNo}`;
                          copyToClipboard(shareUrl, "Share link");
                        }}
                        className="font-bold text-blue-600 dark:text-blue-400 hover:underline underline-offset-2 transition-colors"
                        title="Open in new tab and copy link to clipboard"
                      >
                        #{bill.invoiceNo}
                      </a>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-gray-900 dark:text-white">{bill.clientName}</div>
                      {bill.businessName && <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">{bill.businessName}</div>}
                      {bill.clientEmail && (
                        <div 
                          className="text-xs text-muted-foreground cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                          onClick={() => {
                            setSearchTerm(bill.clientEmail);
                            toast.success(`Filtering bills for: ${bill.clientEmail}`);
                          }}
                          title="Click to filter by this email"
                        >
                          {bill.clientEmail}
                        </div>
                      )}
                      <div className="text-xs flex items-center flex-wrap gap-1.5 mt-0.5">
                        {String(bill.clientPhone || "")
                          .split(",")
                          .map((p: string) => p.trim())
                          .filter(Boolean)
                          .map((contact: string, cIdx: number) => (
                            <span key={cIdx} className="inline-flex items-center gap-1">
                              <span
                                onClick={() => {
                                  setSearchTerm(contact);
                                  toast.success(`Filtering bills for: ${contact}`);
                                }}
                                className="text-muted-foreground cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors font-medium"
                                title="Click to filter by this contact"
                              >
                                {cIdx === 0 ? "WhatsApp: " : ""}{contact}
                              </span>
                              <a
                                href={`https://wa.me/${cleanWhatsApp(contact)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline font-semibold text-[11px]"
                                title={`Open WhatsApp chat (${contact})`}
                              >
                                (Open)
                              </a>
                            </span>
                          ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="max-w-[200px] text-sm flex flex-col gap-1">
                        {bill.items.map((i: any, index: number) => (
                          <div key={index} className="truncate">
                            {i.link ? (
                              <a
                                href={i.link.startsWith("http") ? i.link : `https://${i.link}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline font-semibold inline-flex items-center gap-0.5"
                              >
                                {i.name}
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span>{i.name}</span>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">{bill.items.length} service(s)</div>
                    </TableCell>
                    <TableCell className="text-right font-bold text-gray-900 dark:text-white">{getCurrencySymbol(bill.currency)}{bill.gTotal?.toLocaleString()}</TableCell>
                    <TableCell className="text-right text-emerald-600 dark:text-emerald-400">{getCurrencySymbol(bill.currency)}{bill.cashIn?.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-semibold text-rose-600 dark:text-rose-400">{getCurrencySymbol(bill.currency)}{bill.currentBillDue?.toLocaleString()}</TableCell>
                    <TableCell>
                      <Badge
                        variant={bill.status === "Paid" ? "default" : "destructive"}
                        className={
                          bill.status === "Fraud"
                            ? "bg-purple-700 hover:bg-purple-800 text-white font-bold tracking-wide"
                            : ""
                        }
                      >
                        {bill.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {bill.renewDate ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1 text-sm font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>{formatRenewalDate(bill.renewDate)}</span>
                          </div>
                          {bill.renewFee > 0 && (
                            <span className="text-xs text-muted-foreground font-semibold pl-4.5">
                              Renewal: {getCurrencySymbol(bill.currency)}{bill.renewFee.toLocaleString()}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full">
                              <MoreVertical className="w-4 h-4 text-gray-500" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem
                              onClick={() => openHistoryModal(bill)}
                              className="cursor-pointer font-medium"
                            >
                              <History className="w-4 h-4 mr-2 text-purple-600 dark:text-purple-400" />
                              <span>Payment History</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedBill(bill);
                                setIsViewOpen(true);
                              }}
                              className="cursor-pointer"
                            >
                              <Printer className="w-4 h-4 mr-2 text-emerald-600 dark:text-emerald-400" />
                              <span>Print / View Invoice</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                generatePaymentReceiptPDF(
                                  bill,
                                  {},
                                  undefined,
                                  undefined,
                                  undefined,
                                  Number(bill.cashIn || 0) === 0
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Receipt className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
                              <span>Money Receipt</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleCreateChalanFromBill(bill)}
                              className="cursor-pointer"
                            >
                              <Truck className="w-4 h-4 mr-2 text-orange-600 dark:text-orange-400" />
                              <span>Create Delivery Chalan</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                const shareUrl = `${window.location.origin}/bills/${bill.invoiceNo}`;
                                copyToClipboard(shareUrl, "Share link");
                              }}
                              className="cursor-pointer"
                            >
                              <Share2 className="w-4 h-4 mr-2 text-indigo-600 dark:text-indigo-400" />
                              <span>Share Link</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedBill(bill);
                                setIsViewOpen(true);
                              }}
                              className="cursor-pointer"
                            >
                              <Eye className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
                              <span>Quick View</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openEditModal(bill)}
                              className="cursor-pointer"
                            >
                              <DollarSign className="w-4 h-4 mr-2 text-amber-600 dark:text-amber-400" />
                              <span>Edit</span>
                            </DropdownMenuItem>
                            {bill.status === "Due" && (
                              <DropdownMenuItem
                                onClick={() => openCollectPaymentModal(bill)}
                                className="cursor-pointer"
                              >
                                <CreditCard className="w-4 h-4 mr-2 text-emerald-600 dark:text-emerald-400" />
                                <span>Collect Payment</span>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => handleToggleFraud(bill)}
                              className={`cursor-pointer ${
                                bill.status === "Fraud"
                                  ? "text-blue-600 dark:text-blue-400 font-medium"
                                  : "text-purple-600 dark:text-purple-400 font-medium"
                              }`}
                            >
                              <ShieldAlert className="w-4 h-4 mr-2" />
                              <span>{bill.status === "Fraud" ? "Unmark Fraud" : "Mark as Fraud"}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => handleDeleteBill(bill._id)}
                              className="cursor-pointer text-rose-600 focus:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4 mr-2" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Invoice Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold">
              {editingBill ? `Edit Invoice #${editingBill.invoiceNo}` : "Create New Invoice"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-6 py-4">
            {/* Client Details Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 dark:bg-gray-950 p-4 rounded-xl border border-gray-100 dark:border-gray-900">
              <div className="space-y-2 relative">
                <Label htmlFor="clientName">Client Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="clientName"
                    placeholder="Enter client's full name"
                    value={clientName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestionsFor(null), 250)}
                    className="pl-9"
                    required
                    autoComplete="off"
                  />
                </div>
                {showSuggestionsFor === "name" && activeSuggestions.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {activeSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSelectSuggestion(s)}
                        className="px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer flex flex-col gap-0.5 border-b border-gray-100 dark:border-gray-900 last:border-none"
                      >
                        <span className="font-bold text-gray-900 dark:text-gray-100">{s.name}</span>
                        <span className="text-xs text-muted-foreground">{s.email} {s.phone ? `| WhatsApp: ${s.phone}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="businessName">Business Name (Optional)</Label>
                <div className="relative">
                  <Briefcase className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="businessName"
                    placeholder="Enter business name"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="space-y-2 relative">
                <Label htmlFor="clientEmail">Client Email (assigned login account)</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="clientEmail"
                    type="text"
                    placeholder="Enter client email(s), comma-separated (e.g. a@gmail.com, b@gmail.com)"
                    value={clientEmail}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestionsFor(null), 250)}
                    className="pl-9"
                    required
                    autoComplete="off"
                  />
                </div>
                {showSuggestionsFor === "email" && activeSuggestions.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {activeSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSelectSuggestion(s)}
                        className="px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer flex flex-col gap-0.5 border-b border-gray-100 dark:border-gray-900 last:border-none"
                      >
                        <span className="font-bold text-gray-900 dark:text-gray-100">{s.name}</span>
                        <span className="text-xs text-muted-foreground">{s.email} {s.phone ? `| WhatsApp: ${s.phone}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 relative">
                <Label htmlFor="clientPhone">WhatsApp Number</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="clientPhone"
                    placeholder="e.g. 01712345678, @username (multiple comma-separated)"
                    value={clientPhone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestionsFor(null), 250)}
                    className="pl-9"
                    required
                    autoComplete="off"
                  />
                </div>
                {showSuggestionsFor === "phone" && activeSuggestions.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {activeSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSelectSuggestion(s)}
                        className="px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer flex flex-col gap-0.5 border-b border-gray-100 dark:border-gray-900 last:border-none"
                      >
                        <span className="font-bold text-gray-900 dark:text-gray-100">{s.name}</span>
                        <span className="text-xs text-muted-foreground">{s.email} {s.phone ? `| WhatsApp: ${s.phone}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="currency">Currency</Label>
                <Select value={currency} onValueChange={(val: any) => setCurrency(val)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Currency" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BDT">BDT (৳)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="clientAddress">Client Address</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="clientAddress"
                    placeholder="Enter billing address"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    className="pl-9"
                    required
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="adminNote">Internal Admin Note (Hidden from Client / Invoice)</Label>
                <textarea
                  id="adminNote"
                  placeholder="Enter internal notes, references, or instructions about this client/invoice..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            </div>

            {/* Project Multi-Select Section */}
            <div className="bg-gray-50/70 dark:bg-gray-900/40 p-4 rounded-xl space-y-3 border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-blue-500" /> Select Projects to Add (Optional)
                </Label>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => setProjectPickerOpen(v => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-500 bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
              >
                <span>Click to browse projects...</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${projectPickerOpen ? "rotate-180" : ""}`} />
              </Button>

              {projectPickerOpen && (
                <div className="border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-gray-950 shadow-sm overflow-hidden p-3 space-y-3">
                  {/* Search Input & Add Button */}
                  <div className="flex gap-2 items-center">
                    <Input
                      type="text"
                      placeholder="Search projects..."
                      value={projectSearchTerm}
                      onChange={(e) => setProjectSearchTerm(e.target.value)}
                      className="flex-1 text-sm bg-white dark:bg-gray-950 h-9"
                    />
                    <Button
                      type="button"
                      onClick={handleAddSelectedProjects}
                      disabled={Object.keys(selectedProjects).length === 0}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-9 text-xs shrink-0 flex items-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add ({Object.keys(selectedProjects).length})
                    </Button>
                  </div>

                  {/* Project Checkboxes */}
                  <div className="border border-gray-200 dark:border-gray-850 rounded-lg p-3 max-h-56 overflow-y-auto bg-gray-50/50 dark:bg-gray-900/30 space-y-1">
                    {projects.length > 0 ? (
                      projects
                        .filter(p => p.title.toLowerCase().includes(projectSearchTerm.toLowerCase()))
                        .map((project) => {
                          const isSelected = !!selectedProjects[project._id];
                          return (
                            <label
                              key={project._id}
                              className={`flex items-center space-x-3 cursor-pointer p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md transition-colors ${
                                isSelected ? "bg-blue-500/10 dark:bg-blue-900/20" : ""
                              }`}
                            >
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleProjectSelection(project._id)}
                                className="h-4 w-4"
                              />
                              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{project.title}</span>
                            </label>
                          );
                        })
                    ) : (
                      <p className="text-muted-foreground text-sm text-center py-4">No projects found</p>
                    )}
                    {projects.length > 0 && projects.filter(p => p.title.toLowerCase().includes(projectSearchTerm.toLowerCase())).length === 0 && (
                      <p className="text-muted-foreground text-sm text-center py-4">No projects match search</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Service Items Section */}
            <div className="space-y-4 pt-2">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-blue-500" /> Invoice Items
                </h3>
                <Button type="button" onClick={addBillItem} variant="outline" size="sm" className="flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Add Custom Item
                </Button>
              </div>

              <div className="space-y-3">
                {billItems.map((item, idx) => (
                  <div key={idx} className="flex flex-col gap-2 bg-gray-50/50 dark:bg-gray-900/50 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                    <div className="flex flex-col md:flex-row items-end gap-3 w-full">
                      <div className="w-full md:flex-1 space-y-1">
                        <Label className="text-xs">Item Description / Custom Name</Label>
                        <Input
                          placeholder="Type item description..."
                          value={item.name}
                          onChange={(e) => handleItemChange(idx, "name", e.target.value)}
                          required
                          className="h-9"
                        />
                      </div>

                      <div className="w-full md:w-20 space-y-1">
                        <Label className="text-xs">Qty</Label>
                        <Input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, "quantity", parseInt(e.target.value) || 1)}
                          required
                          className="h-9"
                        />
                      </div>

                      <div className="w-full md:w-32 space-y-1">
                        <Label className="text-xs">Price ({currencySymbol})</Label>
                        <Input
                          type="number"
                          min="0"
                          value={item.price}
                          onChange={(e) => handleItemChange(idx, "price", parseFloat(e.target.value) || 0)}
                          required
                          className="h-9"
                        />
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setOpenLinkIdx(prev => prev === idx ? null : idx)}
                        className={`text-blue-600 ${item.link ? 'bg-blue-500/10' : ''}`}
                        title="Add hyperlink to item description"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeBillItem(idx)}
                        disabled={billItems.length === 1}
                        className="text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>

                    {/* Link insert field */}
                    {(openLinkIdx === idx || item.link) && (
                      <div className="flex items-center gap-2 mt-1 w-full bg-white dark:bg-gray-950 p-2 rounded border border-gray-150 dark:border-gray-850">
                        <span className="text-xs font-semibold text-muted-foreground shrink-0">Item Link:</span>
                        <Input
                          placeholder="Enter destination URL (e.g. https://example.com/project)..."
                          value={item.link || ""}
                          onChange={(e) => handleItemChange(idx, "link", e.target.value)}
                          className="h-8 text-xs flex-1"
                        />
                        {item.link && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleItemChange(idx, "link", "")}
                            className="h-7 text-xs text-rose-500 font-semibold"
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Calculations & Additional Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-200 dark:border-gray-800">
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="serviceCharge">Maintenance ({currencySymbol})</Label>
                    <Input
                      id="serviceCharge"
                      type="number"
                      min="0"
                      value={serviceCharge}
                      onChange={(e) => setServiceCharge(parseFloat(e.target.value) || 0)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="renewDate">Renew Date (Optional)</Label>
                    <div className="relative">
                      <Input
                        id="renewDate"
                        type="date"
                        value={renewDate}
                        onChange={(e) => setRenewDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="renewFee">Renewal Price ({currencySymbol})</Label>
                    <Input
                      id="renewFee"
                      type="number"
                      min="0"
                      value={renewFee}
                      onChange={(e) => setRenewFee(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 items-end">
                  <div className="col-span-1 space-y-2">
                    <Label>Discount Type</Label>
                    <Select value={discountType} onValueChange={(val: any) => setDiscountType(val)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fixed">Fixed ({currencySymbol})</SelectItem>
                        <SelectItem value="percentage">Percent (%)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="col-span-2 space-y-2">
                    <Label>Discount Value</Label>
                    <Input
                      type="number"
                      min="0"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="prevDue">Previous Due ({currencySymbol})</Label>
                    <Input
                      id="prevDue"
                      type="number"
                      min="0"
                      value={prevDue}
                      onChange={(e) => setPrevDue(parseFloat(e.target.value) || 0)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cashIn">Cash In / Paid ({currencySymbol})</Label>
                    <Input
                      id="cashIn"
                      type="number"
                      min="0"
                      value={cashIn}
                      onChange={(e) => setCashIn(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>
              </div>

              {/* Summary Block */}
              <div className="bg-gray-50 dark:bg-gray-950 p-6 rounded-xl border border-gray-150 dark:border-gray-900 flex flex-col justify-between">
                <div className="space-y-3">
                  <h4 className="text-md font-bold text-gray-900 dark:text-white border-b pb-2 mb-2">Invoice Summary</h4>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal:</span>
                    <span className="font-medium">{currencySymbol}{subtotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Maintenance:</span>
                    <span className="font-medium">+ {currencySymbol}{serviceCharge.toLocaleString()}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
                      <span>Discount ({discountType === "percentage" ? `${discountValue}%` : "Fixed"}):</span>
                      <span>- {currencySymbol}{discount.toLocaleString()}</span>
                    </div>
                  )}
                  {prevDue > 0 && (
                    <div className="flex justify-between text-sm text-rose-600 dark:text-rose-400">
                      <span>Previous Due:</span>
                      <span>+ {currencySymbol}{prevDue.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-gray-900 dark:text-white border-t pt-2 mt-2">
                    <span>Grand Total:</span>
                    <span>{currencySymbol}{gTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>Paid Amount:</span>
                    <span>{currencySymbol}{cashIn.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-lg font-extrabold text-rose-600 dark:text-rose-400 border-t border-dashed pt-2 mt-2">
                    <span>Current Due:</span>
                    <span>{currencySymbol}{currentBillDue.toLocaleString()}</span>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between text-sm">
                  <span>Calculated Status:</span>
                  <Badge variant={calculatedStatus === "Paid" ? "default" : "destructive"}>
                    {calculatedStatus}
                  </Badge>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white" disabled={formLoading}>
                {formLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {editingBill ? "Save Changes" : "Create Invoice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Detail / Print Dialog */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="sm:max-w-3xl w-full max-h-[90vh] overflow-y-auto">
          <div className="flex justify-end gap-2 mb-4 no-print">
            <Button onClick={printInvoice} className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Print Invoice
            </Button>
            <Button variant="outline" onClick={() => setIsViewOpen(false)}>Close</Button>
          </div>

          <div id="invoice-print-area" className="p-8 bg-white text-gray-900 border rounded-lg shadow-sm">
            <div className="flex justify-between items-start border-b pb-6 mb-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <img src="/Jia-Pixel-Logo.svg" alt="Jia Pixel Logo" className="w-10 h-10 object-contain" />
                  <span className="text-3xl font-extrabold text-primary tracking-tight">JIA<span className="text-gray-800 text-lg font-bold ml-1">Pixel</span></span>
                </div>
                <p className="text-sm text-gray-500 mt-1">Premium Web Solutions & Digital Services</p>
              </div>
              <div className="text-right">
                <h2 className="text-xl font-bold uppercase text-gray-700">INVOICE</h2>
                <p className="text-lg font-bold text-gray-900 mt-1">#${selectedBill?.invoiceNo}</p>
                <p className="text-sm text-gray-500 mt-1">Date: {selectedBill?.date ? new Date(selectedBill.date).toLocaleDateString() : ""}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 mb-8 text-sm">
              <div>
                <h3 className="font-bold text-gray-700 uppercase tracking-wider mb-2">Billing To:</h3>
                <div className="font-bold text-base text-gray-900">{selectedBill?.clientName}</div>
                {selectedBill?.businessName && <div className="font-semibold text-gray-700">{selectedBill.businessName}</div>}
                <div>Email: {selectedBill?.clientEmail}</div>
                <div>WhatsApp: <a href={`https://wa.me/${cleanWhatsApp(selectedBill?.clientPhone)}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">{selectedBill?.clientPhone}</a></div>
                <div>Address: {selectedBill?.clientAddress}</div>
              </div>
              <div className="text-right">
                <h3 className="font-bold text-gray-700 uppercase tracking-wider mb-2">Service Provider:</h3>
                <div className="font-semibold text-gray-900">Jiapixel</div>
                <div>Email: <a href="mailto:mail.jiapixel@gmail.com" className="text-blue-600 hover:underline">mail.jiapixel@gmail.com</a></div>
                <div>WhatsApp: <a href="https://wa.me/8801919011101" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">8801919011101</a></div>
                <div>Website: <a href="https://www.jiapixel.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">www.jiapixel.com</a></div>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm mb-8">
              <thead>
                <tr className="border-b-2 border-gray-200 bg-gray-50 text-gray-700 font-bold">
                  <th className="py-2.5 px-3">Service Details</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {selectedBill?.items?.map((item: any, idx: number) => (
                  <tr key={idx} className="">
                    <td className="py-3 px-3 font-medium text-gray-900">
                      {item.link ? (
                        <a
                          href={item.link.startsWith("http") ? item.link : `https://${item.link}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline inline-flex items-center gap-1"
                        >
                          {item.name}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        item.name
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">{getCurrencySymbol(selectedBill?.currency)}{item.price?.toLocaleString()}</td>
                    <td className="py-3 px-3 text-center">{item.quantity}</td>
                    <td className="py-3 px-3 text-right font-semibold">{getCurrencySymbol(selectedBill?.currency)}{(item.price * item.quantity)?.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end text-sm">
              <div className="w-80 space-y-2 border-t pt-4">
                <div className="flex justify-between">
                  <span className="text-gray-500">Subtotal:</span>
                  <span className="font-semibold">{getCurrencySymbol(selectedBill?.currency)}{selectedBill?.subtotal?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Maintenance:</span>
                  <span className="font-semibold">+ {getCurrencySymbol(selectedBill?.currency)}{selectedBill?.serviceCharge?.toLocaleString()}</span>
                </div>
                {selectedBill?.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount:</span>
                    <span>- {getCurrencySymbol(selectedBill?.currency)}{selectedBill?.discount?.toLocaleString()}</span>
                  </div>
                )}
                {selectedBill?.prevDue > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Previous Due:</span>
                    <span>+ {getCurrencySymbol(selectedBill?.currency)}{selectedBill?.prevDue?.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between border-t-2 border-double border-gray-300 pt-2 text-base font-bold text-gray-900">
                  <span>Grand Total:</span>
                  <span>{getCurrencySymbol(selectedBill?.currency)}{selectedBill?.gTotal?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Amount Paid:</span>
                  <span>{getCurrencySymbol(selectedBill?.currency)}{selectedBill?.cashIn?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-600 font-bold border-t border-dashed pt-1.5 text-lg">
                  <span>Current Due:</span>
                  <span>{getCurrencySymbol(selectedBill?.currency)}{selectedBill?.currentBillDue?.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {selectedBill?.renewDate && (
              <div className="mt-12 border-t pt-6 text-center text-xs text-gray-500 flex flex-col gap-1">
                <p className="text-blue-600 font-bold tracking-wider">
                  <span className="uppercase">Next Renewal Date:</span> {formatRenewalDate(selectedBill.renewDate)}
                </p>
                {selectedBill.renewFee > 0 && (
                  <p className="text-gray-600 font-semibold">
                    Renewal Price: {getCurrencySymbol(selectedBill.currency)}{selectedBill.renewFee.toLocaleString()}
                  </p>
                )}
              </div>
            )}
          </div>

          {selectedBill?.adminNote && (
            <div className="mt-4 p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg no-print">
              <h4 className="text-sm font-bold text-amber-800 dark:text-amber-400 mb-1">Internal Admin Note (Hidden from Client)</h4>
              <p className="text-sm text-amber-700 dark:text-amber-300 whitespace-pre-wrap">{selectedBill.adminNote}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment & Transaction History Modal */}
      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <History className="w-5 h-5 text-primary" />
              <span>Payment &amp; Transaction History</span>
              {historyBill && (
                <Badge variant="secondary" className="font-mono">
                  #{historyBill.invoiceNo}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          {historyBill && (
            <div className="space-y-4 py-1">
              {/* Client & Collect CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border bg-muted/30">
                <div>
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-primary" />
                    <span className="font-bold text-base">{historyBill.clientName}</span>
                    <Badge variant={historyBill.status === "Paid" ? "default" : "destructive"}>
                      {historyBill.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-3">
                    <span>{historyBill.clientPhone}</span>
                    <span>• Bill Date: {new Date(historyBill.date || historyBill.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
                {Number(historyBill.currentBillDue || 0) > 0 && (
                  <Button
                    type="button"
                    onClick={() => openCollectPaymentModal(historyBill)}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <CreditCard className="w-4 h-4" />
                    Collect Next Payment
                  </Button>
                )}
              </div>

              {/* 3 Summary Cards */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl border bg-card">
                  <div className="text-[10px] font-bold uppercase text-muted-foreground">Grand Total</div>
                  <div className="text-xl font-extrabold mt-0.5">
                    {getCurrencySymbol(historyBill.currency)}
                    {Number(historyBill.gTotal || historyBill.total || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl border bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900">
                  <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                    Total Paid (Cash-In)
                  </div>
                  <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {getCurrencySymbol(historyBill.currency)}
                    {Number(historyBill.cashIn || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl border bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
                  <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                    Remaining Due
                  </div>
                  <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                    {getCurrencySymbol(historyBill.currency)}
                    {Number(historyBill.currentBillDue || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              {(() => {
                const gTot = Number(historyBill.gTotal || historyBill.total || 0);
                const paid = Number(historyBill.cashIn || 0);
                const pct = gTot > 0 ? Math.min(100, Math.round((paid / gTot) * 100)) : 100;
                return (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-muted-foreground">Payment Progress</span>
                      <span className="font-bold text-primary">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Installments */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold">
                    Payment Installments ({historyInstallments.length})
                  </span>
                  <span className="text-xs text-muted-foreground">Step-by-step transaction logs</span>
                </div>

                {historyLoading ? (
                  <div className="py-8 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  </div>
                ) : historyInstallments.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed text-sm text-muted-foreground">
                    No payment installments recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {historyInstallments.map((inst: any, i: number) => (
                      <div
                        key={inst.txId || i}
                        className="p-3 rounded-xl border bg-card flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                            #{inst.installmentNo}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-sm">{inst.description}</span>
                              {i === 0 && (
                                <Badge variant="secondary" className="text-[10px] h-5 bg-emerald-100 text-emerald-700">
                                  Latest
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-[10px] h-5">
                                {inst.method}
                              </Badge>
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {new Date(inst.date).toLocaleString()} • Remaining Due:{" "}
                              <span className="text-rose-500 font-semibold">
                                {getCurrencySymbol(historyBill.currency)}
                                {Number(inst.remainingDueAfter || 0).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="font-bold text-emerald-600 text-sm">
                              + {getCurrencySymbol(historyBill.currency)}
                              {Number(inst.amount || 0).toLocaleString()}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Total paid so far: {getCurrencySymbol(historyBill.currency)}
                              {Number(inst.cumulativePaid || 0).toLocaleString()}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1.5 h-8"
                            onClick={() =>
                              generatePaymentReceiptPDF(
                                historyBill,
                                {},
                                inst.amount,
                                inst.date,
                                inst.txId
                              )
                            }
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Receipt
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter className="flex justify-between sm:justify-between pt-2 border-t">
                <Button type="button" variant="outline" onClick={() => setIsHistoryOpen(false)}>
                  Close
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsHistoryOpen(false);
                    setSelectedBill(historyBill);
                    setIsViewOpen(true);
                  }}
                  className="gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  View Full Bill
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Collect Next Payment Modal */}
      <Dialog open={isCollectOpen} onOpenChange={setIsCollectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Collect Payment — #{historyBill?.invoiceNo}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCollectPaymentSubmit} className="space-y-4 py-2">
            <div className="p-3 rounded-lg bg-muted/40 border text-xs flex justify-between">
              <span>Remaining Due:</span>
              <strong className="text-rose-600">
                {getCurrencySymbol(historyBill?.currency)}
                {Number(historyBill?.currentBillDue || 0).toLocaleString()}
              </strong>
            </div>
            <div className="space-y-1.5">
              <Label>Payment Amount *</Label>
              <Input
                type="number"
                min={1}
                value={collectAmount}
                onChange={(e) => setCollectAmount(Math.max(0, Number(e.target.value)))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <Select value={collectMethod} onValueChange={setCollectMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash in Hand</SelectItem>
                  <SelectItem value="bKash">bKash</SelectItem>
                  <SelectItem value="Nagad">Nagad</SelectItem>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Card">Card / Online</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Note (Optional)</Label>
              <Input
                placeholder="e.g., 2nd installment via bKash"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCollectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={collectLoading}>
                {collectLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
