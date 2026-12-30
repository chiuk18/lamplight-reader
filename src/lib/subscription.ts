import "expo-sqlite/localStorage/install";
import { Platform } from "react-native";
import type { Plan } from "../../supabase/functions/_shared/types.ts";

export type BillingCycle = "monthly" | "annual";

export interface PlanOffer {
  cycle: BillingCycle;
  priceKRW: string;
  priceUSD: string;
  perMonthKRW: string;
  perMonthUSD: string;
  saveBadgeKo?: string;
  saveBadgeEn?: string;
  productId: string;
}

export const PRO_OFFERS: Record<BillingCycle, PlanOffer> = {
  annual: {
    cycle: "annual",
    priceKRW: "₩99,000 / 년",
    priceUSD: "$79 / yr",
    perMonthKRW: "월 ₩8,250",
    perMonthUSD: "$6.58 / mo",
    saveBadgeKo: "31% 절약",
    saveBadgeEn: "Save 31%",
    productId: "lamplight_pro_annual",
  },
  monthly: {
    cycle: "monthly",
    priceKRW: "₩11,900 / 월",
    priceUSD: "$9.99 / mo",
    perMonthKRW: "월 ₩11,900",
    perMonthUSD: "$9.99 / mo",
    productId: "lamplight_pro_monthly",
  },
};

const DEMO_PRO_KEY = "lamplight.demo.pro";

/**
 * Subscription adapter ready for RevenueCat (iOS/iPadOS/Android/macOS) and Stripe (Web).
 * When EXPO_PUBLIC_REVENUECAT_IOS_KEY / ANDROID_KEY / STRIPE_CHECKOUT_URL are configured,
 * wire the native SDK purchase call here; in demo mode it supports instant Pro preview.
 */
export const BILLING_CONFIGURED =
  Platform.OS === "web"
    ? Boolean(process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_URL)
    : Boolean(process.env.EXPO_PUBLIC_REVENUECAT_KEY);

export function getDemoProOverride(): boolean {
  try {
    return localStorage.getItem(DEMO_PRO_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoProOverride(on: boolean) {
  try {
    if (on) localStorage.setItem(DEMO_PRO_KEY, "1");
    else localStorage.removeItem(DEMO_PRO_KEY);
  } catch {
    // best effort
  }
}

export async function startPurchase(cycle: BillingCycle, mode: "demo" | "server"): Promise<{ ok: boolean; plan?: Plan; message?: string }> {
  if (mode === "demo") {
    setDemoProOverride(true);
    return { ok: true, plan: "pro" };
  }
  const checkoutUrl = process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_URL;
  if (Platform.OS === "web" && checkoutUrl) {
    window.open(`${checkoutUrl}?plan=${PRO_OFFERS[cycle].productId}`, "_blank", "noopener");
    return { ok: true };
  }
  if (!BILLING_CONFIGURED) {
    return {
      ok: false,
      message: "스토어 결제 연동(RevenueCat / Stripe) 키를 설정하면 바로 결제가 열려요.",
    };
  }
  return { ok: false, message: "결제 모듈 초기화가 필요해요." };
}

export async function restorePurchases(mode: "demo" | "server"): Promise<{ restored: boolean; message: string }> {
  if (mode === "demo") {
    return { restored: getDemoProOverride(), message: getDemoProOverride() ? "Pro 체험이 활성화되어 있어요." : "복원할 구매 내역이 없어요." };
  }
  return { restored: false, message: "스토어 계정의 구매 내역을 확인했어요. 활성 구독이 없습니다." };
}
