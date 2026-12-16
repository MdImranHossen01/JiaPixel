import React from 'react';
import dynamic from 'next/dynamic';
import { unstable_cache } from 'next/cache';
import AiStylistModalWrapper from './components/AiStylistModalWrapper';
import { ScrollToTop } from '@/components/ui/ScrollToTop';
import { StorefrontLiveChatWidget } from '@/components/chat/StorefrontLiveChatWidget';
import connectDB from '@/lib/db';
import GlobalSettings from '@/models/GlobalSettings';

const Footer = dynamic(() => import('./components/Footer'), {
  ssr: true,
});

const getCachedMessagingPublic = unstable_cache(
  async () => {
    try {
      await connectDB();
      const settings: any = await GlobalSettings.findOne()
        .sort({ updatedAt: -1 })
        .select('messagingConfig')
        .lean();
      const mc = settings?.messagingConfig;
      if (!mc) return null;
      const rawWelcome = String(mc.welcomeMessage || '').trim();
      const welcomeMessage =
        !rawWelcome || rawWelcome.includes('আসসালামু আলাইকুম')
          ? 'Hello! Welcome to Jia Pixel. How can we help you today?'
          : rawWelcome;
      return {
        enabled: Boolean(mc.enabled),
        websiteLiveChat: Boolean(mc.websiteLiveChat),
        welcomeMessage,
        pusherKey: mc.pusherKey || '',
        pusherCluster: mc.pusherCluster || 'ap2',
        supportOnline: mc.supportOnline !== false,
      };
    } catch {
      return null;
    }
  },
  ['jiapixel-messaging-public'],
  { tags: ['messaging-config'], revalidate: 3600 }
);

const Mainlayout = async ({ children }: { children: React.ReactNode }) => {
  const mc = await getCachedMessagingPublic();

  return (
    <div className="min-h-screen w-full relative bg-background">
      {/* Content container */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Navbar with modal wrapper */}
        <AiStylistModalWrapper />

        <main className="grow relative">
          {children}
          <ScrollToTop />
          {mc?.enabled && mc?.websiteLiveChat && (
            <StorefrontLiveChatWidget
              brandName="Jia Pixel"
              welcomeMessage={mc?.welcomeMessage}
              pusherKey={mc?.pusherKey}
              pusherCluster={mc?.pusherCluster}
              supportOnline={mc?.supportOnline}
              side="right"
            />
          )}
        </main>

        <footer className="relative z-20">
          <Footer />
        </footer>
      </div>
    </div>
  );
};

export default Mainlayout;
