import type { Metadata } from "next";
import ProposalMarkdownPage from "@/components/proposal/ProposalMarkdownPage";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "৳৩০,০০০ Extended মাল্টি-টেন্যান্ট + Omnichannel Inbox প্যাকেজ (১৭০টি ফিচার) | JIA Pixel",
  description:
    "১৭০টি এন্টারপ্রাইজ ফিচারসহ Extended মাল্টি-টেন্যান্ট ই-কমার্স ও ড্রপশিপিং প্যাকেজ — ইউনিফায়েড অমনিচ্যানেল ইনবক্স, WhatsApp Order Extension, Telegram/Email অটোমেশন ও ১ম বছর .com + Unlimited Cloud হোস্টিং ফ্রি।",
  openGraph: {
    title: "৳৩০,০০০ Extended মাল্টি-টেন্যান্ট + Omnichannel Inbox প্যাকেজ | JIA Pixel",
    description:
      "১৭০টি ফিচার, Omnichannel Inbox (Website/Messenger/IG/WA/FB Comments/SMS), WhatsApp Extension, ১ম ১ বছর .com + Unlimited Cloud হোস্টিং ফ্রি।",
    url: "https://www.jiapixel.com/30000",
    type: "website",
  },
};

export default function Proposal30000Page() {
  return (
    <ProposalMarkdownPage
      filename="proposalExtended.md"
      activeSlug="30000"
      badgeLabel="Extended Edition • ১৭০ ফিচার"
      priceLabel="৳৩০,০০০"
    />
  );
}
