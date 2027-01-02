# JIA Pixel 24/7 Cloud WhatsApp Bot Server (Baileys)

Runs 24/7 even when your PC is completely OFF or locked!
- Connects to your existing WhatsApp Business account as a **Linked Device** (QR code scan).
- Stores WhatsApp session inside **MongoDB** (`whatsapp_bot_auth`) so restarts never require re-scanning.
- Polls `https://www.jiapixel.com/api/whatsapp-sync/automation-queue` every 15s for:
  - Instant Bengali outreach on new website orders
  - Automatic live site delivery messages
  - 30-minute no-reply auto-sweep → `Need Contact` + Telegram call alert
- Strict Lead-Only AI Auto-Reply (only replies to `requested`, `lead`, `real`, `ready to deliver` leads — ignores friends, family, and groups).
- Automatically pauses AI for a lead whenever you manually reply from your phone or desktop WhatsApp app.

## Deploy 24/7 on Railway / Render / VPS
1. Point Railway (or Render / VPS) to the `whatsapp-bot-server` directory (uses the included `Dockerfile`).
2. Add environment variables from `.env.example`:
   - `JIAPIXEL_API_URL=https://www.jiapixel.com`
   - `WHATSAPP_SYNC_SECRET=<same secret as Vercel>`
   - `MONGODB_URI=<your JiaPixel MongoDB URI>`
3. Open `https://<your-bot-url>/?secret=<WHATSAPP_SYNC_SECRET>` and scan the QR code once from WhatsApp Business → Linked Devices.
4. Disable `🤖 Strict Lead-Only AI Agent` and `🚀 New Order & Delivery Queue` in the Chrome Extension so the 24/7 cloud bot handles everything without duplicate messages!
