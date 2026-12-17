import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { generateOrderReference, isEarlyBird, resolveAmount } from "@/lib/orders";
import { digitalVisibilityClinic } from "@/constants/clinics";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { isRegistrationOpen } from "@/lib/cohort";
import { cookies } from "next/headers";
import { REFERRAL } from "@/constants/referral";
import { evaluateReferral, REJECTION_MESSAGE } from "@/lib/referral/server";

export async function POST(request: NextRequest) {
  const { allowed } = await checkRateLimit(getRateLimitKey(request, "order-create"), 3, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });

  if (!isRegistrationOpen()) {
    return NextResponse.json({ error: "Registration for this cohort has closed. Join the waitlist for the next one." }, { status: 410 });
  }

  try {
    const body = await request.json();
    const { clinicSlug, bundleId, moduleId, currency, userEmail, userName, userPhone, userId, referralCode } = body as {
      clinicSlug: string;
      bundleId:   string;
      moduleId:   string | null;
      currency:   "ngn" | "usd";
      userEmail:  string;
      userName:   string;
      userPhone?: string;
      userId:     string | null;
      referralCode?: string | null;
    };

    if (!clinicSlug || !bundleId || !currency || !userEmail || !userName?.trim()) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (bundleId === "solo" && !moduleId) {
      return NextResponse.json({ error: "Module selection required for solo purchase" }, { status: 400 });
    }
    if (bundleId === "solo" && moduleId) {
      const validSession = digitalVisibilityClinic.sessions.find((s) => s.id === moduleId && !s.isBonus);
      if (!validSession) {
        return NextResponse.json({ error: "Invalid module selection" }, { status: 400 });
      }
    }
    const validBundle = digitalVisibilityClinic.pricing.bundles.find((b) => b.id === bundleId);
    if (!validBundle && bundleId !== "solo") {
      return NextResponse.json({ error: "Invalid bundle" }, { status: 400 });
    }

    const earlyBird = isEarlyBird();
    const amount    = resolveAmount(bundleId, moduleId ?? null, currency, earlyBird);
    if (!amount) {
      return NextResponse.json({ error: "Invalid bundle or module" }, { status: 400 });
    }

    // All orders require an authenticated session — the checkout page always
    // redirects guests to /signup first. Reject requests with no userId or a
    // userId that doesn't match the server session to prevent order spoofing.
    const sessionUser = await getServerUser();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (userId && sessionUser.id !== userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Always use the server-verified user ID, never trust the client-supplied value
    const verifiedUserId = sessionUser.id;

    const admin = createSupabaseAdminClient();

    const { data: existing } = await admin
      .from("orders")
      .select("id, status, order_number")
      .eq("user_id", verifiedUserId)
      .eq("clinic_slug", clinicSlug)
      .eq("bundle_id", bundleId)
      .eq("module_id", moduleId ?? null)
      .neq("status", "cancelled")
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: `You already have an active order for this bundle (${existing.order_number}).`, orderId: existing.id },
        { status: 409 },
      );
    }

    // ── Referral discount (server-authoritative) ────────────────────────────
    // A code the user typed wins over the cookie from a share link. A typed code
    // that cannot be used is an error they should see; a stale cookie is ignored.
    const cookieStore  = await cookies();
    const typedCode    = typeof referralCode === "string" && referralCode.trim() ? referralCode : null;
    const cookieCode   = cookieStore.get(REFERRAL.cookieName)?.value ?? null;
    const decision     = await evaluateReferral({
      rawCode:    typedCode ?? cookieCode,
      user:       { id: verifiedUserId, email: sessionUser.email ?? userEmail, phone: userPhone ?? null },
      listAmount: amount,
    });
    if (decision.status === "rejected" && typedCode) {
      return NextResponse.json({ error: REJECTION_MESSAGE[decision.reason] }, { status: 400 });
    }
    const referral = decision.status === "applied" ? decision : null;

    const reference = generateOrderReference();

    const { data, error } = await admin
      .from("orders")
      .insert({
        user_id:        verifiedUserId,
        user_email:     userEmail,
        user_name:      userName.trim(),
        user_phone:     userPhone?.trim() || null,
        clinic_slug:    clinicSlug,
        bundle_id:      bundleId,
        module_id:      moduleId ?? null,
        currency,
        amount:         referral ? referral.amount : amount,
        // Only written when a referral applies, so checkout still works if the
        // referral migration has not been run yet.
        ...(referral
          ? { referral_code_id: referral.codeId, referral_discount: referral.discount, list_amount: amount }
          : {}),
        is_early_bird:  earlyBird,
        payment_method: "bank_transfer",
        status:         "pending_payment",
        reference,
      })
      .select("id, order_number, reference")
      .single();

    if (error) {
      // 23505: lost a race against our own duplicate / referral-discount unique index.
      if (error.code === "23505") {
        return NextResponse.json({ error: "You already have an active order. Please check your dashboard." }, { status: 409 });
      }
      console.error("Order creation error:", error);
      return NextResponse.json({ error: "Could not create order" }, { status: 500 });
    }

    return NextResponse.json({ orderId: data.id, orderNumber: data.order_number, reference: data.reference });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
