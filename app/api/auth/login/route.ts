import { NextRequest, NextResponse } from "next/server";

import { clearSessionCookies, isSessionUser, setSessionCookies, withUserBranch } from "@/lib/session";

const DJANGO_API_URL = process.env.DJANGO_API_URL;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const response = await fetch(`${DJANGO_API_URL}/api/auth/login/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          detail: data.detail || "Email/nomor HP atau kata sandi salah",
        },
        { status: response.status }
      );
    }

    const accessToken = data.access;
    const refreshToken = data.refresh;

    if (typeof accessToken !== "string" || !accessToken ||
        typeof refreshToken !== "string" || !refreshToken || !isSessionUser(data.user)) {
      return NextResponse.json(
        {
          detail: "Invalid authentication response from server",
        },
        { status: 500 }
      );
    }

    if (!["STAFF", "TEACHER"].includes(data.user.role.toUpperCase())) {
      const deniedResponse = NextResponse.json(
        { detail: "Akun ini tidak memiliki akses ke portal School." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
      clearSessionCookies(deniedResponse);
      return deniedResponse;
    }

    const user = await withUserBranch(data.user, accessToken);
    const nextResponse = NextResponse.json({
      success: true,
      user,
    });
    nextResponse.headers.set("Cache-Control", "no-store");

    setSessionCookies(nextResponse, { access: accessToken, refresh: refreshToken }, user);

    return nextResponse;
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      {
        detail: "Unable to connect to authentication server",
      },
      { status: 500 }
    );
  }
}
