"use client";

import { createContext, useContext } from "react";

export type K3Joined = { name?: string; house: { name: string; crest: string } | null; verified: boolean; go: string };

/** Set by the Bulan K3 auth panel around the login and sign-up forms. */
export type K3AuthHooks = {
  /** After sign-up: show the member card with the House instead of navigating straight away. */
  celebrate: (j: K3Joined) => void;
  /** After a successful login: lets the panel close itself (the form still navigates). */
  signedIn: () => void;
};

export const K3AuthCtx = createContext<K3AuthHooks | null>(null);

/** Null outside the K3 panel (the Mooniverse pages behave as before). */
export const useK3Auth = () => useContext(K3AuthCtx);
