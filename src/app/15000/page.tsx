import type { Metadata } from "next";
import ProposalMarkdownPage from "@/components/proposal/ProposalMarkdownPage";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "৳১৫,০০০ মাল্টি-টেন্যান্ট B2B ও B2C ড্রপশিপিং ওয়েবসাইট প্যাকেজ (১৫০টি ফিচার) | JIA Pixel",
  description:
    "মাত্র ৳১৫,০০০ এককালীন ফিতে ১৫০টি ফিচারসহ মাল্টি-টেন্যান্ট B2B/B2C ড্রপশিপিং ও রিসেলার ওয়েবসাইট। ৳০ অগ্রিম, ১ম বছর .com ডোমেইন ও আনলিমিটেড ক্লাউড হোস্টিং ফ্রি।",
  openGraph: {
    title: "৳১৫,০০০ মাল্টি-টেন্যান্ট ড্রপশিপিং ওয়েবসাইট প্যাকেজ | JIA Pixel",
    description:
      "১৫০টি এন্টারপ্রাইজ ফিচার, আনলিমিটেড রিসেলার, ৳০ অগ্রিম, ১ম ১ বছর .com ডোমেইন ও Unlimited Cloud হোস্টিং ফ্রি।",
    url: "https://www.jiapixel.com/15000",
    type: "website",
  },
};

export default function Proposal15000Page() {
  return (
    <ProposalMarkdownPage
      filename="proposalJanopriyo.md"
      activeSlug="15000"
      badgeLabel="Multi-Tenant • ১৫০ ফিচার"
      priceLabel="৳১৫,০০০"
    />
  );
}
