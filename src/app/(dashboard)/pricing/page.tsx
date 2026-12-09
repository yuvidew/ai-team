import { Suspense } from "react";

import { requireAuth } from "@/lib/auth-utils";
import { PricingView } from "@/features/pricing/_components/pricing-view";

/**
 * @component AuthedPricing
 * @description Runs the auth gate (reads cookies) inside Suspense, then renders the pricing view.
 */
const AuthedPricing = async () => {
  await requireAuth();

  return <PricingView />;
};

/**
 * @component Pricing
 * @description Pricing page, reached from the upgrade toast (intentionally not linked in the sidebar).
 */
const Pricing = () => {
  return (
    <Suspense>
      <AuthedPricing />
    </Suspense>
  );
};

export default Pricing;
