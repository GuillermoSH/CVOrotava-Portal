import { Mail, Phone } from "lucide-react";

import { buttonClassName } from "@/components/club/Button";
import { WhatsAppGlyph } from "@/components/shared/WhatsAppGlyph";
import { phoneHref } from "@/lib/roster/phone-href";
import { signupWhatsappUrl } from "@/lib/signup/format";
import type { Signup } from "@/lib/signup/repository";
import { cn } from "@/lib/utils";

/** WhatsApp, llamada y correo, según el contacto que dejó. */
export function SignupContactActions({ signup, className }: { signup: Signup; className?: string }) {
  const whatsapp = signupWhatsappUrl(signup.contactPhone, signup.fullName);
  const button = buttonClassName({ variant: "secondary", size: "icon" });

  return (
    <div className={cn("flex shrink-0 items-center gap-1.5", className)}>
      {whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className={button}
          aria-label={`WhatsApp: ${signup.fullName}`}
          title="WhatsApp"
        >
          <WhatsAppGlyph className="size-4" />
        </a>
      ) : null}
      {signup.contactPhone ? (
        <a href={phoneHref(signup.contactPhone)} className={button} aria-label={`Llamar: ${signup.fullName}`} title="Llamar">
          <Phone className="size-4" aria-hidden />
        </a>
      ) : null}
      {signup.contactEmail ? (
        <a
          href={`mailto:${signup.contactEmail}`}
          className={button}
          aria-label={`Escribir correo: ${signup.fullName}`}
          title="Correo"
        >
          <Mail className="size-4" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
