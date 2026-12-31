"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { PhoneCompanionButton, ClickToCallButton, ClickToSmsButton } from "@/components/admin/PhoneCallCompanion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Input,
} from "@/components/ui/input";
import {
  Label,
} from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  MoreHorizontal,
  Mail,
  Phone,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Clock,
  MessageCircle,
  Zap,
  XCircle,
  Copy,
  Search,
  Filter,
  RefreshCw,
  MessageSquare,
  Eye,
  Plus,
  Calendar,
  ChevronDown,
  FileText,
  Wallet,
  X,
  Edit,
  Download,
  StickyNote
} from "lucide-react";
import { toast } from "sonner";
import Pagination from "@/components/ui/Pagination";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { NotificationSettingsDialog } from "@/components/admin/NotificationSettingsDialog";

type RequestStatus = "requested" | "lead" | "real" | "need contact" | "contacted" | "confirm" | "need to contact again" | "ordered" | "processing" | "ready to deliver" | "delivered" | "due" | "paid" | "client" | "canceled" | "fake" | "interested" | "hot" | "need followup" | "a" | "b" | "c" | "d";

interface LandingRequest {
  _id: string;
  name: string;
  email: string;
  phone: string;
  status: RequestStatus;
  source: string;
  price: number;
  details?: string;
  projectTitle?: string;
  proposalUrl?: string;
  freeOffered: boolean;
  contactedToday: boolean;
  quickNote?: string;
  credential?: string;
  lastContacted?: string;
  paymentNumber?: string;
  payment?: number;
  renewFee?: number;
  renewDate?: string;
  purchaseEventSent?: boolean;
  purchaseEventSentAt?: string;
  isRepeat?: boolean;
  isDuplicate?: boolean;
  repeatCount?: number;
  billSummary?: {
    count: number;
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    latestInvoiceNo?: string;
    bills: Array<{
      _id: string;
      invoiceNo: string;
      gTotal: number;
      cashIn: number;
      currentBillDue: number;
      status: string;
      currency: string;
      shareUrl: string;
    }>;
  };
  createdAt: string;
  updatedAt: string;
}

const statusOptions: { value: RequestStatus; label: string; color: string }[] = [
  { value: "requested", label: "Requested", color: "bg-slate-500" },
  { value: "lead", label: "Lead", color: "bg-indigo-600" },
  { value: "real", label: "Real", color: "bg-emerald-600" },
  { value: "need contact", label: "Need contact", color: "bg-red-700" },
  { value: "contacted", label: "Contacted", color: "bg-emerald-700" },
  { value: "confirm", label: "Confirm", color: "bg-sky-200 text-sky-800" },
  { value: "need to contact again", label: "Need contact again", color: "bg-purple-700" },
  { value: "ordered", label: "Ordered", color: "bg-amber-900" },
  { value: "processing", label: "Processing", color: "bg-orange-900" },
  { value: "ready to deliver", label: "Ready to Deliver", color: "bg-cyan-600" },
  { value: "delivered", label: "Delivered", color: "bg-blue-800" },
  { value: "due", label: "Due", color: "bg-zinc-600" },
  { value: "paid", label: "Paid", color: "bg-green-500" },
  { value: "client", label: "Client", color: "bg-pink-600" },
  { value: "canceled", label: "Canceled", color: "bg-red-600" },
  { value: "fake", label: "Fake", color: "bg-red-900" },
  { value: "interested", label: "Interested", color: "bg-rose-600" },
  { value: "need followup", label: "Need Followup", color: "bg-amber-600" },
];

const sourceOptions = [
  { value: "ecommerce-landing-page", label: "Landing Page" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "facebook", label: "Facebook" },
  { value: "ecommerce-small-business", label: "Ecommerce Small Business" },
  { value: "ecommerce-sticky-cta", label: "Ecommerce Sticky CTA" },
];

function NoteEditorModal({
  open,
  onOpenChange,
  config,
  isSubmitting,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: { id: string; type: "quickNote" | "credential"; value: string; title: string } | null;
  isSubmitting: boolean;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(config?.value || "");

  useEffect(() => {
    if (open) {
      setDraft(config?.value || "");
    }
  }, [open, config?.id, config?.type, config?.value]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{config?.title}</DialogTitle>
          <DialogDescription>
            View or edit the {config?.title.toLowerCase()} for this customer.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <Textarea
            className="min-h-[150px] resize-none"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Enter ${config?.title.toLowerCase()} here...`}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => onSave(draft)} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ManageRequestsClient = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [requests, setRequests] = useState<LandingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState({
    id: "",
    name: "",
    phone: "",
    email: "",
    projectTitle: "",
    proposalUrl: "",
    payment: "",
    renewFee: "",
    renewDate: "",
  });
  const [selectedRequest, setSelectedRequest] = useState<LandingRequest | null>(null);
  const [projectTitle, setProjectTitle] = useState("");
  const [proposalUrl, setProposalUrl] = useState("");
  const [payment, setPayment] = useState("");
  const [renewFee, setRenewFee] = useState("");
  const [renewDate, setRenewDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});

  const handleEditClick = (request: LandingRequest) => {
    setEditFormData({
      id: request._id,
      name: request.name || "",
      phone: request.phone || "",
      email: request.email || "",
      projectTitle: request.projectTitle || "",
      proposalUrl: request.proposalUrl || "",
      payment: (request.payment !== undefined && request.payment !== null) ? request.payment.toString() : "",
      renewFee: (request.renewFee !== undefined && request.renewFee !== null) ? request.renewFee.toString() : "",
      renewDate: request.renewDate ? new Date(request.renewDate).toISOString().split('T')[0] : "",
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/landing-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editFormData.id,
          name: editFormData.name,
          phone: editFormData.phone,
          email: editFormData.email,
          projectTitle: editFormData.projectTitle,
          proposalUrl: editFormData.proposalUrl,
          payment: editFormData.payment ? Number(editFormData.payment) : null,
          renewFee: editFormData.renewFee ? Number(editFormData.renewFee) : null,
          renewDate: editFormData.renewDate || null,
        }),
      });

      if (res.ok) {
        toast.success("Request updated successfully");
        setRequests(prev => prev.map(req => req._id === editFormData.id ? { 
          ...req, 
          name: editFormData.name, 
          phone: editFormData.phone, 
          email: editFormData.email,
          projectTitle: editFormData.projectTitle,
          proposalUrl: editFormData.proposalUrl,
          payment: editFormData.payment ? Number(editFormData.payment) : undefined,
          renewFee: editFormData.renewFee ? Number(editFormData.renewFee) : undefined,
          renewDate: editFormData.renewDate || undefined,
        } : req));
        setIsEditModalOpen(false);
      } else {
        toast.error("Failed to update request");
      }
    } catch (error) {
      console.error("Error updating request:", error);
      toast.error("An error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [newRequestData, setNewRequestData] = useState({
    name: "",
    email: "",
    phone: "",
    source: "whatsapp",
    price: 3500,
    details: "",
    status: "need contact" as RequestStatus
  });

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [noteModalConfig, setNoteModalConfig] = useState<{
    id: string;
    type: "quickNote" | "credential";
    value: string;
    title: string;
  } | null>(null);

  const tableRef = useRef<HTMLDivElement>(null);

  const currentPage = parseInt(searchParams.get("page") || "1");
  const [totalPages, setTotalPages] = useState(1);
  const [totalRequests, setTotalRequests] = useState(0);
  const [grandTotalRequests, setGrandTotalRequests] = useState(0);
  const [searchTerm, setSearchTerm] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  const [sourceFilter, setSourceFilter] = useState(searchParams.get("source") || "all");
  const [filterLastContacted, setFilterLastContacted] = useState(searchParams.get("filterLastContacted") || "all");

  // Date range states (defaults to current month)
  const getInitialDates = useCallback(() => {
    const now = new Date();
    const startYear = now.getFullYear();
    const startMonth = String(now.getMonth() + 1).padStart(2, "0");
    const defaultStart = `${startYear}-${startMonth}-01`;
    
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const defaultEnd = `${startYear}-${startMonth}-${String(lastDay).padStart(2, "0")}`;
    
    return { defaultStart, defaultEnd };
  }, []);

  const { defaultStart, defaultEnd } = getInitialDates();
  
  const [startDate, setStartDate] = useState(searchParams.get("startDate") || defaultStart);
  const [endDate, setEndDate] = useState(searchParams.get("endDate") || defaultEnd);

  const [useDateRange, setUseDateRange] = useState(() => {
    const param = searchParams.get("useDateRange");
    if (param === "false") return false;
    return true;
  });

  const handleUseDateRangeChange = (checked: boolean) => {
    setUseDateRange(checked);
    updateQueryParams({ useDateRange: checked ? null : "false", page: "1" });
  };

  const updateQueryParams = useCallback((params: Record<string, string | null>) => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));

    Object.entries(params).forEach(([key, value]) => {
      if (value === null || value === "" || value === "all") {
        current.delete(key);
      } else {
        current.set(key, value);
      }
    });

    const search = current.toString();
    const query = search ? `?${search}` : "";
    if (search !== searchParams.toString()) {
      router.push(`${pathname}${query}`);
    }
  }, [pathname, router, searchParams]);

  // Debounce search term changes
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  // Update query params when debounced search term changes (with difference guard check)
  useEffect(() => {
    const currentSearch = searchParams.get("search") || "";
    if (debouncedSearch !== currentSearch) {
      updateQueryParams({ search: debouncedSearch, page: "1" });
    }
  }, [debouncedSearch, searchParams, updateQueryParams]);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        search: debouncedSearch,
        status: statusFilter === "all" ? "" : statusFilter,
        source: sourceFilter === "all" ? "" : sourceFilter,
        filterLastContacted: filterLastContacted === "all" ? "" : filterLastContacted,
        startDate,
        endDate,
        filterDateRange: useDateRange ? "true" : "false",
      });

      const res = await fetch(`/api/landing-requests?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        console.log("Pagination API response:", data.pagination);
        setRequests(data.requests);
        setStatusCounts(data.statusCounts || {});
        setTotalPages(data.pagination.totalPages);
        setTotalRequests(data.pagination.total || 0);
        setGrandTotalRequests(data.pagination.grandTotal || 0);
        if (data.pagination.page && data.pagination.page !== currentPage) {
          updateQueryParams({ page: data.pagination.page <= 1 ? null : String(data.pagination.page) });
        }
      } else {
        toast.error("Failed to fetch requests");
      }
    } catch (error: any) {
      console.error("Error fetching requests:", error);
      toast.error(`An error occurred while fetching requests`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [currentPage, statusFilter, sourceFilter, filterLastContacted, startDate, endDate, debouncedSearch, useDateRange]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    updateQueryParams({ search: searchTerm, page: "1" });
    setDebouncedSearch(searchTerm);
  };

  const handleStatusChange = async (id: string, status: string, additionalData = {}) => {
    try {
      const res = await fetch("/api/landing-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, ...additionalData }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.purchaseCapiSent) {
          toast.success("Status Real করা হয়েছে এবং Facebook-এ Purchase ইভেন্ট পাঠানো হয়েছে!");
        } else if (data.purchaseCapiAlreadySent) {
          toast.success("Status Real করা হয়েছে (Purchase ইভেন্ট আগেই পাঠানো ছিল)");
        } else if (status === "real" && data.purchaseCapiError) {
          toast.warning(`Status Real হয়েছে, তবে FB Purchase পাঠানো যায়নি: ${data.purchaseCapiError}`);
        } else {
          toast.success(`Status updated to ${status}`);
        }
        const prevReq = requests.find(r => r._id === id);
        if (prevReq && prevReq.status !== status) {
          const oldKey = prevReq.status === "hot" ? "interested" : prevReq.status;
          const newKey = status === "hot" ? "interested" : status;
          setStatusCounts(prev => ({
            ...prev,
            [oldKey]: Math.max(0, (prev[oldKey] || 0) - 1),
            [newKey]: (prev[newKey] || 0) + 1,
          }));
        }
        setRequests(prev => prev.map(req => req._id === id ? {
          ...req,
          status: status as RequestStatus,
          ...additionalData,
          purchaseEventSent: data.purchaseEventSent ?? req.purchaseEventSent,
          purchaseEventSentAt: data.purchaseEventSentAt ?? req.purchaseEventSentAt,
        } : req));
        setIsConfirmModalOpen(false);
      } else {
        toast.error("Failed to update status");
      }
    } catch (error: any) {
      console.error("Error updating status:", error);
      toast.error(`An error occurred while updating status`);
    }
  };

  const handleUpdateField = async (id: string, fields: Record<string, any>) => {
    try {
      const res = await fetch("/api/landing-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...fields }),
      });

      if (res.ok) {
        setRequests(prev => prev.map(req => req._id === id ? { ...req, ...fields } : req));
        toast.success(`Updated successfully`);
      } else {
        toast.error(`Failed to update`);
      }
    } catch (error) {
      toast.error("An error occurred");
    }
  };

  const openConfirmModal = (request: LandingRequest) => {
    setSelectedRequest(request);
    setProjectTitle(request.projectTitle || `Ecommerce Website - ${request.name}`);
    setProposalUrl(request.proposalUrl || "");
    setPayment(request.payment !== undefined && request.payment !== null ? request.payment.toString() : "");
    setRenewFee(request.renewFee !== undefined && request.renewFee !== null ? request.renewFee.toString() : "");
    setRenewDate(request.renewDate ? new Date(request.renewDate).toISOString().split('T')[0] : "");
    setIsConfirmModalOpen(true);
  };

  const handleConfirmSubmit = () => {
    if (!selectedRequest) return;
    if (!projectTitle) {
      toast.error("Project Title is required");
      return;
    }
    setIsSubmitting(true);
    handleStatusChange(selectedRequest._id, "confirm", {
      projectTitle,
      proposalUrl,
      payment: payment ? Number(payment) : undefined,
      renewFee: renewFee ? Number(renewFee) : undefined,
      renewDate: renewDate || undefined
    });
    setIsSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this request?")) {
      try {
        const res = await fetch(`/api/landing-requests?id=${id}`, {
          method: "DELETE",
        });

        if (res.ok) {
          toast.success("Request deleted successfully");
          fetchRequests();
        } else {
          toast.error("Failed to delete request");
        }
      } catch (error) {
        toast.error("An error occurred while deleting the request");
      }
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label} copied to clipboard!`);
    }).catch(() => {
      toast.error("Failed to copy text");
    });
  };

  const openNoteModal = (request: LandingRequest, type: "quickNote" | "credential") => {
    setNoteModalConfig({
      id: request._id,
      type,
      value: (request as any)[type] || "",
      title: type === "quickNote" ? "Admin Internal Note" : "Credential"
    });
    setIsNoteModalOpen(true);
  };

  const handleSaveNote = async (value: string) => {
    if (!noteModalConfig) return;
    setIsSubmitting(true);
    await handleUpdateField(noteModalConfig.id, { [noteModalConfig.type]: value });
    setIsNoteModalOpen(false);
    setIsSubmitting(false);
  };



  const handleAddRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRequestData.phone) {
      toast.error("Phone number is required");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/landing-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRequestData),
      });

      if (res.ok) {
        toast.success("Request added successfully");
        setIsAddModalOpen(false);
        setNewRequestData({
          name: "",
          email: "",
          phone: "",
          source: "whatsapp",
          price: 3500,
          details: "",
          status: "need contact"
        });
        fetchRequests();
      } else {
        const error = await res.json();
        toast.error(error.message || "Failed to add request");
      }
    } catch (error) {
      toast.error("An error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };
  const isOldContact = (date?: string) => {
    if (!date) return true;
    const lastDate = new Date(date);
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    return lastDate < ninetyDaysAgo;
  };

  const [isExporting, setIsExporting] = useState(false);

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

  const handleExportRequestsCSV = async (mode: "filtered" | "genuine" | "real_paid" | "fake" | "all") => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        export: "true",
        exportMode: mode,
      });
      if (mode === "filtered") {
        params.set("search", debouncedSearch);
        params.set("status", statusFilter === "all" ? "" : statusFilter);
        params.set("source", sourceFilter === "all" ? "" : sourceFilter);
        params.set("filterLastContacted", filterLastContacted === "all" ? "" : filterLastContacted);
        params.set("startDate", startDate);
        params.set("endDate", endDate);
        params.set("filterDateRange", useDateRange ? "true" : "false");
      }

      const res = await fetch(`/api/landing-requests?${params.toString()}`);
      if (!res.ok) {
        toast.error("লিড এক্সপোর্ট করতে সমস্যা হয়েছে।");
        return;
      }

      const data = await res.json();
      const rawLeads = Array.isArray(data.requests) ? data.requests : [];

      // Deduplicate by normalized phone or lowercase email
      const leadMap = new Map<string, {
        email: string;
        phone: string;
        fn: string;
        ln: string;
        value: number;
        status: string;
        source: string;
      }>();

      for (const lead of rawLeads) {
        const email = String(lead.email || "").trim().toLowerCase();
        const phone = normalizePhoneForMeta(lead.phone);
        const key = phone || email;
        if (!key) continue;

        const fullName = String(lead.name || "").trim();
        const parts = fullName.split(/\s+/).filter(Boolean);
        const fn = parts[0] || "";
        const ln = parts.length > 1 ? parts.slice(1).join(" ") : "";

        const existing = leadMap.get(key);
        if (!existing) {
          leadMap.set(key, {
            email,
            phone,
            fn,
            ln,
            value: Number(lead.price || 3500),
            status: lead.status || "",
            source: lead.source || "",
          });
        } else {
          if (!existing.email && email) existing.email = email;
          if (!existing.phone && phone) existing.phone = phone;
        }
      }

      const uniqueLeads = Array.from(leadMap.values());
      if (uniqueLeads.length === 0) {
        toast.error("ডাউনলোড করার মতো কোনো লিড পাওয়া যায়নি।");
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

      const headers = ["email", "phone", "fn", "ln", "country", "value", "status", "source"];
      const rows = uniqueLeads.map((l) => [
        escapeCsv(l.email),
        escapeCsv(formatPhoneForCsv(l.phone)),
        escapeCsv(l.fn),
        escapeCsv(l.ln),
        "BD",
        escapeCsv(l.value),
        escapeCsv(l.status),
        escapeCsv(l.source),
      ].join(","));

      const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const today = new Date().toISOString().split("T")[0];
      const labelMap = {
        filtered: "filtered-leads",
        genuine: "all-genuine-leads",
        real_paid: "real-and-paid-leads",
        fake: "fake-leads-exclusion",
        all: "all-leads",
      };
      link.href = url;
      link.setAttribute("download", `jiapixel-${labelMap[mode]}-${today}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`${uniqueLeads.length} জন ইউনিক লিডের CSV ডাউনলোড হয়েছে!`);
    } catch (err) {
      console.error("Export leads error:", err);
      toast.error("CSV ডাউনলোড করতে সমস্যা হয়েছে।");
    } finally {
      setIsExporting(false);
    }
  };

  if (loading && requests.length === 0) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <span className="ml-4 font-medium">Loading requests...</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 md:space-y-4 -mx-[14px] md:mx-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl md:text-3xl font-bold whitespace-nowrap truncate">Landing Page Requests</h1>
          <p className="text-xs sm:text-sm text-muted-foreground font-medium mt-1">
            Showing <span className="font-bold text-foreground">{totalRequests}</span> matching requests out of <span className="font-bold text-foreground">{grandTotalRequests}</span> total leads
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <PhoneCompanionButton />
          <NotificationSettingsDialog />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                disabled={isExporting}
                className="h-9 gap-1.5 border-emerald-600/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-semibold text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                {isExporting ? "Exporting..." : "Export CSV"}
                <ChevronDown className="w-3 h-3 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onClick={() => handleExportRequestsCSV("filtered")} className="cursor-pointer text-xs">
                Current Filter Leads (Meta CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportRequestsCSV("genuine")} className="cursor-pointer text-xs">
                All Genuine Leads — Excl. Fake (Meta CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportRequestsCSV("real_paid")} className="cursor-pointer text-xs">
                All Real / Paid / Confirm Leads (Meta CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportRequestsCSV("fake")} className="cursor-pointer text-xs text-rose-600 dark:text-rose-400">
                Fake Leads Only (Exclusion CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportRequestsCSV("all")} className="cursor-pointer text-xs font-semibold">
                All Leads — Everything (Meta CSV)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => setIsAddModalOpen(true)} className="gap-2 h-9">
            <Plus className="w-4 h-4" /> Add
          </Button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-card p-3 rounded-xl border border-border shadow-sm flex flex-col gap-2">
        {/* Row 1: Search + Date + Status + Source */}
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="w-full max-w-[190px] relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-7 w-full h-8 text-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  updateQueryParams({ search: "", page: "1" });
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <div className="flex items-center gap-1.5">
            <Checkbox
              id="use-date-range"
              checked={useDateRange}
              onCheckedChange={(checked) => handleUseDateRangeChange(!!checked)}
            />
            <Label htmlFor="use-date-range" className="text-xs font-medium cursor-pointer select-none">
              Filter by Date
            </Label>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={startDate}
              disabled={!useDateRange}
              onChange={(e) => {
                const val = e.target.value;
                setStartDate(val);
                updateQueryParams({ startDate: val, page: "1" });
              }}
              className="w-[115px] h-8 px-1.5 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <span className={`text-xs font-medium ${!useDateRange ? "opacity-50" : ""}`}>to</span>
            <Input
              type="date"
              value={endDate}
              disabled={!useDateRange}
              onChange={(e) => {
                const val = e.target.value;
                setEndDate(val);
                updateQueryParams({ endDate: val, page: "1" });
              }}
              className="w-[115px] h-8 px-1.5 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Label htmlFor="source-filter" className="text-xs whitespace-nowrap">Source:</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-[110px] justify-between bg-card border-border h-8 px-2 text-xs font-normal">
                  <span className="truncate">
                    {sourceFilter === "all" || sourceFilter === ""
                      ? "All Sources"
                      : sourceFilter.split(',').length === 1
                        ? sourceOptions.find(o => o.value === sourceFilter)?.label || "Selected"
                        : `${sourceFilter.split(',').length} selected`}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[180px] p-2">
                <DropdownMenuCheckboxItem
                  checked={sourceFilter === "all" || sourceFilter === ""}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={() => {
                    setSourceFilter("all");
                    updateQueryParams({ source: "all", page: "1" });
                  }}
                  className="text-xs"
                >
                  All Sources
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <div className="max-h-[250px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-gray-200">
                  {sourceOptions.map((opt) => {
                    const currentSources = sourceFilter === "all" || sourceFilter === "" ? [] : sourceFilter.split(',');
                    const isChecked = currentSources.includes(opt.value);
                    return (
                      <DropdownMenuCheckboxItem
                        key={opt.value}
                        checked={isChecked}
                        onSelect={(e) => e.preventDefault()}
                        onCheckedChange={(checked) => {
                          let newSources = [...currentSources];
                          if (checked) {
                            newSources.push(opt.value);
                          } else {
                            newSources = newSources.filter(s => s !== opt.value);
                          }

                          const newVal = newSources.length === 0 ? "all" : newSources.join(',');
                          setSourceFilter(newVal);
                          updateQueryParams({ source: newVal, page: "1" });
                        }}
                        className="text-xs"
                      >
                        {opt.label}
                      </DropdownMenuCheckboxItem>
                    )
                  })}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Button className="w-full h-7 mt-1 cursor-pointer text-xs" variant="default" size="sm">
                    OK
                  </Button>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="flex items-center gap-1.5">
            <Label htmlFor="last-contacted-filter" className="text-xs whitespace-nowrap">Need Contact:</Label>
            <Select
              value={filterLastContacted}
              onValueChange={(val) => {
                setFilterLastContacted(val);
                updateQueryParams({ filterLastContacted: val === "all" ? null : val, page: "1" });
              }}
            >
              <SelectTrigger id="last-contacted-filter" className="w-[150px] bg-card border-border h-8 px-2 text-xs font-normal">
                <SelectValue placeholder="Select contact status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Any last contact time</SelectItem>
                <SelectItem value="7" className="text-xs">Not contacted over 7 days</SelectItem>
                <SelectItem value="30" className="text-xs">Not contacted over 30 days</SelectItem>
                <SelectItem value="90" className="text-xs">Not contacted over 90 days</SelectItem>
                <SelectItem value="never" className="text-xs">Never contacted</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button variant="outline" size="icon" onClick={fetchRequests} title="Refresh data" className="h-8 w-8">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Compact Status Filter Tabs with Counts */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            updateQueryParams({ status: "all", page: "1" });
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
            statusFilter === "all" || statusFilter === ""
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-foreground border-border hover:bg-muted/70"
          }`}
        >
          <span>All</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-4 ${
              statusFilter === "all" || statusFilter === ""
                ? "bg-primary-foreground/20 text-primary-foreground"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {statusCounts.all ?? grandTotalRequests}
          </span>
        </button>

        {statusOptions.map((opt) => {
          const activeList = statusFilter === "all" || statusFilter === "" ? [] : statusFilter.split(',').filter(Boolean);
          const isActive = activeList.includes(opt.value);
          const count = statusCounts[opt.value] || 0;

          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                const nextList = isActive
                  ? activeList.filter((s) => s !== opt.value)
                  : [...activeList, opt.value];
                const newVal = nextList.length === 0 ? "all" : nextList.join(',');
                setStatusFilter(newVal);
                updateQueryParams({ status: newVal, page: "1" });
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border whitespace-nowrap ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-card text-foreground border-border hover:bg-muted/70"
              }`}
            >
              <span>{opt.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-4 ${
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Mobile Card View (< md) */}
      <div className="md:hidden space-y-2">
        {requests.length === 0 ? (
          <div className="bg-card rounded-lg border border-border p-10 text-center text-muted-foreground flex flex-col items-center gap-2">
            <Clock className="w-8 h-8 opacity-25" />
            <p className="text-sm">No requests found matching your criteria.</p>
          </div>
        ) : (
          requests.map((request) => (
            <div
              key={`mobile-${request._id}`}
              className="bg-card rounded-xl border border-border shadow-sm p-3 space-y-2.5"
            >
              {/* Card Header: Name + Duplicate/Repeat + Price + Actions */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span
                    className={`font-bold text-sm leading-tight ${
                      request.isDuplicate
                        ? "text-destructive font-extrabold"
                        : request.isRepeat
                        ? "text-amber-600 dark:text-amber-400 font-extrabold"
                        : "text-foreground"
                    }`}
                  >
                    {request.name}
                  </span>
                  {request.isDuplicate ? (
                    <Badge
                      variant="destructive"
                      onClick={() => {
                        setSearchTerm(request.phone);
                        setUseDateRange(false);
                        updateQueryParams({ search: request.phone, useDateRange: "false", page: "1" });
                      }}
                      className="text-[10px] px-1.5 py-0 h-4 font-bold cursor-pointer shrink-0"
                    >
                      Duplicate{request.repeatCount && request.repeatCount > 1 ? ` (${request.repeatCount})` : ""}
                    </Badge>
                  ) : request.isRepeat ? (
                    <Badge
                      onClick={() => {
                        setSearchTerm(request.phone);
                        setUseDateRange(false);
                        updateQueryParams({ search: request.phone, useDateRange: "false", page: "1" });
                      }}
                      className="bg-amber-500 text-black hover:bg-amber-600 border-none text-[10px] px-1.5 py-0 h-4 font-bold cursor-pointer shrink-0"
                    >
                      Repeat{request.repeatCount && request.repeatCount > 1 ? ` (${request.repeatCount})` : ""}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {request.price ? (
                    <Badge
                      variant="secondary"
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                        request.price > 5000
                          ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                      }`}
                    >
                      ৳{request.price.toLocaleString()}
                    </Badge>
                  ) : null}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="h-7 w-7 p-0">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem
                        onClick={() => {
                          copyToClipboard(request.phone, "Phone number");
                          window.location.href = `tel:${(request.phone || "").replace(/[^0-9+]/g, "")}`;
                        }}
                        className="gap-2"
                      >
                        <Phone className="w-4 h-4 text-green-500" /> Call &amp; Copy
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => window.open(`mailto:${request.email}`)} className="gap-2">
                        <Mail className="w-4 h-4 text-blue-500" /> Email
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => openNoteModal(request, "quickNote")} className="gap-2">
                        <StickyNote className="w-4 h-4 text-amber-600" />
                        {request.quickNote?.trim() ? "Edit Admin Note" : "Add Admin Note"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleEditClick(request)} className="gap-2">
                        <Edit className="w-4 h-4 text-amber-500" /> Edit Details
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => handleDelete(request._id)} className="gap-2 text-destructive">
                        <Trash2 className="w-4 h-4" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Project Title / Proposal Link */}
              {request.projectTitle ? (
                <div className="text-xs font-medium">
                  {request.proposalUrl ? (
                    <a
                      href={request.proposalUrl.startsWith('http') ? request.proposalUrl : `https://${request.proposalUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline inline-flex items-center gap-1"
                    >
                      {request.projectTitle}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground">{request.projectTitle}</span>
                  )}
                </div>
              ) : request.proposalUrl ? (
                <div className="text-xs font-medium">
                  <a
                    href={request.proposalUrl.startsWith('http') ? request.proposalUrl : `https://${request.proposalUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Credential Link
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              ) : null}

              {/* Contact Info: Phone (Tap = Copy + Open Call Dialer), Email, Payment */}
              <div className="space-y-1 text-xs text-muted-foreground">
                <div className="flex flex-col gap-1">
                  {(request.phone || "")
                    .split(/[,/\n;]+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((phoneItem, idx) => {
                      const telClean = phoneItem.replace(/[^0-9+]/g, "");
                      return (
                        <div key={`m-${phoneItem}-${idx}`} className="flex items-center justify-between gap-2 bg-muted/40 rounded-lg px-2 py-1.5">
                          {telClean ? (
                            <a
                              href={`tel:${telClean}`}
                              onClick={() => copyToClipboard(phoneItem, "Phone number")}
                              className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary active:text-primary min-w-0"
                            >
                              <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span className="truncate">{phoneItem}</span>
                            </a>
                          ) : (
                            <span
                              onClick={() => copyToClipboard(phoneItem, "Phone number")}
                              className="inline-flex items-center gap-1.5 font-semibold text-foreground cursor-pointer min-w-0"
                            >
                              <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span className="truncate">{phoneItem}</span>
                            </span>
                          )}
                          <div className="flex items-center gap-1 shrink-0">
                            <ClickToCallButton
                              phone={phoneItem}
                              customerName={request.name}
                              leadId={request._id}
                              className="h-7 w-7"
                            />
                            <ClickToSmsButton
                              phone={phoneItem}
                              customerName={request.name}
                              leadId={request._id}
                              className="h-7 w-7"
                            />
                            <button
                              type="button"
                              onClick={() => copyToClipboard(phoneItem, "Phone number")}
                              title={`Copy ${phoneItem}`}
                              className="inline-flex items-center justify-center p-1.5 rounded-md bg-background border border-border text-muted-foreground hover:text-primary"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = phoneItem.trim();
                                if (trimmed.startsWith('@')) {
                                  const username = trimmed.slice(1).trim();
                                  if (!username) return;
                                  navigator.clipboard?.writeText(trimmed).catch(() => {});
                                  toast.success(`Copied ${trimmed} — opening WhatsApp`);
                                  window.open(`https://wa.me/${encodeURIComponent(username)}`, '_blank');
                                  return;
                                }
                                const cleanNum = trimmed.replace(/[^0-9]/g, '');
                                if (!cleanNum) return;
                                const waNum = cleanNum.startsWith('0') ? `88${cleanNum}` : cleanNum;
                                window.open(`https://wa.me/${waNum}`, '_blank');
                              }}
                              title={`Open ${phoneItem} in WhatsApp`}
                              className="inline-flex items-center justify-center p-1.5 rounded-md bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-600"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            {!phoneItem.trim().startsWith('@') && (
                              <a
                                href={`/admin/inbox?startPhone=${encodeURIComponent(phoneItem.trim())}&startName=${encodeURIComponent(request.name || '')}&startEmail=${encodeURIComponent(request.email || '')}&startBiz=${encodeURIComponent((request as any).businessName || '')}`}
                                title={`Chat with ${request.name || phoneItem} in Unified Inbox`}
                                className="inline-flex items-center justify-center p-1.5 rounded-md bg-primary/10 border border-primary/30 text-primary hover:bg-primary/20 transition-colors"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>

                {request.email && (
                  <div
                    onClick={() => copyToClipboard(request.email, "Email")}
                    className="flex items-center gap-1.5 hover:text-primary cursor-pointer pt-0.5"
                  >
                    <Mail className="w-3 h-3 shrink-0" />
                    <span className="truncate">{request.email}</span>
                  </div>
                )}

                {request.paymentNumber && (
                  <div
                    onClick={() => copyToClipboard(request.paymentNumber!, "Payment details")}
                    className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-500 cursor-pointer"
                  >
                    <Wallet className="w-3 h-3 shrink-0" />
                    <span className="truncate">{request.paymentNumber}</span>
                  </div>
                )}

                {/* Dates Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-500 font-medium">
                    <Calendar className="w-3 h-3 shrink-0" />
                    {new Date(request.createdAt).toLocaleDateString("en-GB")} •{" "}
                    {new Date(request.createdAt).toLocaleTimeString("en-US", {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </span>
                  <span className={`inline-flex items-center gap-1 ${isOldContact(request.lastContacted) ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
                    <Clock className="w-3 h-3 shrink-0" />
                    {request.lastContacted
                      ? new Date(request.lastContacted).toLocaleDateString("en-GB")
                      : "Never contacted"}
                  </span>
                </div>
              </div>

              {/* Bill Summary */}
              {request.billSummary && request.billSummary.count > 0 && (
                <div className="p-2 rounded-lg bg-muted/60 border border-border text-[11px] flex items-center justify-between gap-2 flex-wrap">
                  <a
                    href={`/bills/${encodeURIComponent(request.billSummary.latestInvoiceNo || "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3 shrink-0" />
                    {request.billSummary.count} {request.billSummary.count === 1 ? "Invoice" : "Invoices"}
                  </a>
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Paid: ৳{request.billSummary.totalPaid.toLocaleString()}
                    </span>
                    {request.billSummary.totalDue > 0 ? (
                      <span className="text-destructive font-bold">
                        Due: ৳{request.billSummary.totalDue.toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400">✓ Full Paid</span>
                    )}
                  </div>
                </div>
              )}

              {/* Status & Source Dropdowns */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="space-y-1">
                  <Select
                    value={request.status}
                    onValueChange={(val) => {
                      if (val === "confirm") openConfirmModal(request);
                      else handleStatusChange(request._id, val);
                    }}
                  >
                    <SelectTrigger className={`h-8 w-full text-xs font-semibold ${statusOptions.find(o => o.value === request.status)?.color} text-white border-none`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map(opt => (
                        <SelectItem key={opt.value} value={opt.value} className="text-xs">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {request.purchaseEventSent && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      FB Purchase Sent
                    </span>
                  )}
                </div>

                <Select
                  value={request.source}
                  onValueChange={(val) => handleUpdateField(request._id, { source: val })}
                >
                  <SelectTrigger className="h-8 w-full text-xs px-2 bg-transparent border-border focus:ring-0">
                    <SelectValue className="truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    {sourceOptions.map(opt => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                    {!sourceOptions.find(opt => opt.value === request.source) && (
                      <SelectItem value={request.source} className="text-xs">
                        {request.source.replace(/-/g, ' ')}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Admin Note */}
              {request.quickNote?.trim() && (
                <button
                  type="button"
                  onClick={() => openNoteModal(request, "quickNote")}
                  className="w-full text-left rounded-lg border border-amber-300 bg-amber-50/90 dark:border-amber-700/60 dark:bg-amber-950/40 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-amber-900 dark:text-amber-200 whitespace-pre-wrap break-words"
                >
                  {request.quickNote}
                </button>
              )}

              {/* Bottom Toggles & Credential Row */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">Free:</span>
                    <Switch
                      checked={request.freeOffered}
                      onCheckedChange={(val) => handleUpdateField(request._id, { freeOffered: val })}
                      className="scale-75 origin-left m-0 !bg-red-500 peer-checked:!bg-green-500"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">Today:</span>
                    <Switch
                      checked={request.contactedToday}
                      onCheckedChange={(val) => {
                        const updates: any = { contactedToday: val };
                        if (val) updates.lastContacted = new Date().toISOString();
                        handleUpdateField(request._id, updates);
                      }}
                      className="scale-75 origin-left m-0 !bg-red-500 peer-checked:!bg-green-500"
                    />
                  </div>
                </div>

                <Button
                  variant={request.credential ? "ghost" : "outline"}
                  size="sm"
                  className={`h-7 px-2 text-xs gap-1 ${request.credential ? "text-primary" : "border-dashed"}`}
                  onClick={() => openNoteModal(request, "credential")}
                >
                  {request.credential ? <Eye className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  Cred.
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View (>= md) */}
      <div
        ref={tableRef}
        className="hidden md:block bg-card rounded-lg border border-border shadow-sm overflow-x-auto scrollbar-thin scrollbar-thumb-gray-400 dark:scrollbar-thumb-gray-600 scrollbar-track-transparent"
      >
        <Table className="w-full">
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="w-[280px] border-r border-border">Customer Info</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Toggles</TableHead>
              <TableHead className="w-[80px] text-center">Cred.</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-20 text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Clock className="w-10 h-10 opacity-20" />
                    <p>No requests found matching your criteria.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => (
                <TableRow key={request._id} className="hover:bg-muted/30 transition-colors">
                  <TableCell className="bg-card border-r border-border py-2">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span
                            className={`font-bold text-sm ${
                              request.isDuplicate
                                ? "text-destructive font-extrabold"
                                : request.isRepeat
                                ? "text-amber-600 dark:text-amber-400 font-extrabold"
                                : ""
                            }`}
                          >
                            {request.name}
                          </span>
                          {request.isDuplicate ? (
                            <Badge
                              variant="destructive"
                              onClick={() => {
                                setSearchTerm(request.phone);
                                setUseDateRange(false);
                                updateQueryParams({ search: request.phone, useDateRange: "false", page: "1" });
                              }}
                              title="Duplicate request from same phone — click to view all"
                              className="text-[10px] px-1.5 py-0 h-4 font-bold cursor-pointer shrink-0"
                            >
                              Duplicate{request.repeatCount && request.repeatCount > 1 ? ` (${request.repeatCount})` : ""}
                            </Badge>
                          ) : request.isRepeat ? (
                            <Badge
                              onClick={() => {
                                setSearchTerm(request.phone);
                                setUseDateRange(false);
                                updateQueryParams({ search: request.phone, useDateRange: "false", page: "1" });
                              }}
                              title="Repeat customer with previous request(s) — click to view all"
                              className="bg-amber-500 text-black hover:bg-amber-600 border-none text-[10px] px-1.5 py-0 h-4 font-bold cursor-pointer shrink-0"
                            >
                              Repeat{request.repeatCount && request.repeatCount > 1 ? ` (${request.repeatCount})` : ""}
                            </Badge>
                          ) : null}
                        </div>
                        {request.price ? (
                          <Badge
                            variant="secondary"
                            className={`text-[11px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                              request.price > 5000
                                ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                            }`}
                          >
                            ৳{request.price.toLocaleString()}
                          </Badge>
                        ) : null}
                      </div>
                      {request.projectTitle ? (
                        <div className="text-xs font-medium">
                          {request.proposalUrl ? (
                            <a
                              href={request.proposalUrl.startsWith('http') ? request.proposalUrl : `https://${request.proposalUrl}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              {request.projectTitle}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">{request.projectTitle}</span>
                          )}
                        </div>
                      ) : request.proposalUrl ? (
                        <div className="text-xs font-medium">
                          <a
                            href={request.proposalUrl.startsWith('http') ? request.proposalUrl : `https://${request.proposalUrl}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline inline-flex items-center gap-1"
                          >
                            Credential Link
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                      ) : null}
                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground mt-1">
                        {request.email && (
                          <div
                            onClick={() => copyToClipboard(request.email, "Email")}
                            className="flex items-center gap-1 hover:text-primary transition-colors cursor-pointer group"
                          >
                            <Mail className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[200px]">{request.email}</span>
                          </div>
                        )}
                        <div className="flex flex-col gap-0.5">
                          {(request.phone || "")
                            .split(/[,/\n;]+/)
                            .map((p) => p.trim())
                            .filter(Boolean)
                            .map((phoneItem, idx) => (
                              <div key={`${phoneItem}-${idx}`} className="flex items-center gap-1.5">
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 shrink-0" />
                                  <span>{phoneItem}</span>
                                </span>
                                <ClickToCallButton
                                  phone={phoneItem}
                                  customerName={request.name}
                                  leadId={request._id}
                                  className="h-5 w-5"
                                />
                                <ClickToSmsButton
                                  phone={phoneItem}
                                  customerName={request.name}
                                  leadId={request._id}
                                  className="h-5 w-5"
                                />
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(phoneItem, "Phone number")}
                                  title={`Copy ${phoneItem}`}
                                  aria-label={`Copy ${phoneItem}`}
                                  className="inline-flex items-center justify-center p-1 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const trimmed = phoneItem.trim();
                                    if (trimmed.startsWith('@')) {
                                      const username = trimmed.slice(1).trim();
                                      if (!username) return;
                                      navigator.clipboard?.writeText(trimmed).catch(() => {});
                                      toast.success(`Copied ${trimmed} — opening WhatsApp`);
                                      window.open(`https://wa.me/${encodeURIComponent(username)}`, '_blank');
                                      return;
                                    }
                                    const cleanNum = trimmed.replace(/[^0-9]/g, '');
                                    if (!cleanNum) return;
                                    const waNum = cleanNum.startsWith('0') ? `88${cleanNum}` : cleanNum;
                                    window.open(`https://wa.me/${waNum}`, '_blank');
                                  }}
                                  title={`Open ${phoneItem} in WhatsApp`}
                                  aria-label={`Open ${phoneItem} in WhatsApp`}
                                  className="inline-flex items-center justify-center p-1 rounded text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-950/40 transition-colors cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                                {!phoneItem.trim().startsWith('@') && (
                                  <a
                                    href={`/admin/inbox?startPhone=${encodeURIComponent(phoneItem.trim())}&startName=${encodeURIComponent(request.name || '')}&startEmail=${encodeURIComponent(request.email || '')}&startBiz=${encodeURIComponent((request as any).businessName || '')}`}
                                    title={`Chat with ${request.name || phoneItem} in Unified Inbox`}
                                    aria-label={`Chat with ${request.name || phoneItem} in Unified Inbox`}
                                    className="inline-flex items-center justify-center p-1 rounded text-primary hover:bg-primary/15 transition-colors"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            ))}
                        </div>
                        {request.paymentNumber && (
                          <div
                            onClick={() => copyToClipboard(request.paymentNumber!, "Payment details")}
                            className="flex items-center gap-1 hover:text-primary transition-colors cursor-pointer font-bold text-amber-600 dark:text-amber-500"
                          >
                            <Wallet className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[200px]">{request.paymentNumber}</span>
                          </div>
                        )}
                        <div className={`flex items-center gap-1 mt-0.5 ${isOldContact(request.lastContacted) ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
                          <Clock className="w-3 h-3 shrink-0" />
                          {request.lastContacted ? (
                            <>
                              <span>{new Date(request.lastContacted).toLocaleDateString("en-GB")}</span>
                              {isOldContact(request.lastContacted) && <span className="text-[9px] uppercase font-bold ml-1 bg-red-100 text-red-600 px-1.5 py-0.5 rounded-full">Needs Contact!</span>}
                            </>
                          ) : (
                            <span className="italic opacity-50">Never contacted</span>
                          )}
                        </div>
                        <div className="flex flex-col gap-0.5 mt-0.5 text-emerald-600 dark:text-emerald-500 font-medium">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>Added: {new Date(request.createdAt).toLocaleDateString("en-GB")}</span>
                          </div>
                          <div className="flex items-center gap-1 pl-4 text-[11px] opacity-85">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {new Date(request.createdAt).toLocaleTimeString("en-US", {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </span>
                          </div>
                        </div>
                        {request.billSummary && request.billSummary.count > 0 && (
                          <div className="mt-1.5 p-1.5 rounded-md bg-muted/60 border border-border text-[11px] space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <a
                                href={`/bills/${encodeURIComponent(request.billSummary.latestInvoiceNo || "")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                                title="Open latest invoice"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span>
                                  {request.billSummary.count} {request.billSummary.count === 1 ? "Invoice" : "Invoices"}
                                </span>
                              </a>
                              {request.billSummary.bills?.[0]?.shareUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(request.billSummary!.bills[0].shareUrl, "Invoice link")
                                  }
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-muted-foreground hover:text-primary cursor-pointer"
                                  title="Copy latest invoice share link"
                                >
                                  <Copy className="w-3 h-3" /> Link
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold">
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Paid: ৳{request.billSummary.totalPaid.toLocaleString()}
                              </span>
                              {request.billSummary.totalDue > 0 ? (
                                <span className="text-destructive font-bold">
                                  Due: ৳{request.billSummary.totalDue.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  ✓ Full Paid
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                        {( (request.payment !== undefined && request.payment !== null) || (request.renewFee !== undefined && request.renewFee !== null) || request.renewDate ) && (
                          <div className="mt-2 pt-1 border-t border-dashed border-border text-[11px] space-y-0.5">
                            {request.payment !== undefined && request.payment !== null && (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-muted-foreground">Initial Fee:</span>
                                <span className="font-bold text-foreground">৳{request.payment.toLocaleString()}</span>
                              </div>
                            )}
                            {request.renewFee !== undefined && request.renewFee !== null && (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-muted-foreground">Renew Fee:</span>
                                <span className="font-bold text-foreground">৳{request.renewFee.toLocaleString()}</span>
                              </div>
                            )}
                            {request.renewDate && (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-muted-foreground">Renew Date:</span>
                                <span className="text-foreground">{new Date(request.renewDate).toLocaleDateString("en-GB")}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={request.source}
                      onValueChange={(val) => handleUpdateField(request._id, { source: val })}
                    >
                      <SelectTrigger className="h-8 w-[120px] text-xs px-2 bg-transparent border-border focus:ring-0">
                        <SelectValue className="truncate" />
                      </SelectTrigger>
                      <SelectContent>
                        {sourceOptions.map(opt => (
                          <SelectItem key={opt.value} value={opt.value} className="text-xs">
                            {opt.label}
                          </SelectItem>
                        ))}
                        {!sourceOptions.find(opt => opt.value === request.source) && (
                          <SelectItem value={request.source} className="text-xs">
                            {request.source.replace(/-/g, ' ')}
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Select
                        value={request.status}
                        onValueChange={(val) => {
                          if (val === "confirm") openConfirmModal(request);
                          else handleStatusChange(request._id, val);
                        }}
                      >
                        <SelectTrigger className={`h-8 w-[120px] text-xs font-semibold ${statusOptions.find(o => o.value === request.status)?.color} text-white border-none`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {statusOptions.map(opt => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {request.purchaseEventSent && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          FB Purchase Sent
                        </span>
                      )}
                      {request.quickNote?.trim() && (
                        <button
                          type="button"
                          onClick={() => openNoteModal(request, "quickNote")}
                          title="Click to edit Admin Note"
                          className="mt-1.5 text-left max-w-[230px] rounded-md border border-amber-300 bg-amber-50/90 dark:border-amber-700/60 dark:bg-amber-950/40 px-2 py-1 text-[11px] font-medium leading-snug text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-950/70 transition-colors cursor-pointer whitespace-pre-wrap break-words"
                        >
                          {request.quickNote}
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-2 min-w-[100px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium text-muted-foreground">Free:</span>
                        <Switch
                          checked={request.freeOffered}
                          onCheckedChange={(val) => handleUpdateField(request._id, { freeOffered: val })}
                          className="scale-75 origin-right m-0 !bg-red-500 peer-checked:!bg-green-500"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium text-muted-foreground">Today:</span>
                        <Switch
                          checked={request.contactedToday}
                          onCheckedChange={(val) => {
                            const updates: any = { contactedToday: val };
                            if (val) updates.lastContacted = new Date().toISOString();
                            handleUpdateField(request._id, updates);
                          }}
                          className="scale-75 origin-right m-0 !bg-red-500 peer-checked:!bg-green-500"
                        />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    {request.credential ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-primary"
                        onClick={() => openNoteModal(request, "credential")}
                        title="View Credential"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 border-dashed"
                        onClick={() => openNoteModal(request, "credential")}
                        title="Add Credential"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onClick={() => window.open(`tel:${request.phone}`)} className="gap-2">
                          <Phone className="w-4 h-4 text-green-500" /> Call
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => window.open(`mailto:${request.email}`)} className="gap-2">
                          <Mail className="w-4 h-4 text-blue-500" /> Email
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => openNoteModal(request, "quickNote")} className="gap-2">
                          <StickyNote className="w-4 h-4 text-amber-600" />
                          {request.quickNote?.trim() ? "Edit Admin Note" : "Add Admin Note"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleEditClick(request)} className="gap-2">
                          <Edit className="w-4 h-4 text-amber-500" /> Edit Details
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => handleDelete(request._id)} className="gap-2 text-destructive">
                          <Trash2 className="w-4 h-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="py-4">
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => updateQueryParams({ page: page.toString() })}
        />
      </div>

      {/* Confirmation Modal */}
      <Dialog open={isConfirmModalOpen} onOpenChange={setIsConfirmModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Confirm Project Request</DialogTitle>
            <DialogDescription>
              Enter the project details and credential link for <strong>{selectedRequest?.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="projectTitle">Project Title</Label>
              <Input
                id="projectTitle"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g. My Awesome Shop"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="proposalUrl">Credential Link (URL)</Label>
              <Input
                id="proposalUrl"
                value={proposalUrl}
                onChange={(e) => setProposalUrl(e.target.value)}
                placeholder="e.g. /proposal/904584a84be88a27611"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="payment">Payment (Optional)</Label>
              <Input
                id="payment"
                type="number"
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                placeholder="e.g. 1500"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="renewFee">Renew Fee (Optional)</Label>
              <Input
                id="renewFee"
                type="number"
                value={renewFee}
                onChange={(e) => setRenewFee(e.target.value)}
                placeholder="e.g. 500"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="renewDate">Renew Date (Optional)</Label>
              <Input
                id="renewDate"
                type="date"
                value={renewDate}
                onChange={(e) => setRenewDate(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConfirmModalOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Confirm & Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add New Request Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Add New Request</DialogTitle>
            <DialogDescription>
              Enter customer details to manually add a new request.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddRequest} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="add-name">Customer Name</Label>
                <Input
                  id="add-name"
                  value={newRequestData.name}
                  onChange={(e) => setNewRequestData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Full Name (Optional)"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-phone">Phone Number *</Label>
                <Input
                  id="add-phone"
                  value={newRequestData.phone}
                  onChange={(e) => setNewRequestData(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="01xxxxxxxxx"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-email">Email Address</Label>
              <Input
                id="add-email"
                type="email"
                value={newRequestData.email}
                onChange={(e) => setNewRequestData(prev => ({ ...prev, email: e.target.value }))}
                placeholder="example@mail.com"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="add-source">Source</Label>
                <Select
                  value={newRequestData.source}
                  onValueChange={(val) => setNewRequestData(prev => ({ ...prev, source: val }))}
                >
                  <SelectTrigger id="add-source">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sourceOptions.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-price">Budget (৳)</Label>
                <Input
                  id="add-price"
                  type="number"
                  value={newRequestData.price}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsed = parseInt(val, 10);
                    setNewRequestData(prev => ({ ...prev, price: isNaN(parsed) ? 0 : parsed }));
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-status">Initial Status</Label>
              <Select
                value={newRequestData.status}
                onValueChange={(val) => setNewRequestData(prev => ({ ...prev, status: val as RequestStatus }))}
              >
                <SelectTrigger id="add-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-details">Details / Note</Label>
              <Input
                id="add-details"
                value={newRequestData.details}
                onChange={(e) => setNewRequestData(prev => ({ ...prev, details: e.target.value }))}
                placeholder="Any specific requirements..."
              />
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Adding..." : "Add Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Note/Credential Modal (isolated state so typing never re-renders the lead table) */}
      <NoteEditorModal
        open={isNoteModalOpen}
        onOpenChange={setIsNoteModalOpen}
        config={noteModalConfig}
        isSubmitting={isSubmitting}
        onSave={handleSaveNote}
      />

      {/* Edit Request Details Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>Edit Request Details</DialogTitle>
            <DialogDescription>
              Modify the customer's details, project title, and credential link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Customer Name"
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Mobile Number</Label>
                <Input
                  id="edit-phone"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="Mobile Number"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-email">Email Address</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="email@example.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-projectTitle">Project Title</Label>
                <Input
                  id="edit-projectTitle"
                  value={editFormData.projectTitle}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, projectTitle: e.target.value }))}
                  placeholder="Project Title"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-proposalUrl">Credential Link (URL)</Label>
                <Input
                  id="edit-proposalUrl"
                  value={editFormData.proposalUrl}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, proposalUrl: e.target.value }))}
                  placeholder="Credential Link"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-payment">Payment / Initial Fee (Optional)</Label>
                <Input
                  id="edit-payment"
                  type="number"
                  value={editFormData.payment}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, payment: e.target.value }))}
                  placeholder="e.g. 1500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-renewFee">Renew Fee (Optional)</Label>
                <Input
                  id="edit-renewFee"
                  type="number"
                  value={editFormData.renewFee}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, renewFee: e.target.value }))}
                  placeholder="e.g. 500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-renewDate">Renew Date (Optional)</Label>
                <Input
                  id="edit-renewDate"
                  type="date"
                  value={editFormData.renewDate}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, renewDate: e.target.value }))}
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ManageRequestsClient;
