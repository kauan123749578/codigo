import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApp = pathname.startsWith("/app");

  if (isApp) {
    const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
    // atrás do proxy da Railway a requisição chega como http, mas o cookie é o "__Secure-" do HTTPS
    const token =
      (await getToken({ req, secret, secureCookie: true })) ||
      (await getToken({ req, secret, secureCookie: false }));

    if (!token) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/login", "/register"],
};
