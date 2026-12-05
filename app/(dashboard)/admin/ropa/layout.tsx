import type { ReactNode } from "react";

import { ClothingBoard } from "@/components/clothing/ClothingBoardNav";

export default function ClothingAdminLayout({ children }: { children: ReactNode }) {
  return <ClothingBoard>{children}</ClothingBoard>;
}
