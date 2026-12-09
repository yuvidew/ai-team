import { Suspense } from "react";

import { requireAuth } from "@/lib/auth-utils";
import { UsageView } from "@/features/usage/_components/usage-view";

/**
 * @component AuthedUsage
 * @description Runs the auth gate (reads cookies) inside Suspense, then renders the usage view for that user.
 */
const AuthedUsage = async () => {
  const { userId } = await requireAuth();

  return <UsageView userId={userId} />;
};

/**
 * @component Usage
 * @description Usage page, opened from the user menu in the sidebar footer.
 */
const Usage = () => {
  return (
    <Suspense>
      <AuthedUsage />
    </Suspense>
  );
};

export default Usage;
