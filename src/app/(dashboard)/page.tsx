import { Suspense } from "react";

import { requireAuth } from "@/lib/auth-utils";
import { HomeView } from "@/features/home/_components/home-view";


/**
 * @component AuthedHome
 * @description Runs the auth gate (reads cookies) inside Suspense, then renders the home view.
 */
const AuthedHome = async () => {
  await requireAuth();

  return <HomeView />;
};

/**
 * @component Home
 * @description Home page: the auth gate lives in a Suspense-wrapped child so the page shell can prerender.
 */
const Home = () => {
  return (
    <Suspense>
      <AuthedHome />
    </Suspense>
  );
};

export default Home;
