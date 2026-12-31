'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import LeftSideNav from './dashboard/components/LeftSideNav';
import { LiveCallScreenPop } from '@/components/admin/PhoneCallCompanion';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isPinned, setIsPinned] = useState(false);
  const { data: session } = useSession();
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'admin';

  useEffect(() => {
    document.documentElement.classList.add('dashboard-page');
    return () => {
      document.documentElement.classList.remove('dashboard-page');
    };
  }, []);

  return (
    <div className="dashboard-shell min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="flex">
        {/* Sidebar (icon-rail by default on desktop, floating overlay on hover, or pinned 256px) */}
        <LeftSideNav isPinned={isPinned} onTogglePin={() => setIsPinned((prev) => !prev)} />

        {/* Main content */}
        <div
          className={`flex flex-col flex-1 w-full min-w-0 pt-16 md:pt-0 transition-[padding] duration-200 ease-out ${
            isPinned ? 'md:pl-64' : 'md:pl-14'
          }`}
        >
          {/* Page content */}
          <main className="flex-1 w-full max-w-full min-w-0 overflow-x-hidden">
            <div className="dashboard-content-root w-full min-w-0 px-[2px] py-2 md:px-4 md:py-4">
              {children}
            </div>
          </main>
        </div>
      </div>
      {isAdmin && <LiveCallScreenPop />}
    </div>
  );
}
