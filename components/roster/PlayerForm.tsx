"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  HeartPulse,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  Shirt,
  Trash2,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode, useRef } from "react";
import type { FieldError } from "react-hook-form";

import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { FormDate, FormInput, FormSelect, FormTextarea } from "@/components/club/forms";
import { Input } from "@/components/club/Input";
import { Label } from "@/components/club/Label";
import { SegmentedControl } from "@/components/club/SegmentedControl";
import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { TeamCreateSheet } from "@/components/roster/TeamCreateSheet";
import { PLAYER_PHOTO_SOURCE, PlayerPhotoSection } from "@/components/roster/PlayerPhotoSection";
import { uploadPhoto } from "@/components/shared/PhotoSection";
import { PlayerStatusActions } from "@/components/roster/PlayerStatusActions";
import { PlayerFeeSection, type PlayerExemptionInfo, type PlayerFeeMode } from "@/components/roster/PlayerFeeSection";
import { PlayerKitCard } from "@/components/roster/PlayerKitCard";
import { SectionHeading, ToggleRow } from "@/components/roster/ToggleRow";
import { GARMENT_CATEGORIES, type PlayerGarmentSizes } from "@/lib/roster/garment-sizes";
import {
  createPlayerAction,
  deletePlayersAction,
  setPlayerActiveAction,
  updatePlayerAction,
} from "@/lib/actions/roster/players";
import { contactsForPlayerAge, isLegalAdult, usesSelfContact } from "@/lib/roster/age";
import {
  formatPlayerAddress,
  hasStructuredAddress,
  provinceSelectOptions,
  streetTypeSelectOptions,
} from "@/lib/roster/address";
import {
  appliesExtendedMonthlyFee,
  DEFAULT_PLAYER_PROVINCE,
  formatTeamCategory,
  GUARDIAN_RELATIONSHIP_LABELS,
  GUARDIAN_RELATIONSHIPS,
  PLAYER_GENDER_LABELS,
  PLAYER_GENDERS,
  type ContactRelationship,
  type GuardianRelationship,
  type PlayerGender,
} from "@/lib/roster/constants";
import { isNieDocument, isSpanishNationality } from "@/lib/roster/document";
import {
  docsDeliveredAtToInput,
  formatDocsDeliveredShort,
  getPlayerOnboardingStatus,
  isDocsDeliveryDateRelevant,
} from "@/lib/roster/onboarding";
import { getPlayerProfileCompleteness } from "@/lib/roster/profile-completeness";
import {
  unchangedPlayerFields,
  type PreservablePlayerValues,
} from "@/lib/roster/player-update";
import { createPlayerSchema, updatePlayerSchema } from "@/lib/roster/schemas";
import {
  firstPlayerErrorField,
  focusPlayerField,
  mapPlayerSchemaIssues,
} from "@/lib/roster/validators";
import { appRoutes } from "@/lib/constants";
import { getCurrentSeason } from "@/lib/season";
import type { ClothingSize, PlayerContact, PlayerWithDetails, Team } from "@/lib/types/db";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const stickyActionClass = "min-h-9 h-9 px-3 text-sm";

function todayIsoDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function selfContactFrom(
  contacts: PlayerContact[],
  birthDate: string | null,
  teamCategory?: string | null,
) {
  const self = contacts.find((contact) => contact.relationship === "jugador");
  const source =
    self ??
    (usesSelfContact({ birthDate, teamCategory }) ? contacts[0] : undefined);
  return { phone: source?.phone ?? "", email: source?.email ?? "" };
}

function toFieldError(errors: Record<string, string>, name: string): FieldError | undefined {
  const message = errors[name];
  return message ? { type: "manual", message } : undefined;
}

type ContactDraft = {
  full_name: string;
  relationship: GuardianRelationship;
  phone: string;
  email: string;
};

const emptyContact = (): ContactDraft => ({
  full_name: "",
  relationship: "madre",
  phone: "",
  email: "",
});

function toFamilyDrafts(contacts: PlayerContact[]): ContactDraft[] {
  const family = contacts.filter((contact) => contact.relationship !== "jugador");
  if (!family.length) return [emptyContact()];
  return family.map((contact) => ({
    full_name: contact.full_name,
    relationship: GUARDIAN_RELATIONSHIPS.includes(contact.relationship as GuardianRelationship)
      ? (contact.relationship as GuardianRelationship)
      : "madre",
    phone: contact.phone ?? "",
    email: contact.email ?? "",
  }));
}

type PlayerFormSnapshot = {
  firstName: string;
  lastName: string;
  birthDate: string;
  dni: string;
  birthCountry: string;
  nationality: string;
  teamId: string;
  gender: PlayerGender | "";
  size: ClothingSize | "";
  streetType: string;
  street: string;
  streetNumber: string;
  door: string;
  postalCode: string;
  municipality: string;
  province: string;
  licenseCompleted: boolean;
  spanishLicenseCompleted: boolean;
  papersReceived: boolean;
  docsDelivered: boolean;
  docsDeliveredAt: string;
  photoTaken: boolean;
  photoConsent: boolean;
  inWhatsappGroup: boolean;
  paysExtendedMonthly: boolean;
  paysAsSenior: boolean;
  jerseyNumber: string;
  garmentSizes: PlayerGarmentSizes;
  medicalNotes: string;
  contacts: ContactDraft[];
  selfPhone: string;
  selfEmail: string;
};

function snapshotKey(snapshot: PlayerFormSnapshot): string {
  return JSON.stringify(snapshot);
}

function buildFormSnapshot(input: PlayerFormSnapshot): PlayerFormSnapshot {
  return {
    ...input,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    birthDate: input.birthDate.trim(),
    dni: input.dni.trim(),
    birthCountry: input.birthCountry.trim(),
    nationality: input.nationality.trim(),
    teamId: input.teamId,
    gender: input.gender,
    size: input.size,
    streetType: input.streetType.trim(),
    street: input.street.trim(),
    streetNumber: input.streetNumber.trim(),
    door: input.door.trim(),
    postalCode: input.postalCode.trim(),
    municipality: input.municipality.trim(),
    province: input.province.trim(),
    medicalNotes: input.medicalNotes.trim(),
    selfPhone: input.selfPhone.trim(),
    selfEmail: input.selfEmail.trim(),
    contacts: input.contacts.map((c) => ({
      full_name: c.full_name.trim(),
      relationship: c.relationship,
      phone: c.phone.trim(),
      email: c.email.trim(),
    })),
  };
}

export function PlayerForm({
  teams,
  player,
  canWrite,
  canDelete = false,
  listHref = appRoutes.players.list,
  exemption,
  navigation,
  notice,
  children,
}: {
  teams: Team[];
  player?: PlayerWithDetails;
  canWrite: boolean;
  /** Hard delete — solo admin. */
  canDelete?: boolean;
  /** Listado con filtros al volver. */
  listHref?: string;
  /** Exención de pagos de la temporada (solo al editar un jugador existente). */
  exemption?: PlayerExemptionInfo | null;
  /** Anterior / siguiente de la lista, a la derecha de la barra superior. */
  navigation?: ReactNode;
  /** Aviso destacado arriba de la ficha, antes de las secciones (p. ej. las anotaciones). */
  notice?: ReactNode;
  /** Secciones extra al final de la columna principal (p. ej. la ropa del jugador). */
  children?: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const season = player?.season ?? getCurrentSeason();

  const [firstName, setFirstName] = useState(player?.first_name ?? "");
  const [lastName, setLastName] = useState(player?.last_name ?? "");
  const [birthDate, setBirthDate] = useState(player?.birth_date ?? "");
  const [dni, setDni] = useState(player?.dni ?? "");
  const [birthCountry, setBirthCountry] = useState(player?.birth_country ?? "");
  const [nationality, setNationality] = useState(player?.nationality ?? "");
  const [teamId, setTeamId] = useState(player?.team_id ?? teams[0]?.id ?? "");
  const [gender, setGender] = useState<PlayerGender | "">(() => {
    if (player?.gender === "male" || player?.gender === "female") return player.gender;
    const initialTeam =
      teams.find((t) => t.id === (player?.team_id ?? teams[0]?.id ?? "")) ?? null;
    if (initialTeam && initialTeam.gender !== "mixed") return initialTeam.gender;
    return "";
  });
  const [size, setSize] = useState<ClothingSize | "">(player?.clothing_size ?? "");
  const [streetType, setStreetType] = useState(player?.address_street_type ?? "");
  const [street, setStreet] = useState(player?.address_street ?? "");
  const [streetNumber, setStreetNumber] = useState(player?.address_number ?? "");
  const [door, setDoor] = useState(player?.address_door ?? "");
  const [postalCode, setPostalCode] = useState(player?.address_postal_code ?? "");
  const [municipality, setMunicipality] = useState(player?.address_municipality ?? "");
  const [province, setProvince] = useState(player?.address_province ?? DEFAULT_PLAYER_PROVINCE);
  const [licenseCompleted, setLicenseCompleted] = useState(player?.license_completed ?? false);
  const [spanishLicenseCompleted, setSpanishLicenseCompleted] = useState(
    player?.spanish_license_completed ?? false,
  );
  const [papersReceived, setPapersReceived] = useState(player?.registration_papers_received ?? false);
  const [docsDelivered, setDocsDelivered] = useState(player?.docs_delivered_to_family ?? false);
  const [docsDeliveredAt, setDocsDeliveredAt] = useState(
    () => docsDeliveredAtToInput(player?.docs_delivered_at),
  );
  const [photoTaken, setPhotoTaken] = useState(player?.photo_taken ?? false);
  /** Foto elegida durante el alta: se sube en cuanto la ficha existe. */
  const stagedPhoto = useRef<Blob | null>(null);
  const [photoConsent, setPhotoConsent] = useState(player?.photo_consent ?? false);
  const [inWhatsappGroup, setInWhatsappGroup] = useState(player?.in_whatsapp_group ?? false);
  const [paysExtendedMonthly, setPaysExtendedMonthly] = useState(
    player?.pays_extended_monthly ?? false,
  );
  const [paysAsSenior, setPaysAsSenior] = useState(player?.pays_as_senior ?? false);
  const [jerseyNumber, setJerseyNumber] = useState(
    player?.jersey_number != null ? String(player.jersey_number) : "",
  );
  const [garmentSizes, setGarmentSizes] = useState<PlayerGarmentSizes>(
    (player?.garment_sizes as PlayerGarmentSizes | undefined) ?? {},
  );
  const feeMode: PlayerFeeMode = paysAsSenior ? "senior" : paysExtendedMonthly ? "extended" : "standard";
  function setFeeMode(next: PlayerFeeMode) {
    setPaysExtendedMonthly(next === "extended");
    setPaysAsSenior(next === "senior");
  }
  const [medicalNotes, setMedicalNotes] = useState(player?.medical_notes ?? "");
  const [contacts, setContacts] = useState<ContactDraft[]>(() => toFamilyDrafts(player?.contacts ?? []));
  const initialTeamCategory =
    teams.find((t) => t.id === (player?.team_id ?? teams[0]?.id ?? ""))?.category ?? null;
  const [selfPhone, setSelfPhone] = useState(
    () =>
      selfContactFrom(
        player?.contacts ?? [],
        player?.birth_date ?? null,
        player?.team?.category ?? initialTeamCategory,
      ).phone,
  );
  const [selfEmail, setSelfEmail] = useState(
    () =>
      selfContactFrom(
        player?.contacts ?? [],
        player?.birth_date ?? null,
        player?.team?.category ?? initialTeamCategory,
      ).email,
  );
  const [altaExpanded, setAltaExpanded] = useState(() => {
    if (!player) return true;
    return !getPlayerOnboardingStatus(player).isComplete;
  });

  const currentSnapshot = useMemo(
    () =>
      buildFormSnapshot({
        firstName,
        lastName,
        birthDate,
        dni,
        birthCountry,
        nationality,
        teamId,
        gender,
        size,
        streetType,
        street,
        streetNumber,
        door,
        postalCode,
        municipality,
        province,
        licenseCompleted,
        spanishLicenseCompleted,
        papersReceived,
        docsDelivered,
        docsDeliveredAt,
        photoTaken,
        photoConsent,
        inWhatsappGroup,
        paysExtendedMonthly,
        paysAsSenior,
        jerseyNumber,
        garmentSizes,
        medicalNotes,
        contacts,
        selfPhone,
        selfEmail,
      }),
    [
      firstName,
      lastName,
      birthDate,
      dni,
      birthCountry,
      nationality,
      teamId,
      gender,
      size,
      streetType,
      street,
      streetNumber,
      door,
      postalCode,
      municipality,
      province,
      licenseCompleted,
      spanishLicenseCompleted,
      papersReceived,
      docsDelivered,
      docsDeliveredAt,
      photoTaken,
      photoConsent,
      inWhatsappGroup,
      paysExtendedMonthly,
      paysAsSenior,
      jerseyNumber,
      garmentSizes,
      medicalNotes,
      contacts,
      selfPhone,
      selfEmail,
    ],
  );

  // Valores de los campos que otros flujos también editan (WhatsApp, checklist, equipo en
  // bloque, bajas), tal y como estaban al cargar la ficha. Lo que no se toque aquí no se
  // escribe al guardar, para no revertir cambios hechos desde otro sitio.
  const [sharedBaseline, setSharedBaseline] = useState<PreservablePlayerValues>(() => ({
    team_id: teamId || null,
    gender: gender || null,
    license_completed: licenseCompleted,
    spanish_license_completed: spanishLicenseCompleted,
    registration_papers_received: papersReceived,
    docs_delivered_to_family: docsDelivered,
    docs_delivered_at: docsDelivered ? docsDeliveredAt || null : null,
    photo_taken: photoTaken,
    photo_consent: photoConsent,
    in_whatsapp_group: inWhatsappGroup,
    pays_extended_monthly: paysExtendedMonthly,
    is_active: player?.is_active ?? true,
  }));

  const [savedSnapshotKey, setSavedSnapshotKey] = useState(() =>
    player ? snapshotKey(currentSnapshot) : "",
  );

  // Nuevo: siempre se puede guardar. Edición: solo con cambios pendientes.
  const isDirty = !player || snapshotKey(currentSnapshot) !== savedSnapshotKey;

  const isAdult = useMemo(() => isLegalAdult(birthDate || null), [birthDate]);
  const teamCategory = useMemo(
    () => teams.find((t) => t.id === teamId)?.category ?? null,
    [teams, teamId],
  );
  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === teamId) ?? null,
    [teams, teamId],
  );
  const genderRequired = selectedTeam?.gender === "mixed";
  const selfContact = useMemo(
    () => usesSelfContact({ birthDate: birthDate || null, teamCategory }),
    [birthDate, teamCategory],
  );
  const isNie = useMemo(() => isNieDocument(dni), [dni]);
  const showNieExtras =
    isNie || Boolean(birthCountry.trim()) || Boolean(nationality.trim() && !isSpanishNationality(nationality));
  const addressDraft = {
    street_type: streetType,
    street,
    number: streetNumber,
    door,
    postal_code: postalCode,
    municipality,
    province,
    fallback: player?.address ?? "",
  };
  const structuredAddress = hasStructuredAddress(addressDraft);
  const legacyAddress =
    !structuredAddress && player?.address?.trim() ? player.address.trim() : "";
  const onboarding = useMemo(
    () =>
      getPlayerOnboardingStatus({
        registration_papers_received: papersReceived,
        docs_delivered_to_family: docsDelivered,
        photo_taken: photoTaken,
        license_completed: licenseCompleted,
        spanish_license_completed: spanishLicenseCompleted,
        docs_delivered_at: docsDeliveredAt || null,
      }),
    [papersReceived, docsDelivered, photoTaken, licenseCompleted, spanishLicenseCompleted, docsDeliveredAt],
  );
  const profileCompleteness = useMemo(() => {
    const draftContacts = selfContact
      ? [
          {
            full_name: `${firstName} ${lastName}`.trim(),
            relationship: "jugador",
            phone: selfPhone,
            email: selfEmail,
          },
        ]
      : contacts.map((contact) => ({
          full_name: contact.full_name,
          relationship: contact.relationship,
          phone: contact.phone,
          email: contact.email,
        }));

    return getPlayerProfileCompleteness({
      first_name: firstName,
      last_name: lastName,
      dni,
      birth_date: birthDate || null,
      birth_country: birthCountry,
      gender: gender || null,
      team: selectedTeam
        ? { category: selectedTeam.category, gender: selectedTeam.gender }
        : teamCategory
          ? { category: teamCategory }
          : null,
      address_street_type: streetType,
      address_street: street,
      address_number: streetNumber,
      address_postal_code: postalCode,
      address_municipality: municipality,
      address_province: province,
      contacts: draftContacts,
    });
  }, [
    selfContact,
    firstName,
    lastName,
    selfPhone,
    selfEmail,
    contacts,
    dni,
    birthDate,
    birthCountry,
    gender,
    selectedTeam,
    teamCategory,
    streetType,
    street,
    streetNumber,
    postalCode,
    municipality,
    province,
  ]);
  const showDocsDate = isDocsDeliveryDateRelevant({
    docs_delivered_to_family: docsDelivered,
    registration_papers_received: papersReceived,
  });
  const docsDateLabel = formatDocsDeliveredShort(
    showDocsDate && docsDeliveredAt ? `${docsDeliveredAt}T12:00:00` : null,
  );
  const readOnly = !canWrite;
  const currentPlayerName = `${firstName} ${lastName}`.trim() || player?.full_name || "";
  const canSave = canWrite && !pending && (!player || isDirty);
  const saveLabel = pending ? "Guardando…" : player ? "Guardar ficha" : "Dar de alta";
  const mobileSaveLabel = pending ? "Guardando…" : player ? "Guardar" : "Dar de alta";
  const saveDisabledReason =
    player && !isDirty && !pending ? "Sin cambios pendientes" : undefined;
  const teamOptions = [
    { value: "", label: "Sin equipo" },
    ...teams.map((team) => ({
      value: team.id,
      label: `${team.name} · ${formatTeamCategory(team.category)}`,
    })),
  ];
  const altaCollapsible = onboarding.isComplete;
  const showAltaSteps = !altaCollapsible || altaExpanded;

  useEffect(() => {
    if (!onboarding.isComplete) setAltaExpanded(true);
  }, [onboarding.isComplete]);

  function clearError(name: string) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function handleDocsDeliveredChange(value: boolean) {
    setDocsDelivered(value);
    if (value) {
      setDocsDeliveredAt((prev) => prev || docsDeliveredAtToInput(new Date().toISOString()));
    } else {
      setDocsDeliveredAt("");
    }
  }

  function updateContact(index: number, patch: Partial<ContactDraft>) {
    setContacts((prev) => prev.map((contact, i) => (i === index ? { ...contact, ...patch } : contact)));
    if (patch.full_name != null) clearError(`contact-name-${index}`);
    if (patch.relationship != null) clearError(`contact-relationship-${index}`);
    if (patch.phone != null) clearError(`contact-phone-${index}`);
    if (patch.email != null) clearError(`contact-email-${index}`);
  }

  function applySelfContactMode(nextSelf: boolean, prevSelf: boolean) {
    if (nextSelf && !prevSelf) {
      setSelfPhone((prev) => prev.trim() || contacts[0]?.phone || "");
      setSelfEmail((prev) => prev.trim() || contacts[0]?.email || "");
    }
    if (!nextSelf && prevSelf) {
      setContacts((prev) => {
        const list = prev.length ? prev : [emptyContact()];
        const first = list[0] ?? emptyContact();
        return [
          {
            ...first,
            phone: first.phone.trim() || selfPhone,
            email: first.email.trim() || selfEmail,
          },
          ...list.slice(1),
        ];
      });
    }
  }

  function handleBirthDateChange(value: string) {
    const prevSelf = usesSelfContact({ birthDate: birthDate || null, teamCategory });
    const nextSelf = usesSelfContact({ birthDate: value || null, teamCategory });
    setBirthDate(value);
    clearError("birth_date");
    applySelfContactMode(nextSelf, prevSelf);
  }

  function handleTeamChange(nextTeamId: string) {
    const prevCategory = teamCategory;
    const nextTeam = teams.find((t) => t.id === nextTeamId) ?? null;
    const nextCategory = nextTeam?.category ?? null;
    const prevSelf = usesSelfContact({ birthDate: birthDate || null, teamCategory: prevCategory });
    const nextSelf = usesSelfContact({ birthDate: birthDate || null, teamCategory: nextCategory });
    setTeamId(nextTeamId);
    if (nextTeam && nextTeam.gender !== "mixed") {
      setGender(nextTeam.gender);
      clearError("gender");
    }
    if (!appliesExtendedMonthlyFee(nextCategory)) {
      setPaysExtendedMonthly(false);
      setPaysAsSenior(false);
    }
    applySelfContactMode(nextSelf, prevSelf);
  }

  function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canWrite) return;
    if (player && !isDirty) return;

    const selectedTeam = teams.find((t) => t.id === teamId) ?? null;
    if (selectedTeam?.gender === "mixed" && gender !== "male" && gender !== "female") {
      setFieldErrors({ gender: "Indica el sexo del jugador" });
      appToast.error("Revisa el campo marcado");
      requestAnimationFrame(() => focusPlayerField("gender"));
      return;
    }

    const draftContacts: {
      full_name: string;
      relationship: ContactRelationship;
      phone: string;
      email: string;
      is_primary: boolean;
    }[] = selfContact
      ? [
          {
            full_name: `${firstName} ${lastName}`.trim(),
            relationship: "jugador",
            phone: selfPhone,
            email: selfEmail,
            is_primary: true,
          },
        ]
      : contacts.map((contact, index) => ({
          ...contact,
          is_primary: index === 0,
        }));

    const sharedValues: PreservablePlayerValues = {
      team_id: teamId || null,
      gender: gender || null,
      license_completed: licenseCompleted,
      spanish_license_completed: spanishLicenseCompleted,
      registration_papers_received: papersReceived,
      docs_delivered_to_family: docsDelivered,
      docs_delivered_at: docsDelivered ? docsDeliveredAt || null : null,
      photo_taken: photoTaken,
      photo_consent: photoConsent,
      in_whatsapp_group: inWhatsappGroup,
      pays_extended_monthly: paysExtendedMonthly,
      is_active: player?.is_active ?? true,
    };

    const payload = {
      first_name: firstName,
      last_name: lastName,
      birth_date: birthDate,
      dni,
      team_id: teamId || null,
      gender: gender || null,
      season,
      license_completed: licenseCompleted,
      spanish_license_completed: spanishLicenseCompleted,
      registration_papers_received: papersReceived,
      docs_delivered_to_family: docsDelivered,
      docs_delivered_at: docsDelivered ? docsDeliveredAt || null : null,
      photo_taken: photoTaken,
      photo_consent: photoConsent,
      in_whatsapp_group: inWhatsappGroup,
      pays_extended_monthly: paysExtendedMonthly,
      pays_as_senior: paysAsSenior,
      jersey_number: jerseyNumber === "" ? null : Number(jerseyNumber),
      garment_sizes: garmentSizes,
      medical_notes: medicalNotes || undefined,
      clothing_size: size || null,
      address: formatPlayerAddress(addressDraft) || undefined,
      address_street_type: streetType,
      address_street: street,
      address_number: streetNumber,
      address_door: door || undefined,
      address_postal_code: postalCode,
      address_municipality: municipality,
      address_province: province,
      birth_country: birthCountry || undefined,
      nationality: nationality || undefined,
      is_active: player?.is_active ?? true,
      contacts: contactsForPlayerAge({
        birthDate: birthDate || null,
        firstName,
        lastName,
        teamCategory,
        contacts: draftContacts,
      }),
      ...(player
        ? {
            id: player.id,
            preserve_fields: unchangedPlayerFields(sharedBaseline, sharedValues),
          }
        : {}),
    };

    const parsed = player ? updatePlayerSchema.safeParse(payload) : createPlayerSchema.safeParse(payload);
    if (!parsed.success) {
      const errors = mapPlayerSchemaIssues(parsed.error.issues, selfContact);
      setFieldErrors(errors);
      const count = Object.keys(errors).length;
      appToast.error(count === 1 ? "Revisa el campo marcado" : `Revisa los ${count} campos marcados`);
      const first = firstPlayerErrorField(errors);
      if (first) requestAnimationFrame(() => focusPlayerField(first));
      return;
    }

    setFieldErrors({});

    startTransition(async () => {
      const result = player ? await updatePlayerAction(payload) : await createPlayerAction(payload);
      if (!result.ok) {
        appToast.error(result.error);
        if (result.field === "jersey_number") {
          setFieldErrors({ jersey_number: result.error });
          requestAnimationFrame(() => focusPlayerField("jersey_number"));
        }
        return;
      }
      appToast.success(player ? "Ficha guardada" : "Jugador dado de alta");
      if (!player && stagedPhoto.current && result.id) {
        const photo = await uploadPhoto(PLAYER_PHOTO_SOURCE, result.id, stagedPhoto.current);
        if (!photo.ok) {
          appToast.error(`Jugador dado de alta, pero la foto no se subió: ${photo.error}`);
        }
      }
      if (player) {
        setSavedSnapshotKey(snapshotKey(currentSnapshot));
        setSharedBaseline(sharedValues);
        router.refresh();
      } else {
        router.push(listHref);
        router.refresh();
      }
    });
  }

  return (
    <div className="clothing-page-with-sticky clothing-page-with-sticky--tall -mt-4 flex min-h-full flex-col lg:-mt-6">
      {/* Barra superior fija, a ras del borde del main (compensa py-4 / lg:py-6): volver, nombre
          del jugador, navegación entre fichas y acciones. Sustituye a la cabecera del shell. */}
      <div className="sticky top-[-1rem] z-20 lg:top-[-1.5rem] -mx-4 mb-6 flex h-14 items-center gap-2 border-b border-[var(--club-border)] bg-background px-4 md:-mx-6 md:gap-3 md:px-6">
        <Link
          href={listHref}
          aria-label="Volver al listado"
          title="Volver al listado"
          className={cn("btn-secondary shrink-0 !px-0", "size-9 min-h-9 justify-center")}
        >
          <ChevronLeft className="size-5" aria-hidden strokeWidth={2.25} />
        </Link>

        {player ? (
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-[-0.01em] text-foreground md:text-xl">
              {currentPlayerName}
            </h1>
            <p className="flex min-w-0 items-center gap-2 truncate text-xs text-muted-foreground">
              <span className="truncate">{selectedTeam?.name ?? "Sin equipo"}</span>
              {player.is_active === false ? (
                <Badge variant="warning" className="text-[11px]">
                  Baja
                </Badge>
              ) : null}
              {!profileCompleteness.isComplete ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 text-[var(--club-warning-strong)]"
                  title={`Faltan: ${profileCompleteness.missingFields.join(", ")}`}
                >
                  <AlertTriangle className="size-3.5" aria-hidden />
                  Ficha incompleta
                </span>
              ) : null}
            </p>
          </div>
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-[-0.01em] text-foreground md:text-xl">
            Nuevo jugador
          </h1>
        )}

        {navigation ? <div className="shrink-0">{navigation}</div> : null}

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          {canWrite && player ? <PlayerStatusActions player={player} /> : null}
          {canDelete && player ? (
            <Button
              type="button"
              variant="secondary"
              aria-label="Eliminar jugador"
              title="Eliminar jugador"
              className="size-9 min-h-9 !px-0 text-[var(--club-danger)]"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          ) : null}
          {canWrite ? (
            <Button
              type="button"
              className={stickyActionClass}
              disabled={!canSave}
              title={saveDisabledReason}
              onClick={() => handleSubmit()}
            >
              {saveLabel}
            </Button>
          ) : null}
        </div>
      </div>

      <form
        noValidate
        autoComplete="off"
        data-1p-ignore="true"
        data-lpignore="true"
        data-bwignore="true"
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col gap-6 md:gap-5"
      >
        {!profileCompleteness.isComplete ? (
          <div
            role="status"
            className="rounded-xl border border-[color-mix(in_srgb,var(--club-warning)_45%,var(--club-border))] bg-[var(--club-warning-muted)] px-3 py-2.5 md:hidden"
          >
            <p className="text-sm font-semibold text-foreground">Ficha incompleta</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Faltan datos de la ficha web (aparte del alta federativa):{" "}
              {profileCompleteness.missingFields.join(", ")}.
            </p>
          </div>
        ) : null}

        {notice}

        <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-10">
          <aside className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start lg:sticky lg:top-20 lg:flex lg:flex-col">
          {canWrite ? (
            <PlayerPhotoSection
              playerId={player?.id}
              hasPhoto={Boolean(player?.photo_path)}
              playerName={`${firstName} ${lastName}`.trim() || player?.full_name}
              onStage={(blob) => {
                stagedPhoto.current = blob;
              }}
              onPhotoConfirmed={(marked) => {
                // La foto ya está en Storage + photo_path (y photo_taken si procedía).
                // Solo sincronizamos el checklist local sin marcar la ficha como sucia.
                if (!marked) return;
                setPhotoTaken(true);
                setSavedSnapshotKey(
                  snapshotKey(
                    buildFormSnapshot({
                      ...currentSnapshot,
                      photoTaken: true,
                    }),
                  ),
                );
              }}
            />
          ) : null}
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5 md:border-t-0 md:pt-0 lg:border-t lg:pt-8">
            <SectionHeading icon={Shirt} title="Equipo" />
            {teams.length === 0 ? (
              <p className="text-sm text-muted-foreground">Crea un equipo para asignar el equipo principal.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="min-w-0 flex-1">
                  <FormSelect
                    label="Equipo principal"
                    name="team_id"
                    value={teamId}
                    disabled={readOnly}
                    onChange={(e) => handleTeamChange(e.target.value)}
                    options={teamOptions}
                    placeholder="Selecciona equipo…"
                  />
                </div>
                {canWrite ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 min-h-11 w-fit shrink-0"
                    onClick={() => setTeamSheetOpen(true)}
                  >
                    <Plus className="size-4" aria-hidden />
                    Nuevo equipo
                  </Button>
                ) : null}
              </div>
            )}
            {selectedTeam?.gender === "mixed" ? (
              <p className="text-xs text-muted-foreground">
                Equipo mixto: el sexo del jugador se define en Identidad
                {gender ? ` (${PLAYER_GENDER_LABELS[gender]})` : ""}.
              </p>
            ) : null}
            {teams.length === 0 && canWrite ? (
              <Button
                type="button"
                variant="secondary"
                className="h-11 min-h-11 w-fit"
                onClick={() => setTeamSheetOpen(true)}
              >
                <Plus className="size-4" aria-hidden />
                Nuevo equipo
              </Button>
            ) : null}
          </section>
          </aside>
          <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            <SectionHeading icon={UserRound} title="Identidad" />
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <FormInput
                label="Nombre"
                name="first_name"
                className="min-h-11 md:min-h-10"
                value={firstName}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "first_name")}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  clearError("first_name");
                }}
              />
              <FormInput
                label="Apellidos"
                name="last_name"
                className="min-h-11 md:min-h-10"
                value={lastName}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "last_name")}
                onChange={(e) => {
                  setLastName(e.target.value);
                  clearError("last_name");
                }}
              />
              <div className="flex flex-col gap-1.5">
                <FormDate
                  label="Fecha de nacimiento"
                  name="birth_date"
                  className="min-h-11 md:min-h-10"
                  value={birthDate}
                  disabled={readOnly}
                  required
                  max={todayIsoDate()}
                  error={toFieldError(fieldErrors, "birth_date")}
                  onChange={(e) => handleBirthDateChange(e.target.value)}
                />
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {birthDate ? (
                    <>
                      <Badge variant={isAdult ? "info" : "secondary"} className="text-[11px]">
                        {isAdult ? "Mayor de edad" : "Menor"}
                      </Badge>
                      <span>
                        {selfContact
                          ? teamCategory === "junior" && !isAdult
                            ? "En Júnior el teléfono y el email son los del jugador."
                            : "El teléfono y el email son los del jugador."
                          : "El contacto es de madre, padre o tutor."}
                      </span>
                    </>
                  ) : (
                    "Si no hay fecha, la ficha se trata como menor."
                  )}
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <FormInput
                  label="DNI / NIE"
                  name="dni"
                  className="min-h-11 uppercase md:min-h-10"
                  value={dni}
                  disabled={readOnly}
                  required
                  error={toFieldError(fieldErrors, "dni")}
                  onChange={(e) => {
                    setDni(e.target.value.toUpperCase());
                    clearError("dni");
                  }}
                />
                {isNie ? (
                  <p className="text-xs text-muted-foreground">
                    NIE: indica país de nacimiento
                    {nationality.trim() ? "" : " y la nacionalidad si no es española"}.
                  </p>
                ) : null}
              </div>
              <div
                id="gender"
                tabIndex={-1}
                className="flex flex-col gap-1.5 outline-none"
              >
                <Label className="text-sm font-medium text-foreground">
                  {genderRequired ? "Sexo *" : "Sexo"}
                </Label>
                <SegmentedControl
                  aria-label="Sexo del jugador"
                  size="sm"
                  value={gender}
                  options={PLAYER_GENDERS.map((item) => ({
                    value: item,
                    label: PLAYER_GENDER_LABELS[item],
                  }))}
                  onChange={(value) => {
                    if (readOnly) return;
                    setGender(value);
                    clearError("gender");
                  }}
                />
                {genderRequired ? (
                  <p className="text-xs text-[var(--club-warning-strong)]">
                    Obligatorio en equipo mixto.
                  </p>
                ) : null}
                {fieldErrors.gender ? (
                  <p className="text-xs text-destructive">{fieldErrors.gender}</p>
                ) : null}
              </div>
              {showNieExtras ? (
                <>
                  <FormInput
                    label="País de nacimiento"
                    name="birth_country"
                    className="min-h-11 md:min-h-10"
                    value={birthCountry}
                    disabled={readOnly}
                    required={isNie}
                    error={toFieldError(fieldErrors, "birth_country")}
                    onChange={(e) => {
                      setBirthCountry(e.target.value);
                      clearError("birth_country");
                    }}
                  />
                  <div className="flex flex-col gap-1.5">
                    <FormInput
                      label="Nacionalidad"
                      name="nationality"
                      className="min-h-11 md:min-h-10"
                      placeholder="Si no es española"
                      value={nationality}
                      disabled={readOnly}
                      error={toFieldError(fieldErrors, "nationality")}
                      onChange={(e) => {
                        setNationality(e.target.value);
                        clearError("nationality");
                      }}
                    />
                    <p className="text-xs text-muted-foreground">Déjalo vacío si es española.</p>
                  </div>
                </>
              ) : null}
            </div>
          </section>
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            <SectionHeading icon={MapPin} title="Domicilio" />
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <FormSelect
                label="Tipo de vía"
                name="address_street_type"
                value={streetType}
                disabled={readOnly}
                required
                placeholder="Calle, avenida…"
                options={streetTypeSelectOptions()}
                error={toFieldError(fieldErrors, "address_street_type")}
                onChange={(e) => {
                  setStreetType(e.target.value);
                  clearError("address_street_type");
                }}
              />
              <FormInput
                label="Vía"
                name="address_street"
                className="min-h-11 md:min-h-10"
                placeholder="Nombre de la calle"
                value={street}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "address_street")}
                onChange={(e) => {
                  setStreet(e.target.value);
                  clearError("address_street");
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-2.5">
              <FormInput
                label="Número"
                name="address_number"
                className="min-h-11 md:min-h-10"
                placeholder="s/n"
                value={streetNumber}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "address_number")}
                onChange={(e) => {
                  setStreetNumber(e.target.value);
                  clearError("address_number");
                }}
              />
              <FormInput
                label="Piso / puerta"
                name="address_door"
                className="min-h-11 md:min-h-10"
                value={door}
                disabled={readOnly}
                onChange={(e) => setDoor(e.target.value)}
              />
              <FormInput
                label="Código postal"
                name="address_postal_code"
                className="col-span-2 min-h-11 md:col-span-1 md:min-h-10"
                inputMode="numeric"
                maxLength={5}
                value={postalCode}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "address_postal_code")}
                onChange={(e) => {
                  setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 5));
                  clearError("address_postal_code");
                }}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
              <FormInput
                label="Municipio"
                name="address_municipality"
                className="min-h-11 md:min-h-10"
                value={municipality}
                disabled={readOnly}
                required
                error={toFieldError(fieldErrors, "address_municipality")}
                onChange={(e) => {
                  setMunicipality(e.target.value);
                  clearError("address_municipality");
                }}
              />
              <FormSelect
                label="Provincia"
                name="address_province"
                value={province}
                disabled={readOnly}
                required
                placeholder="Provincia"
                options={provinceSelectOptions(province)}
                error={toFieldError(fieldErrors, "address_province")}
                onChange={(e) => {
                  setProvince(e.target.value);
                  clearError("address_province");
                }}
              />
            </div>
            {legacyAddress ? (
              <p className="text-xs text-muted-foreground">
                Dirección anterior: {legacyAddress}. Se actualiza al rellenar los campos.
              </p>
            ) : null}
          </section>
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            {selfContact ? (
              <>
                <SectionHeading icon={Phone} title="Contacto del jugador" />
                <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
                  <FormInput
                    label="Teléfono"
                    name="player-phone"
                    className="min-h-11 md:min-h-10"
                    type="tel"
                    inputMode="tel"
                    value={selfPhone}
                    disabled={readOnly}
                    required
                    error={toFieldError(fieldErrors, "player-phone")}
                    onChange={(e) => {
                      setSelfPhone(e.target.value);
                      clearError("player-phone");
                    }}
                  />
                  <FormInput
                    label="Email"
                    name="player-email"
                    className="min-h-11 md:min-h-10"
                    type="email"
                    value={selfEmail}
                    disabled={readOnly}
                    required
                    error={toFieldError(fieldErrors, "player-email")}
                    onChange={(e) => {
                      setSelfEmail(e.target.value);
                      clearError("player-email");
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <SectionHeading
                  icon={Phone}
                  title="Contacto familiar"
                  action={
                    canWrite && contacts.length < 2 ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-10 shrink-0"
                        onClick={() =>
                          setContacts((prev) => [
                            ...prev,
                            {
                              ...emptyContact(),
                              relationship: prev[0]?.relationship === "madre" ? "padre" : "madre",
                            },
                          ])
                        }
                      >
                        <Plus className="size-4" aria-hidden />
                        Añadir
                      </Button>
                    ) : null
                  }
                />

                {contacts.map((contact, index) => (
                  <div
                    key={index}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border px-3 py-3 md:gap-2.5 md:px-3.5 md:py-3",
                      toFieldError(fieldErrors, `contact-name-${index}`) ||
                        toFieldError(fieldErrors, `contact-phone-${index}`) ||
                        toFieldError(fieldErrors, `contact-email-${index}`)
                        ? "border-destructive/40"
                        : "border-[var(--club-border)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-foreground">
                        {index === 0 ? "Contacto principal" : "Segundo contacto"}
                      </p>
                      {canWrite && contacts.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-9 text-muted-foreground hover:text-destructive"
                          onClick={() => setContacts((prev) => prev.filter((_, i) => i !== index))}
                          aria-label="Quitar contacto"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2 md:gap-2.5">
                      <FormInput
                        label="Nombre"
                        name={`contact-name-${index}`}
                        className="min-h-11 md:min-h-10"
                        value={contact.full_name}
                        disabled={readOnly}
                        required
                        error={toFieldError(fieldErrors, `contact-name-${index}`)}
                        onChange={(e) => updateContact(index, { full_name: e.target.value })}
                      />
                      <div className="flex flex-col gap-1.5">
                        <Label required>Parentesco</Label>
                        {readOnly ? (
                          <p className="flex min-h-10 items-center text-sm text-foreground">
                            {GUARDIAN_RELATIONSHIP_LABELS[contact.relationship]}
                          </p>
                        ) : (
                          <SegmentedControl
                            aria-label={`Parentesco del contacto ${index + 1}`}
                            value={contact.relationship}
                            onChange={(value) => updateContact(index, { relationship: value })}
                            options={GUARDIAN_RELATIONSHIPS.map((item) => ({
                              value: item,
                              label: GUARDIAN_RELATIONSHIP_LABELS[item],
                            }))}
                          />
                        )}
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 md:gap-2.5">
                      <FormInput
                        label="Teléfono"
                        name={`contact-phone-${index}`}
                        className="min-h-11 md:min-h-10"
                        type="tel"
                        inputMode="tel"
                        value={contact.phone}
                        disabled={readOnly}
                        required
                        error={toFieldError(fieldErrors, `contact-phone-${index}`)}
                        onChange={(e) => updateContact(index, { phone: e.target.value })}
                      />
                      <FormInput
                        label="Email"
                        name={`contact-email-${index}`}
                        className="min-h-11 md:min-h-10"
                        type="email"
                        value={contact.email}
                        disabled={readOnly}
                        required
                        error={toFieldError(fieldErrors, `contact-email-${index}`)}
                        onChange={(e) => updateContact(index, { email: e.target.value })}
                      />
                    </div>
                  </div>
                ))}
              </>
            )}
          </section>
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeading icon={ClipboardCheck} title="Alta federativa" />
              <div className="flex items-center gap-2">
                <Badge variant={onboarding.isComplete ? "success" : "warning"} className="text-[11px]">
                  {onboarding.summary}
                  {showDocsDate && docsDateLabel ? ` · Docs ${docsDateLabel}` : null}
                </Badge>
                {altaCollapsible ? (
                  <button
                    type="button"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-[var(--club-surface-2)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-expanded={showAltaSteps}
                    onClick={() => setAltaExpanded((open) => !open)}
                  >
                    {showAltaSteps ? "Ocultar" : "Ver pasos"}
                    <ChevronDown
                      className={cn("size-3.5 transition-transform", showAltaSteps && "rotate-180")}
                      aria-hidden
                    />
                  </button>
                ) : null}
              </div>
            </div>

            {showAltaSteps ? (
              <ol className="flex flex-col gap-2 md:gap-1.5">
                <li>
                  <ToggleRow
                    id="docs"
                    step={1}
                    compact
                    label="Docs entregados"
                    hint="Se los damos al jugador / familia"
                    checked={docsDelivered}
                    disabled={readOnly}
                    onChange={handleDocsDeliveredChange}
                    trailing={
                      showDocsDate ? (
                        <Input
                          id="docs_delivered_at"
                          name="docs_delivered_at"
                          type="date"
                          aria-label="Fecha de entrega de docs"
                          className="min-h-9 w-[9.75rem] px-2 text-xs md:min-h-8 md:w-[10.5rem]"
                          value={docsDeliveredAt}
                          disabled={readOnly}
                          onChange={(e) => setDocsDeliveredAt(e.target.value)}
                        />
                      ) : null
                    }
                  />
                </li>
                <li>
                  <ToggleRow
                    id="papers"
                    step={2}
                    compact
                    label="Papeles recibidos"
                    hint="Vuelven rellenos al club"
                    checked={papersReceived}
                    disabled={readOnly}
                    onChange={setPapersReceived}
                  />
                </li>
                <li>
                  <ToggleRow
                    id="photo"
                    step={3}
                    compact
                    label="Foto hecha"
                    hint="Para la ficha / licencia"
                    checked={photoTaken}
                    disabled={readOnly}
                    onChange={setPhotoTaken}
                  />
                </li>
                <li>
                  <ToggleRow
                    id="license"
                    step={4}
                    compact
                    label="Licencia canaria"
                    hint="Federación Canaria, de la temporada"
                    checked={licenseCompleted}
                    disabled={readOnly}
                    onChange={setLicenseCompleted}
                  />
                </li>
                <li>
                  <ToggleRow
                    id="spanish-license"
                    step={5}
                    compact
                    label="Licencia española"
                    hint="Federación Española (RFEVB), último paso del alta"
                    checked={spanishLicenseCompleted}
                    disabled={readOnly}
                    onChange={setSpanishLicenseCompleted}
                  />
                </li>
              </ol>
            ) : null}
          </section>
          <PlayerKitCard
            className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5"
            jerseyNumber={jerseyNumber}
            jerseyError={fieldErrors.jersey_number}
          onJerseyNumberChange={(value) => {
            clearError("jersey_number");
            setJerseyNumber(value);
          }}
            generalSize={size}
            onGeneralSizeChange={setSize}
            garmentSizes={garmentSizes}
            onGarmentSizeChange={(category, next) =>
              setGarmentSizes((prev) => {
                const rest = { ...prev };
                delete rest[category];
                return next ? { ...rest, [category]: next } : rest;
              })
            }
            onApplyGeneralToAll={() => {
              if (!size) return;
              setGarmentSizes((prev) => ({
                ...prev,
                ...Object.fromEntries(
                  GARMENT_CATEGORIES.filter((c) => c !== "socks").map((c) => [c, size]),
                ),
              }));
            }}
            readOnly={readOnly}
          />
          <PlayerFeeSection
            mode={feeMode}
            onModeChange={setFeeMode}
            showTariff={appliesExtendedMonthlyFee(teamCategory)}
            readOnly={readOnly}
            exemption={exemption ?? null}
          />
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            <SectionHeading icon={MessageCircle} title="Grupo y fotos" />
            <div className="grid gap-2 md:grid-cols-2 md:gap-2.5">
              <ToggleRow
                id="whatsapp"
                compact
                label="En grupo WhatsApp"
                checked={inWhatsappGroup}
                disabled={readOnly}
                onChange={setInWhatsappGroup}
              />
              <ToggleRow
                id="photo-consent"
                compact
                label="Autoriza fotos"
                hint="Redes, cartel, material del club"
                checked={photoConsent}
                disabled={readOnly}
                onChange={setPhotoConsent}
              />
            </div>
          </section>
          <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
            <SectionHeading icon={HeartPulse} title="Salud" />
            <FormTextarea
              label="Enfermedades o patologías detectadas"
              name="medical_notes"
              rows={3}
              maxLength={2000}
              className="min-h-[5.5rem] resize-none md:min-h-[5rem]"
              placeholder="Alergias, asma, lesiones… Lo ve dirección y cuerpo técnico."
              value={medicalNotes}
              disabled={readOnly}
              onChange={(e) => setMedicalNotes(e.target.value)}
            />
          </section>
            {children}
          </div>
        </div>

      </form>

      <TeamCreateSheet
        open={teamSheetOpen}
        onClose={() => setTeamSheetOpen(false)}
        season={season}
        onCreated={handleTeamChange}
      />

      {player && (canWrite || canDelete) ? (
        <ClothingBottomSheet
          open={manageOpen}
          onClose={() => setManageOpen(false)}
          title="Gestionar ficha"
          description="Baja o borrado definitivo del jugador."
        >
          <div className="flex flex-col gap-2">
            {canWrite ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 w-full justify-center text-sm"
                onClick={() => {
                  setManageOpen(false);
                  void (async () => {
                    const result = await setPlayerActiveAction({
                      id: player.id,
                      is_active: !player.is_active,
                    });
                    if (!result.ok) {
                      appToast.error(result.error);
                      return;
                    }
                    appToast.success(
                      player.is_active ? "Jugador dado de baja" : "Jugador reactivado",
                    );
                    router.refresh();
                  })();
                }}
              >
                {player.is_active ? "Dar de baja" : "Reactivar"}
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 w-full justify-center text-sm text-[var(--club-danger)]"
                onClick={() => {
                  setManageOpen(false);
                  setDeleteOpen(true);
                }}
              >
                Eliminar definitivamente
              </Button>
            ) : null}
          </div>
        </ClothingBottomSheet>
      ) : null}

      {canDelete && player ? (
        <ConfirmDialog
          open={deleteOpen}
          onClose={() => {
            if (!pending) setDeleteOpen(false);
          }}
          title={`Eliminar a ${firstName} ${lastName}`.trim() || "Eliminar jugador"}
          description="Borrado definitivo: se eliminan ficha, contactos y foto. Los pagos anotados se conservan sin jugador. No se puede deshacer."
          confirmLabel="Eliminar definitivamente"
          destructive
          pending={pending}
          onConfirm={() => {
            startTransition(async () => {
              const result = await deletePlayersAction({ player_ids: [player.id] });
              if (!result.ok) {
                appToast.error(result.error);
                return;
              }
              appToast.success("Jugador eliminado");
              setDeleteOpen(false);
              router.push(listHref);
              router.refresh();
            });
          }}
        />
      ) : null}

      <ClothingStickyActionBar
        layout="split"
        actions={[
          {
            type: "link",
            href: listHref,
            variant: "secondary",
            primacy: "leading",
            icon: <ChevronLeft className="size-5" aria-hidden strokeWidth={2.25} />,
            "aria-label": "Volver al listado",
          },
          ...(player && (canWrite || canDelete)
            ? [
                {
                  type: "button" as const,
                  variant: "secondary" as const,
                  primacy: "leading" as const,
                  icon: <MoreHorizontal className="size-5" aria-hidden strokeWidth={2.25} />,
                  "aria-label": "Más opciones de ficha",
                  onClick: () => setManageOpen(true),
                },
              ]
            : []),
          ...(canWrite
            ? [
                {
                  type: "button" as const,
                  label: mobileSaveLabel,
                  primacy: "primary" as const,
                  pending,
                  disabled: !canSave,
                  onClick: () => handleSubmit(),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
