import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

type UserRole = "admin" | "user";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Backward-compatible redirects for legacy /dashboard/admin* and /dashboard/client* URLs
  if (pathname === "/dashboard/admin") {
    return NextResponse.redirect(new URL("/admin/dashboard", request.url));
  }
  if (pathname.startsWith("/dashboard/admin/")) {
    const newPath = pathname.replace(/^\/dashboard\/admin\//, "/admin/");
    const target = new URL(newPath + request.nextUrl.search, request.url);
    return NextResponse.redirect(target);
  }
  if (pathname === "/dashboard/client") {
    return NextResponse.redirect(new URL("/dashboard/user", request.url));
  }
  if (pathname.startsWith("/dashboard/client/")) {
    const newPath = pathname.replace(/^\/dashboard\/client\//, "/dashboard/user/");
    const target = new URL(newPath + request.nextUrl.search, request.url);
    return NextResponse.redirect(target);
  }

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  if (!isAdminRoute && !isDashboardRoute) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const isAuthenticated = !!token;
  const userRole = (token?.role as UserRole) || null;

  if (!isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Protect /admin/* strictly for admin role
  if (isAdminRoute && userRole !== "admin") {
    return NextResponse.redirect(new URL("/dashboard/user", request.url));
  }

  // Admin landing on /dashboard or /dashboard/user -> redirect to /admin/dashboard
  if (
    userRole === "admin" &&
    (pathname === "/dashboard" || pathname === "/dashboard/user" || pathname.startsWith("/dashboard/user/"))
  ) {
    return NextResponse.redirect(new URL("/admin/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard(.*)", "/admin(.*)"],
};
