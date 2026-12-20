import type {
  UtilityDocumentExtraction,
  UtilityDocumentMatch,
} from '@/types/utilities';

export type UtilityDocumentTarget = `existing:${number}` | 'new' | '';

/**
 * A single exact match is the safe default. Multiple/possible/no
 * matches deliberately start unselected: creating a new bill must be
 * an explicit choice, never the accidental default.
 */
export function initialUtilityDocumentTarget(
  extraction: UtilityDocumentExtraction,
): UtilityDocumentTarget {
  if (extraction.alreadyLinked && extraction.linkedUtilityId != null) {
    return `existing:${extraction.linkedUtilityId}`;
  }
  if (extraction.recommendedUtilityId != null) {
    return `existing:${extraction.recommendedUtilityId}`;
  }
  return '';
}

export function utilityDocumentMatchHeading(
  extraction: UtilityDocumentExtraction,
  selected: UtilityDocumentMatch | null,
): string {
  const matches = extraction.matches ?? [];
  if (extraction.alreadyLinked && selected) {
    return `Ez a dokumentum már ehhez a meglévő tételhez kapcsolódik: ${selected.type}`;
  }
  if (selected?.matchLevel === 'exact' && matches.length === 1) {
    return `Meglévő tételhez kapcsoljuk: ${selected.type}`;
  }
  if (matches.length > 1) {
    return 'Több lehetséges meglévő tétel van — válaszd ki, melyikhez kapcsoljuk';
  }
  if (matches.length === 1) {
    return 'Lehetséges meglévő tétel — csak akkor kapcsoljuk hozzá, ha kiválasztod';
  }
  return 'Nem találtam meglévő tételt ehhez a dokumentumhoz';
}

export function utilityDocumentSplitLabel(
  match: UtilityDocumentMatch,
  members: Array<{ id: number; name: string }>,
): string {
  if (match.privateOwnerParticipant?.name) {
    return `Magánköltség: ${match.privateOwnerParticipant.name}`;
  }
  if (match.privateOwnerUserId != null) {
    const owner = members.find((member) => member.id === match.privateOwnerUserId);
    return `Magánköltség${owner ? `: ${owner.name}` : ''}`;
  }
  if (match.splitParticipants?.length) {
    return match.splitParticipants
      .map((participant) => {
        const label = 'name' in participant && participant.name
          ? participant.name
          : 'userId' in participant
            ? members.find((member) => member.id === participant.userId)?.name
            : null;
        return `${label ? `${label} ` : ''}${participant.percent}%`;
      })
      .join(' / ');
  }
  if (match.splitRule && match.splitRule !== 'shared') return 'Magánköltség';
  return 'Közös elosztás';
}
