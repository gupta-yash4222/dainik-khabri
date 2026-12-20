"use client";

import dynamic from "next/dynamic";

// The app keeps its state in localStorage, so it renders only in the browser.
const App = dynamic(() => import("./App"), {
  ssr: false,
  loading: () => <p className="p-6 text-center text-stone-600">लोड हो रहा है…</p>,
});

export function ClientApp() {
  return <App />;
}
