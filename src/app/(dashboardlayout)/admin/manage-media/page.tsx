import { R2MediaCleaner } from "@/components/admin/R2MediaCleaner";

export const metadata = {
  title: "Cloudflare R2 Media & Storage Cleaner | Admin Dashboard",
  description: "Scan and purge orphaned and unused images from Cloudflare R2",
};

export default function ManageMediaPage() {
  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground whitespace-nowrap truncate">Media & Cloudflare R2 Storage</h1>
      </div>
      <R2MediaCleaner />
    </div>
  );
}
