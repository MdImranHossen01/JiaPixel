"use client";

import { signIn, useSession, getSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { GoogleIcon } from "./CustomIcons";
import { createPortal } from "react-dom";
import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";

interface ServiceTier {
  title: string;
  description: string;
  price: number;
  deliveryDays?: number;
  revisions?: number;
}

interface AuthModalProps {
  isOpen: boolean;
  serviceTitle?: string;
  selectedTier?: ServiceTier | null;
  serviceUrl?: string;
  detailedBreakdown?: string;
  onClose: () => void;
  onMessageSend?: (message: string) => void;
}

const AuthModal = ({
  isOpen,
  serviceTitle = "Service Inquiry",
  selectedTier = null,
  serviceUrl,
  detailedBreakdown,
  onClose,
  onMessageSend,
}: AuthModalProps) => {
  const router = useRouter();
  const { data: session, status, update } = useSession();
  const isLoggedIn = !!session;
  const isLoading = status === "loading";
  const [mounted, setMounted] = useState(false);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError("Please enter your email or mobile number.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await signIn("credentials", {
        email: identifier.trim(),
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(result.error);
        return;
      }

      if (result?.ok) {
        await update();
        const freshSession = await getSession();
        const role = (freshSession?.user as any)?.role;
        router.refresh();
        if (!onMessageSend) {
          onClose();
          router.push(role === "admin" ? "/admin/dashboard" : "/dashboard/user");
        }
      }
    } catch {
      setError("Login failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      await signIn("google", {
        callbackUrl: window.location.href,
      });
    } catch (err) {
      console.error("Google login error:", err);
      setError("Google login failed. Please try again.");
      setGoogleLoading(false);
    }
  };

  const buildInquiryMessage = () => {
    if (detailedBreakdown) {
      return `Hello!\nI'm interested in the ${serviceTitle}.\nPlease provide more details.\n\n${detailedBreakdown}`;
    }

    if (selectedTier) {
      const baseMessage = `Hello!\nI'm interested in the ${serviceTitle}\n\nPackage: ${selectedTier.title} ($${selectedTier.price}).\nPlease provide more details.`;
      return serviceUrl ? `${baseMessage}\n\nService Details: ${serviceUrl}` : baseMessage;
    }

    const baseMessage = `Hello! I'm interested in the ${serviceTitle}. Please provide more details.`;
    return serviceUrl ? `${baseMessage}\n\nService Details: ${serviceUrl}` : baseMessage;
  };

  const handleSendMessage = () => {
    if (onMessageSend) {
      onMessageSend(buildInquiryMessage());
    }
    onClose();
  };

  if (!isOpen || !mounted) return null;

  const previewMessage = buildInquiryMessage();

  return createPortal(
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
      <div className="bg-card rounded-xl w-full max-w-md mx-auto border border-border shadow-xl">
        <div className="p-6">
          {/* Header */}
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-foreground">
              {isLoggedIn ? "Send Message to Admin" : "Login to Continue"}
            </h3>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              ✕
            </button>
          </div>

          {isLoading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              <p className="text-sm text-muted-foreground mt-2">Loading...</p>
            </div>
          ) : isLoggedIn ? (
            <div className="space-y-4">
              {onMessageSend ? (
                <>
                  <div className="bg-background border border-border rounded-lg p-4">
                    <p className="text-sm text-foreground whitespace-pre-line">
                      {previewMessage}
                    </p>
                  </div>
                  <button
                    onClick={handleSendMessage}
                    className="w-full bg-primary text-primary-foreground py-3 px-4 rounded-lg hover:bg-primary/90 transition-colors font-medium"
                  >
                    Send Message to Admin
                  </button>
                </>
              ) : (
                <div className="text-center py-6">
                  <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <p className="text-foreground font-medium">Logged in successfully!</p>
                  <p className="text-sm text-muted-foreground mt-1">You can now proceed with your action.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <div className="bg-destructive/10 border border-destructive/40 text-destructive px-3.5 py-2.5 rounded-lg text-xs font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleCredentialsLogin} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    Email or Mobile Number
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="name@example.com or 01XXXXXXXXX"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      required
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-foreground">
                      Password
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      Optional if not set
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Leave blank if no password set"
                      className="w-full h-10 pl-9 pr-9 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="w-full h-10 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-95 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? "Signing in..." : "Sign In"}
                </button>
              </form>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase">
                  <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting || googleLoading}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 border border-border rounded-lg hover:bg-accent transition-colors disabled:opacity-50"
              >
                {googleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <GoogleIcon className="w-5 h-5" />
                )}
                <span className="text-foreground font-medium text-sm">
                  {googleLoading ? "Signing in..." : "Sign in with Google"}
                </span>
              </button>

              <p className="text-[11px] text-muted-foreground text-center">
                By continuing, you agree to our Terms of Service and Privacy Policy
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AuthModal;
