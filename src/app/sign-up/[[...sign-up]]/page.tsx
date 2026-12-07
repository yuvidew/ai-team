import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

import { requireUnauth } from "@/lib/auth-utils";

/**
 * @component SignUpPage
 * @description Centered sign-up page (Clerk components render directly, so there is no feature folder).
 */
const SignUpPage = async () => {
  await requireUnauth();
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense>
        <SignUp />
      </Suspense>
    </div>
  );
};

export default SignUpPage;
