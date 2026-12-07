import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

import { requireUnauth } from "@/lib/auth-utils";

async function SignInGate() {
  await requireUnauth();
  return <SignIn />;
}

export default function SignInPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense>
        <SignInGate />
      </Suspense>
    </div>
  );
}
