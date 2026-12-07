import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

import { requireUnauth } from "@/lib/auth-utils";

async function SignUpGate() {
  await requireUnauth();
  return <SignUp />;
}

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense>
        <SignUpGate />
      </Suspense>
    </div>
  );
}
