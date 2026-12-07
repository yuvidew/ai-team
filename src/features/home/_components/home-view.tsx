import { HomeEmpty } from "./home-empty";

/**
 * @component HomeView
 * @description The home page view; composes the empty state (the chat list comes later).
 */
export const HomeView = () => (
  <div className="flex min-h-screen flex-1">
    <HomeEmpty />
  </div>
);
