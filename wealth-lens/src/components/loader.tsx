"use client";
import dynamic from "next/dynamic";
import { Mark } from "./mark";

/** The whole app reads on-device data, so it renders in the browser only. */
const App = dynamic(() => import("./app"), { ssr: false, loading: () => <div className="grid min-h-dvh place-items-center" role="status" aria-label="Wealth Lens"><Mark className="size-14 animate-pulse" /></div> });
export const Loader = () => <App />;
