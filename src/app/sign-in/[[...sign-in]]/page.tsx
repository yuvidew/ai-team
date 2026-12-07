import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

import { requireUnauth } from "@/lib/auth-utils";


/**
 * @component SignInPage
 * @description Centered sign-in page (Clerk components render directly, so there is no feature folder).
 */
const SignInPage = async () => {
  await requireUnauth();
  return  (
  <div className="flex min-h-screen items-center justify-center">
    <Suspense>
      <SignIn />
    </Suspense>
  </div>
)
};

export default SignInPage;
