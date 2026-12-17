import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// Guards everything under /admin on the server, before any page code runs.
// A visitor without a verified password + authenticator session only ever
// reaches /admin/login.
export async function middleware(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === "/admin/login";
  let response = NextResponse.next({ request });

  const finish = (res: NextResponse) => {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  };
  const toLogin = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return finish(res);
  };

  if (!supabaseConfigured) return isLogin ? finish(response) : toLogin();

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });

  // getUser() checks the token with Supabase, so a forged cookie fails here.
  const { data: { user } } = await supabase.auth.getUser();
  let verified = false;
  if (user) {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    verified = data?.currentLevel === "aal2";
  }

  if (isLogin) {
    if (verified) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      return finish(NextResponse.redirect(url));
    }
    return finish(response);
  }
  return verified ? finish(response) : toLogin();
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
