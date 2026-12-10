"use client";

import { PhotoSection, type PhotoSource } from "@/components/shared/PhotoSection";
import {
  confirmCoachPhoto,
  createCoachPhotoUploadUrl,
  removeCoachPhoto,
} from "@/lib/actions/coaches";
import { coachPhotoRoute } from "@/lib/coaches/constants";
import { PLAYER_PHOTOS_BUCKET } from "@/lib/roster/player-photo";

export const COACH_PHOTO_SOURCE: PhotoSource = {
  bucket: PLAYER_PHOTOS_BUCKET,
  route: coachPhotoRoute,
  createUploadUrl: createCoachPhotoUploadUrl,
  confirm: confirmCoachPhoto,
  remove: removeCoachPhoto,
};

export function CoachPhotoSection({
  coachId,
  hasPhoto,
  name,
  onPhotoConfirmed,
  onStage,
  initialBlob,
}: {
  initialBlob?: Blob | null;
  /** Sin id durante el alta. */
  coachId?: string;
  hasPhoto: boolean;
  name: string;
  onPhotoConfirmed?: (photoTaken: boolean) => void;
  onStage?: (blob: Blob | null) => void;
}) {
  return (
    <PhotoSection
      subjectId={coachId}
      source={COACH_PHOTO_SOURCE}
      hasPhoto={hasPhoto}
      name={name}
      onPhotoConfirmed={onPhotoConfirmed}
      onStage={onStage}
      initialBlob={initialBlob}
    />
  );
}
