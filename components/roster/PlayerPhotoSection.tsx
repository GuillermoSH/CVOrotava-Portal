"use client";

import { PhotoSection, type PhotoSource } from "@/components/shared/PhotoSection";
import {
  confirmPlayerPhoto,
  createPlayerPhotoUploadUrl,
  removePlayerPhoto,
} from "@/lib/actions/roster/player-photo";
import { PLAYER_PHOTOS_BUCKET, playerPhotoRoute } from "@/lib/roster/player-photo";

export const PLAYER_PHOTO_SOURCE: PhotoSource = {
  bucket: PLAYER_PHOTOS_BUCKET,
  route: playerPhotoRoute,
  createUploadUrl: createPlayerPhotoUploadUrl,
  confirm: confirmPlayerPhoto,
  remove: removePlayerPhoto,
};

export function PlayerPhotoSection({
  playerId,
  hasPhoto,
  playerName,
  onPhotoConfirmed,
  onPhotoRemoved,
  onStage,
}: {
  playerId?: string;
  hasPhoto: boolean;
  playerName?: string;
  onPhotoConfirmed?: (photoTaken: boolean) => void;
  onPhotoRemoved?: () => void;
  onStage?: (blob: Blob | null) => void;
}) {
  return (
    <PhotoSection
      subjectId={playerId}
      source={PLAYER_PHOTO_SOURCE}
      hasPhoto={hasPhoto}
      name={playerName}
      onPhotoConfirmed={onPhotoConfirmed}
      onPhotoRemoved={onPhotoRemoved}
      onStage={onStage}
    />
  );
}
