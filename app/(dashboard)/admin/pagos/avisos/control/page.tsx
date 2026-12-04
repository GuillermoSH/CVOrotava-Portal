import { redirect } from "next/navigation";

import { appRoutes } from "@/lib/constants";

/** El control de envíos vive ya en la página de avisos. */
export default function RemindersControlPage() {
  redirect(appRoutes.payments.reminders);
}
