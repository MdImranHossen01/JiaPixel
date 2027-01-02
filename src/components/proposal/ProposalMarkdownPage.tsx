import fs from "fs";
import path from "path";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import PrintProposalButton from "./PrintProposalButton";

interface ProposalMarkdownPageProps {
  filename: string;
  activeSlug: "3500" | "15000" | "30000";
  badgeLabel: string;
  priceLabel: string;
}

export default function ProposalMarkdownPage({
  filename,
  activeSlug,
  badgeLabel,
  priceLabel,
}: ProposalMarkdownPageProps) {
  const filePath = path.join(process.cwd(), filename);
  const markdown = fs.readFileSync(filePath, "utf-8");

  const tabs: Array<{ slug: "3500" | "15000" | "30000"; label: string }> = [
    { slug: "3500", label: "৳৩,৫০০" },
    { slug: "15000", label: "৳১৫,০০০" },
    { slug: "30000", label: "৳৩০,০০০" },
  ];

  return (
    <div className="min-h-screen bg-[#f6f8fa] text-[#1f2328]">
      {/* Sticky Minimal Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#d0d7de] bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="text-base font-bold tracking-tight text-[#0f172a] hover:text-emerald-700"
            >
              JIA Pixel
            </Link>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
              {badgeLabel} • {priceLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <nav className="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {tabs.map((tab) => (
                <Link
                  key={tab.slug}
                  href={`/${tab.slug}`}
                  className={`rounded-md px-2.5 py-1 transition ${
                    activeSlug === tab.slug
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>

            <PrintProposalButton />

            <a
              href={`https://wa.me/8801919011101?text=${encodeURIComponent(
                `আসসালামু আলাইকুম! আমি JIA Pixel-এর ${priceLabel} প্যাকেজটি নিতে আগ্রহী।`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              WhatsApp অর্ডার
            </a>
          </div>
        </div>
      </header>

      {/* Pure GitHub-Style Markdown Document Container */}
      <main className="mx-auto max-w-4xl px-3 py-6 sm:px-6 sm:py-10 print:max-w-none print:p-0">
        <article className="rounded-xl border border-[#d0d7de] bg-white px-5 py-7 shadow-xs sm:px-10 sm:py-10 print:border-0 print:shadow-none print:px-4 print:py-2">
          <div
            className={[
              "prose prose-slate max-w-none",
              "prose-headings:font-bold prose-headings:text-[#1f2328] prose-headings:scroll-mt-20",
              "prose-h1:text-2xl sm:prose-h1:text-3xl prose-h1:border-b prose-h1:border-[#d8dee4] prose-h1:pb-3 prose-h1:mb-5",
              "prose-h2:text-xl sm:prose-h2:text-2xl prose-h2:border-b prose-h2:border-[#d8dee4] prose-h2:pb-2 prose-h2:mt-8 prose-h2:mb-4",
              "prose-h3:text-lg prose-h3:mt-6 prose-h3:mb-3",
              "prose-p:leading-7 prose-p:text-[#1f2328]",
              "prose-li:leading-7 prose-li:my-1 prose-li:text-[#1f2328]",
              "prose-strong:text-[#0f172a] prose-strong:font-semibold",
              "prose-blockquote:border-l-4 prose-blockquote:border-emerald-500 prose-blockquote:bg-emerald-50/50 prose-blockquote:px-4 prose-blockquote:py-2 prose-blockquote:rounded-r-lg prose-blockquote:not-italic prose-blockquote:text-[#1f2328]",
              "prose-code:rounded prose-code:bg-[#eff1f3] prose-code:px-1.5 prose-code:py-0.5 prose-code:text-[0.875em] prose-code:font-mono prose-code:text-[#1f2328] prose-code:before:content-none prose-code:after:content-none",
              "prose-hr:border-[#d8dee4] prose-hr:my-6",
              "prose-a:text-emerald-700 prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-emerald-800",
            ].join(" ")}
          >
            <ReactMarkdown
              components={{
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target={href?.startsWith("http") ? "_blank" : undefined}
                    rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {markdown}
            </ReactMarkdown>
          </div>
        </article>
      </main>
    </div>
  );
}
