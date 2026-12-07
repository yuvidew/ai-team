import "server-only"

import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"

export const SIGN_IN_PATH = "/sign-in"
export const AFTER_SIGN_IN_PATH = "/"

/**
 * Use in Server Components of protected pages.
 * Redirects to the sign-in page when there is no session,
 * otherwise returns the Clerk auth object (with a non-null userId).
 *
 * Must run inside a <Suspense> boundary (Cache Components reads cookies).
 */
export async function requireAuth() {
  const session = await auth()

  if (!session.userId) {
    redirect(SIGN_IN_PATH)
  }

  return { ...session, userId: session.userId }
}

/**
 * Use in Server Components of public-only pages (sign-in, sign-up).
 * Redirects signed-in users away, otherwise does nothing.
 *
 * Must run inside a <Suspense> boundary (Cache Components reads cookies).
 */
export async function requireUnauth() {
  const { userId } = await auth()

  if (userId) {
    redirect(AFTER_SIGN_IN_PATH)
  }
}
