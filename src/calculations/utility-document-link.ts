import type {
  UtilityBill,
  UtilityDocumentFields,
  UtilitySplitParticipant,
} from '@/types/utilities';

/**
 * User-chosen document attachment.
 *
 * The user always decides which existing bill (or a new bill) a
 * document belongs to and which meter (or explicitly no meter) it
 * belongs to. Nothing here guesses a bill or a meter from an
 * extraction: there is no match list and no preselected target.
 */
export type UtilityDocumentTarget = `existing:${number}` | 'new' | '';

/** '' = not chosen yet, 'none' = explicitly no meter, else meter id. */
export type UtilityMeterChoice = '' | 'none' | `${number}`;

export function meterChoiceValue(choice: UtilityMeterChoice): number | null {
  return choice === '' || choice === 'none' ? null : Number(choice);
}

export function isMeterChoiceMade(choice: UtilityMeterChoice): boolean {
  return choice !== '';
}

/** Existing bills of one month, each as its own choice (never merged). */
export function utilityBillsForDocumentMonth(
  bills: UtilityBill[],
  monthKey: string,
): UtilityBill[] {
  return bills
    .filter((bill) => bill.dueDate.slice(0, 7) === monthKey)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id);
}

/** Months the user can pick from: months with bills plus the shown month. */
export function utilityDocumentMonths(
  bills: UtilityBill[],
  initialMonthKey: string,
): string[] {
  const months = new Set<string>([initialMonthKey]);
  for (const bill of bills) {
    const key = bill.dueDate.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(key)) months.add(key);
  }
  return [...months].sort((a, b) => b.localeCompare(a));
}

const formatMoney = (value: number): string =>
  `${new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(value)} Ft`;

const formatDate = (value: string): string => {
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${year}. ${month}. ${day}.` : value;
};

/**
 * Differences between the chosen existing bill and the recognised
 * document. These are warnings only: the user decides whether to
 * attach anyway, and the bill's amount, deadline, payer, payment
 * state and split are never rewritten by attaching.
 */
export function utilityDocumentDifferenceWarnings(
  bill: UtilityBill,
  fields: UtilityDocumentFields,
): string[] {
  const warnings: string[] = [];
  if (fields.total != null && Math.round(fields.total) !== Math.round(bill.total)) {
    warnings.push(
      `Összeg eltér: a tételen ${formatMoney(bill.total)}, a dokumentumon ${formatMoney(fields.total)} szerepel.`,
    );
  }
  if (fields.dueDate && fields.dueDate.slice(0, 10) !== bill.dueDate.slice(0, 10)) {
    warnings.push(
      `Határidő eltér: a tételen ${formatDate(bill.dueDate)}, a dokumentumon ${formatDate(fields.dueDate)} szerepel.`,
    );
  }
  const billPeriod = bill.periodStart && bill.periodEnd
    ? `${formatDate(bill.periodStart)} – ${formatDate(bill.periodEnd)}`
    : null;
  const documentPeriod = fields.periodStart && fields.periodEnd
    ? `${formatDate(fields.periodStart)} – ${formatDate(fields.periodEnd)}`
    : null;
  if (billPeriod && documentPeriod && billPeriod !== documentPeriod) {
    warnings.push(
      `Időszak eltér: a tételen ${billPeriod}, a dokumentumon ${documentPeriod} szerepel.`,
    );
  } else if (
    (bill.periodStart && fields.periodStart
      && bill.periodStart.slice(0, 10) !== fields.periodStart.slice(0, 10))
    || (bill.periodEnd && fields.periodEnd
      && bill.periodEnd.slice(0, 10) !== fields.periodEnd.slice(0, 10))
  ) {
    warnings.push('Az időszak kezdete vagy vége eltér a tételen rögzítettől.');
  }
  return warnings;
}

export interface UtilityDocumentSignal {
  label: string;
  detail: string;
  tone: 'info' | 'warning' | 'success';
  /** 'ai' only when a document is actually attached. */
  kind: 'ai' | 'document';
}

/**
 * AI/document state of one bill, from the attached document and the
 * chosen meter only. A bill without a document is a normal row that
 * simply says so; it is never "waiting" for anything.
 */
export function utilityDocumentSignal(
  bill: UtilityBill,
  meter: { name: string; location?: string | null } | null,
): UtilityDocumentSignal {
  const meterLabel = meter
    ? [meter.name, meter.location?.trim() || null].filter(Boolean).join(' · ')
    : null;
  if (bill.documentExtractionId != null && meterLabel) {
    return {
      label: 'AI: számla és óra csatolva',
      detail: `A csatolt számla és a választott óra (${meterLabel}) alapján számol az AI.`,
      tone: 'success',
      kind: 'ai',
    };
  }
  if (bill.documentExtractionId != null) {
    return {
      label: 'AI: számla csatolva, óra nélkül',
      detail: 'A csatolt számla alapján számol az AI; ehhez a tételhez nincs óra választva.',
      tone: 'info',
      kind: 'ai',
    };
  }
  return {
    label: 'Nincs csatolt számla',
    detail: meterLabel
      ? `Óra: ${meterLabel}. Számlát a tételnél csatolhatsz, ha szeretnél.`
      : 'Számlát a tételnél csatolhatsz, ha szeretnél; nem kötelező.',
    tone: 'info',
    kind: 'document',
  };
}

function participantIncludesUser(
  participants: UtilitySplitParticipant[] | null | undefined,
  userId: number,
): boolean | null {
  if (!participants?.length) return null;
  return participants.some((participant) =>
    'memberUserIds' in participant
      ? participant.memberUserIds.includes(userId)
      : participant.userId === userId,
  );
}

/**
 * A partial participant may attach a document only to their own or a
 * bill shared with them — never to somebody else's private bill or a
 * shared bill they take no part in.
 */
export function canPartialAttachToBill(
  bill: UtilityBill,
  userId: number | null,
  options: {
    defaultParticipants?: UtilitySplitParticipant[] | null;
    partnerId?: number | null;
  } = {},
): boolean {
  if (userId == null) return false;
  if (bill.privateOwnerUserId != null) return bill.privateOwnerUserId === userId;
  if (bill.privateOwnerParticipant) {
    return bill.privateOwnerParticipant.memberUserIds.includes(userId);
  }
  if (bill.splitRule !== 'shared') {
    if (options.partnerId == null) return false;
    return bill.splitRule === 'partner-private'
      ? options.partnerId === userId
      : options.partnerId !== userId;
  }
  const included = participantIncludesUser(
    bill.splitParticipants ?? options.defaultParticipants,
    userId,
  );
  return included ?? true;
}

/** Stored split of a bill in plain words, for the choice list. */
export function utilityBillSplitLabel(
  bill: UtilityBill,
  members: Array<{ id: number; name: string }>,
): string {
  if (bill.privateOwnerParticipant?.name) {
    return `Magánköltség: ${bill.privateOwnerParticipant.name}`;
  }
  if (bill.privateOwnerUserId != null) {
    const owner = members.find((member) => member.id === bill.privateOwnerUserId);
    return `Magánköltség${owner ? `: ${owner.name}` : ''}`;
  }
  if (bill.splitParticipants?.length) {
    return bill.splitParticipants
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
  if (bill.splitRule !== 'shared') return 'Magánköltség';
  return 'Közös elosztás';
}

/**
 * Agent tasks that only ask for records to be linked/assigned are not
 * shown: linking is the user's own choice at attachment time, never a
 * pending queue. Real decisions (quota, anomaly, tariff) stay.
 */
export function isUtilityAssignmentTask(task: {
  type?: string | null;
  title?: string | null;
  summary?: string | null;
}): boolean {
  const type = (task.type ?? '').toLowerCase();
  if (/assign|link|connect|match/.test(type)) return true;
  const text = `${task.title ?? ''} ${task.summary ?? ''}`.toLowerCase();
  return /hozzárendel|összekapcsol|összekötésre vár|összekötés.*vár|kapcsolásra vár/.test(text);
}
