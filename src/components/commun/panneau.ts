/** Une fiche s'ouvre à droite, sur toute la hauteur : la liste reste visible derrière. */
export const PANNEAU_LATERAL =
  "left-auto right-0 top-0 flex h-dvh max-h-dvh w-full translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:p-0 data-[state=open]:zoom-in-100 data-[state=open]:slide-in-from-right data-[state=closed]:zoom-out-100 data-[state=closed]:slide-out-to-right";

export const ONGLETS =
  "h-auto w-full justify-start gap-5 overflow-x-auto rounded-none border-b bg-transparent p-0 px-5";
export const ONGLET =
  "rounded-none border-b-2 border-transparent px-0 pb-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none";
