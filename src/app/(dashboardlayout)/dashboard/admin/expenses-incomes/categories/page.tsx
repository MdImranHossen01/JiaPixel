"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Tags, Plus, Trash2, ArrowLeft, Loader2, ArrowUpCircle, ArrowDownCircle } from "lucide-react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface CategoryItem {
  _id: string;
  name: string;
  type: "expense" | "income";
  description?: string;
  isSystem?: boolean;
}

export default function ExpenseIncomeCategoriesPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [description, setDescription] = useState("");

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/expenses-incomes/categories");
      if (!res.ok) throw new Error("Failed to load categories");
      const data = await res.json();
      setCategories(data.categories || []);
    } catch {
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter a category name");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/expenses-incomes/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), type, description: description.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Failed to add category");
        return;
      }
      toast.success("Category created!");
      setName("");
      setDescription("");
      fetchCategories();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    const confirm = await Swal.fire({
      title: `Delete "${cat.name}"?`,
      text: "Existing transactions using this category will keep their label, but it will no longer appear in the dropdown.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#dc2626",
    });

    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/expenses-incomes/categories?id=${cat._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Failed to delete");
        return;
      }
      toast.success("Category deleted");
      fetchCategories();
    } catch {
      toast.error("Network error");
    }
  };

  const expenseCategories = categories.filter((c) => c.type === "expense");
  const incomeCategories = categories.filter((c) => c.type === "income");

  return (
    <div className="flex-1 space-y-5 p-4 md:p-6 max-w-5xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2 text-foreground">
            <Tags className="h-6 w-6 text-primary" />
            Expense & Income Categories
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground">
            Organize your business expenses and income streams for cleaner financial tracking.
          </p>
        </div>
        <Link href="/dashboard/admin/expenses-incomes">
          <Button size="sm" variant="outline">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Expenses & Incomes
          </Button>
        </Link>
      </div>

      {/* Add Category Card */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add New Category</CardTitle>
          <CardDescription className="text-xs">
            Create a custom expense or income category.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-medium">Type</label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                value={type}
                onChange={(e) => setType(e.target.value as "expense" | "income")}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
            <div className="sm:col-span-4 space-y-1">
              <label className="text-xs font-medium">Category Name *</label>
              <Input
                className="h-9 text-xs"
                placeholder="e.g. Cloud Hosting, Retainer Fee"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-medium">Note (Optional)</label>
              <Input
                className="h-9 text-xs"
                placeholder="Short description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" className="w-full h-9" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 mr-1" />}
                Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Lists */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Expense Categories */}
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 text-destructive">
                <ArrowDownCircle className="h-4 w-4" />
                Expense Categories ({expenseCategories.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border p-0">
              {expenseCategories.map((cat) => (
                <div key={cat._id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-foreground flex items-center gap-2">
                      {cat.name}
                      {cat.isSystem && (
                        <Badge variant="secondary" className="text-[10px]">
                          Default
                        </Badge>
                      )}
                    </div>
                    {cat.description && (
                      <p className="text-xs text-muted-foreground">{cat.description}</p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    onClick={() => handleDelete(cat)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Income Categories */}
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 text-primary">
                <ArrowUpCircle className="h-4 w-4" />
                Income Categories ({incomeCategories.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border p-0">
              {incomeCategories.map((cat) => (
                <div key={cat._id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-foreground flex items-center gap-2">
                      {cat.name}
                      {cat.isSystem && (
                        <Badge variant="secondary" className="text-[10px]">
                          Default
                        </Badge>
                      )}
                    </div>
                    {cat.description && (
                      <p className="text-xs text-muted-foreground">{cat.description}</p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    onClick={() => handleDelete(cat)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
