import type { Metadata } from "next";
import ProposalMarkdownPage from "@/components/proposal/ProposalMarkdownPage";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "৳৩,৫০০ অল-ইন-ওয়ান ই-কমার্স ওয়েবসাইট প্যাকেজ (১১০টি ফিচার) | JIA Pixel",
  description:
    "মাত্র ৳৩,৫০০ এককালীন ফিতে ১১০টি ফিচারসহ অল-ইন-ওয়ান ই-কমার্স, POS ও একাউন্টিং ওয়েবসাইট। ৳০ অগ্রিম, ১ বছর .shop ডোমেইন ও ৬ মাস আনলিমিটেড ক্লাউড হোস্টিং ফ্রি।",
  openGraph: {
    title: "৳৩,৫০০ অল-ইন-ওয়ান ই-কমার্স ওয়েবসাইট প্যাকেজ | JIA Pixel",
    description:
      "১১০টি ফিচার, ৳০ অগ্রিম (আগে কাজ দেখে পরে পেমেন্ট), ১ বছর .shop ডোমেইন ফ্রি ও ৬ মাস Unlimited Cloud হোস্টিং ফ্রি।",
    url: "https://www.jiapixel.com/3500",
    type: "website",
  },
};

export default function Proposal3500Page() {
  return (
    <ProposalMarkdownPage
      filename="proposalRumasworld.md"
      activeSlug="3500"
      badgeLabel="Single-Tenant • ১১০ ফিচার"
      priceLabel="৳৩,৫০০"
    />
  );
}
