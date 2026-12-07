import "server-only";

import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const SIGN_IN_PATH = "/sign-in";
export const AFTER_SIGN_IN_PATH = "/";

// For Server Components of protected pages: redirects to sign-in when there is
// no session, otherwise returns the Clerk auth object with a non-null userId.
// Must run inside a <Suspense> boundary (Cache Components reads cookies).
export const requireAuth = async () => {
  const session = await auth();

  if (!session.userId) {
    redirect(SIGN_IN_PATH);
  }

  return { ...session, userId: session.userId };
};

// For Server Components of public-only pages (sign-in, sign-up): redirects
// signed-in users away, otherwise does nothing.
// Must run inside a <Suspense> boundary (Cache Components reads cookies).
export const requireUnauth = async () => {
  const { userId } = await auth();

  if (userId) {
    redirect(AFTER_SIGN_IN_PATH);
  }
};
