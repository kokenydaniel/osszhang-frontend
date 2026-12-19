import { describe, expect, it } from 'vitest';
import {
  addParticipant,
  billSharePercents,
  canonicalRecordedTransfers,
  computeMultiSettlement,
  defaultParticipantsFromLegacy,
  deriveLegacyPartner,
  equalSplit,
  equalizePercents,
  greedyTransfers,
  normalizePrivateOwnerParticipant,
  normalizeSplitParticipants,
  participantKey,
  participantsEqual,
  redistributePercents,
  removeParticipant,
  splitGroupParticipant,
  upsertGroupParticipant,
  type SplitContext,
  type SplitParticipant,
} from '@/calculations/utility-split';
import { utilitiesCalculations, type UtilityViewerContext } from '@/calculations/utilities';
import {
  resolveUtilitiesSettings,
  utilitiesSettingsForApi,
  validateUtilitySplitSettings,
} from '@/settings/utilities';
import type { UtilityBill } from '@/types/utilities';
import {
  utilitySplitBalanceLabel,
  utilitySplitMonthLabel,
  utilitySplitTransfers,
} from '@/calculations/sharing';
import type { UtilitySplitSettlement } from '@/types/sharing';

const sum = (list: Array<{ percent: number }>) => list.reduce((s, p) => s + p.percent, 0);
const percents = (list: Array<{ percent: number }>) => list.map((p) => p.percent);

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Villany',
    total: 10000,
    dueDate: '2026-12-10',
    paidDate: null,
    paidBy: null,
    paidByUserId: null,
    splitRule: 'shared',
    partnerSharePercent: 50,
    splitParticipants: null,
    privateOwnerUserId: null,
    ...partial,
  };
}

describe('redistributePercents (slider)', () => {
  const start = [
    { userId: 1, percent: 50 },
    { userId: 2, percent: 30 },
    { userId: 3, percent: 20 },
  ];

  it('50/30/20 -> first to 60 gives 60/24/16, total stays 100', () => {
    const next = redistributePercents(start, 1, 60);
    expect(percents(next)).toEqual([60, 24, 16]);
    expect(sum(next)).toBe(100);
  });

  it('moving down spreads the freed percent proportionally', () => {
    // 50 -> 20 frees 30; 30:20 ratio gains 18 and 12.
    expect(percents(redistributePercents(start, 1, 20))).toEqual([20, 48, 32]);
  });

  it('two participants always mirror each other', () => {
    const two = [
      { userId: 1, percent: 70 },
      { userId: 2, percent: 30 },
    ];
    expect(percents(redistributePercents(two, 2, 45))).toEqual([55, 45]);
    expect(percents(redistributePercents(two, 1, 100))).toEqual([100, 0]);
    expect(percents(redistributePercents(two, 1, 0))).toEqual([0, 100]);
  });

  it('edge 100/0/0: pulling the 100 down splits equally over the zeros', () => {
    const edge = [
      { userId: 1, percent: 100 },
      { userId: 2, percent: 0 },
      { userId: 3, percent: 0 },
    ];
    expect(percents(redistributePercents(edge, 1, 40))).toEqual([40, 30, 30]);
    expect(percents(redistributePercents(edge, 2, 25))).toEqual([75, 25, 0]);
  });

  it('rounding: largest remainder keeps the total at exactly 100', () => {
    const thirds = equalSplit([1, 2, 3]);
    expect(percents(thirds)).toEqual([34, 33, 33]);
    const next = redistributePercents(thirds, 1, 50);
    expect(sum(next)).toBe(100);
    expect(percents(next)).toEqual([50, 25, 25]);
    const awkward = [
      { userId: 1, percent: 33 },
      { userId: 2, percent: 33 },
      { userId: 3, percent: 34 },
    ];
    for (const target of [1, 7, 17, 41, 66, 99]) {
      expect(sum(redistributePercents(awkward, 2, target))).toBe(100);
    }
  });

  it('locked participants never move; the rest absorbs the change', () => {
    const next = redistributePercents(start, 1, 60, [3]);
    expect(percents(next)).toEqual([60, 20, 20]);
  });

  it('all others locked: the slider is capped at 100 - locked sum', () => {
    const next = redistributePercents(start, 1, 90, [2, 3]);
    expect(percents(next)).toEqual([50, 30, 20]);
    const down = redistributePercents(start, 1, 10, [2, 3]);
    // Capped both ways: nowhere for the freed percent to go.
    expect(sum(down)).toBe(100);
    expect(percents(down)).toEqual([50, 30, 20]);
  });

  it('a locked participant cannot be moved directly', () => {
    expect(percents(redistributePercents(start, 2, 80, [2]))).toEqual([50, 30, 20]);
  });

  it('clamps out-of-range input', () => {
    expect(percents(redistributePercents(start, 1, 140))).toEqual([100, 0, 0]);
    expect(percents(redistributePercents(start, 1, -5))).toEqual([0, 60, 40]);
  });
});

describe('add / remove / equal participants', () => {
  it('equalSplit sums to 100 for any count', () => {
    for (const n of [1, 2, 3, 4, 6, 7]) {
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      expect(sum(equalSplit(ids))).toBe(100);
    }
    expect(percents(equalSplit([1, 2, 3, 4]))).toEqual([25, 25, 25, 25]);
  });

  it('adding takes an equal-ish share proportionally from the rest', () => {
    const two = [
      { userId: 1, percent: 70 },
      { userId: 2, percent: 30 },
    ];
    const three = addParticipant(two, 3);
    expect(sum(three)).toBe(100);
    expect(three[2]).toEqual({ userId: 3, percent: 33 });
    expect(percents(three)).toEqual([47, 20, 33]);
    expect(addParticipant([], 5)).toEqual([{ userId: 5, percent: 100 }]);
    expect(addParticipant(two, 1)).toEqual(two);
  });

  it('removing spreads the percent proportionally', () => {
    const three = [
      { userId: 1, percent: 50 },
      { userId: 2, percent: 30 },
      { userId: 3, percent: 20 },
    ];
    expect(percents(removeParticipant(three, 3))).toEqual([63, 37]);
    expect(percents(removeParticipant(three, 1))).toEqual([60, 40]);
    expect(removeParticipant([{ userId: 1, percent: 100 }], 1)).toEqual([]);
  });

  it('normalize accepts snake_case and rescales to 100', () => {
    expect(
      normalizeSplitParticipants([
        { user_id: 1, percent: 50 },
        { user_id: 2, percent: 30 },
      ]),
    ).toEqual([
      { userId: 1, percent: 63 },
      { userId: 2, percent: 37 },
    ]);
    expect(normalizeSplitParticipants(null)).toBeNull();
    expect(normalizeSplitParticipants([])).toBeNull();
    expect(normalizeSplitParticipants([{ userId: 'x', percent: 50 }])).toBeNull();
  });

  it('participantsEqual ignores order', () => {
    expect(
      participantsEqual(
        [
          { userId: 1, percent: 60 },
          { userId: 2, percent: 40 },
        ],
        [
          { userId: 2, percent: 40 },
          { userId: 1, percent: 60 },
        ],
      ),
    ).toBe(true);
    expect(participantsEqual([{ userId: 1, percent: 60 }], null)).toBe(false);
  });
});

describe('legacy derivation', () => {
  const members = [
    { id: 1, role: 'admin' },
    { id: 2, role: 'editor' },
    { id: 3, role: 'partial' },
  ];

  it('legacy partner + percent becomes a two-person participant list', () => {
    // Mirrors the backend derivation: the household side is one
    // representative person, other members do not silently join.
    const list = defaultParticipantsFromLegacy({
      partnerId: 3,
      partnerSharePercent: 30,
      members,
    });
    expect(list).toEqual([
      { userId: 1, percent: 70 },
      { userId: 3, percent: 30 },
    ]);
    // A configured default payer represents the household side.
    expect(
      defaultParticipantsFromLegacy({
        partnerId: 3,
        partnerSharePercent: 30,
        members,
        defaultPayerId: 2,
      }),
    ).toEqual([
      { userId: 2, percent: 70 },
      { userId: 3, percent: 30 },
    ]);
    expect(
      defaultParticipantsFromLegacy({ partnerId: null, partnerSharePercent: 30, members }),
    ).toBeNull();
  });

  it('derived legacy partner prefers the partial participant', () => {
    const list = [
      { userId: 1, percent: 40 },
      { userId: 2, percent: 30 },
      { userId: 3, percent: 30 },
    ];
    expect(deriveLegacyPartner(list, members, null)).toEqual({
      partnerId: 3,
      partnerSharePercent: 30,
    });
    // No partial participant: keep the configured partner, else second.
    const fullMembers = members.map((m) => ({ ...m, role: 'editor' }));
    expect(deriveLegacyPartner(list, fullMembers, 2).partnerId).toBe(2);
    expect(deriveLegacyPartner(list, fullMembers, null).partnerId).toBe(2);
  });
});

describe('multi settlement', () => {
  const ctx: SplitContext = {
    defaultParticipants: [
      { userId: 1, percent: 50 },
      { userId: 2, percent: 30 },
      { userId: 3, percent: 20 },
    ],
    partnerId: 3,
    members: [
      { id: 1, name: 'Anna', role: 'admin' },
      { id: 2, name: 'Bence', role: 'editor' },
      { id: 3, name: 'Csilla', role: 'partial' },
    ],
    householdSideName: 'Otthon',
  };

  it('preview example: balances and greedy transfers', () => {
    const bills = [
      bill({
        id: 1,
        type: 'Villany',
        total: 18400,
        paidDate: '2026-12-03',
        paidBy: 'household',
        paidByUserId: 1,
        splitParticipants: ctx.defaultParticipants,
      }),
      bill({
        id: 2,
        type: 'Gáz',
        total: 38600,
        paidDate: '2026-12-10',
        paidBy: 'household',
        paidByUserId: 2,
        splitParticipants: ctx.defaultParticipants,
      }),
      bill({
        id: 3,
        type: 'Internet',
        total: 7200,
        paidDate: '2026-12-08',
        paidBy: 'partner',
        paidByUserId: 3,
        splitParticipants: [
          { userId: 1, percent: 40 },
          { userId: 2, percent: 40 },
          { userId: 3, percent: 20 },
        ],
      }),
      bill({ id: 4, type: 'Víz', total: 5400, splitParticipants: ctx.defaultParticipants }),
    ];
    const result = computeMultiSettlement(bills, ctx);
    expect(result.participantBalances).toEqual([
      {
        key: 'user:1', userId: 1, groupId: null, isGroup: false, name: 'Anna',
        memberUserIds: [1], shareTotal: 31380, paidTotal: 18400, balance: -12980,
      },
      {
        key: 'user:2', userId: 2, groupId: null, isGroup: false, name: 'Bence',
        memberUserIds: [2], shareTotal: 19980, paidTotal: 38600, balance: 18620,
      },
      {
        key: 'user:3', userId: 3, groupId: null, isGroup: false, name: 'Csilla',
        memberUserIds: [3], shareTotal: 12840, paidTotal: 7200, balance: -5640,
      },
    ]);
    expect(result.transfers).toEqual([
      {
        fromKey: 'user:1', fromUserId: 1, fromName: 'Anna', fromMemberUserIds: [1],
        toKey: 'user:2', toUserId: 2, toName: 'Bence', toMemberUserIds: [2], amount: 12980,
      },
      {
        fromKey: 'user:3', fromUserId: 3, fromName: 'Csilla', fromMemberUserIds: [3],
        toKey: 'user:2', toUserId: 2, toName: 'Bence', toMemberUserIds: [2], amount: 5640,
      },
    ]);
    expect(result.breakdown.map((b) => b.name)).toEqual(['Villany', 'Gáz', 'Internet']);
    expect(result.breakdown[2].shares.map((s) => s.amount)).toEqual([2880, 2880, 1440]);
    expect(result.unpaidShares).toEqual([
      { key: 'user:1', userId: 1, isGroup: false, name: 'Anna', memberUserIds: [1], amount: 2700 },
      { key: 'user:2', userId: 2, isGroup: false, name: 'Bence', memberUserIds: [2], amount: 1620 },
      { key: 'user:3', userId: 3, isGroup: false, name: 'Csilla', memberUserIds: [3], amount: 1080 },
    ]);
  });

  it('legacy shared bill: partner percent, remainder over default excl. partner', () => {
    const legacy = bill({ total: 10000, partnerSharePercent: 30 });
    // Csilla 30%; remainder 70 over Anna:Bence = 50:30 -> 44/26.
    expect(billSharePercents(legacy, ctx)).toEqual([
      { userId: 3, percent: 30 },
      { userId: 1, percent: 44 },
      { userId: 2, percent: 26 },
    ]);
  });

  it('legacy private bills fall on their side owner', () => {
    expect(
      billSharePercents(bill({ splitRule: 'partner-private' }), ctx),
    ).toEqual([{ userId: 3, percent: 100 }]);
    expect(
      billSharePercents(
        bill({ splitRule: 'household-private', privateOwnerUserId: 2 }),
        ctx,
      ),
    ).toEqual([{ userId: 2, percent: 100 }]);
    // No owner recorded: the household-side participants bear it in
    // proportion to their default percents (Anna:Bence = 50:30).
    expect(billSharePercents(bill({ splitRule: 'household-private' }), ctx)).toEqual([
      { userId: 1, percent: 63 },
      { userId: 2, percent: 37 },
    ]);
  });

  it('member outside the participant list never appears in balances', () => {
    // Settings participants: Anna + Csilla (partial partner) 50/50.
    // Bence is a full household member but not a participant: paying
    // a bill or owning a household-private bill must not add him to
    // the settlement — his payment and private cost count for Anna,
    // the household-side participant, and the breakdown names him
    // as the actual payer.
    const twoCtx: SplitContext = {
      defaultParticipants: [
        { userId: 1, percent: 50 },
        { userId: 3, percent: 50 },
      ],
      partnerId: 3,
      members: ctx.members,
      householdSideName: 'Otthon',
    };
    const bills = [
      bill({
        id: 1,
        type: 'Gáz',
        total: 10000,
        paidDate: '2026-12-03',
        paidBy: 'household',
        paidByUserId: 2,
        partnerSharePercent: 50,
      }),
      bill({
        id: 2,
        type: 'Saját kuka',
        total: 3267,
        paidDate: '2026-12-04',
        paidBy: 'household',
        paidByUserId: 1,
        splitRule: 'household-private',
        privateOwnerUserId: 2,
      }),
      bill({
        id: 3,
        type: 'Lakásbiztosítás',
        total: 10000,
        paidDate: '2026-12-05',
        paidBy: 'partner',
        paidByUserId: 3,
        partnerSharePercent: 50,
      }),
    ];
    const result = computeMultiSettlement(bills, twoCtx);
    expect(result.participantBalances.map((b) => b.userId)).toEqual([1, 3]);
    expect(result.participantBalances).toEqual([
      {
        key: 'user:1', userId: 1, groupId: null, isGroup: false, name: 'Anna',
        memberUserIds: [1], shareTotal: 5000 + 3267 + 5000, paidTotal: 13267, balance: 0,
      },
      {
        key: 'user:3', userId: 3, groupId: null, isGroup: false, name: 'Csilla',
        memberUserIds: [3], shareTotal: 10000, paidTotal: 10000, balance: 0,
      },
    ]);
    expect(result.breakdown[0].paidByUserId).toBe(2);
    expect(result.breakdown[0].creditedToUserIds).toEqual([1]);
    expect(result.breakdown[1].shares).toEqual([
      {
        key: 'user:1', userId: 1, groupId: null, isGroup: false, name: 'Anna',
        memberUserIds: [1], percent: 100, amount: 3267,
      },
    ]);
    expect(result.transfers).toEqual([]);
  });

  it('legacy two-person month still balances to the old net', () => {
    const twoCtx: SplitContext = {
      defaultParticipants: null,
      partnerId: 3,
      members: ctx.members,
      householdSideName: 'Otthon',
    };
    const bills = [
      bill({
        id: 1,
        total: 10000,
        paidDate: '2026-12-03',
        paidBy: 'household',
        partnerSharePercent: 30,
      }),
      bill({
        id: 2,
        total: 20000,
        paidDate: '2026-12-04',
        paidBy: 'partner',
        paidByUserId: 3,
        partnerSharePercent: 30,
      }),
    ];
    const result = computeMultiSettlement(bills, twoCtx);
    const csilla = result.participantBalances.find((b) => b.userId === 3);
    // Old formula: partner owes 3000, household owes 14000 -> net -11000
    // from the household side, i.e. Csilla is owed 11000.
    expect(csilla?.balance).toBe(11000);
    expect(result.participantBalances.reduce((s, b) => s + b.balance, 0)).toBe(0);
    expect(result.transfers.reduce((s, t) => s + t.amount, 0)).toBe(11000);
    expect(result.transfers.every((t) => t.toUserId === 3)).toBe(true);
  });

  it('greedy transfers settle every balance', () => {
    const balances = [
      { userId: 1, name: 'A', balance: -5000 },
      { userId: 2, name: 'B', balance: 3000 },
      { userId: 3, name: 'C', balance: -1000 },
      { userId: 4, name: 'D', balance: 3000 },
    ];
    const transfers = greedyTransfers(balances);
    const net = new Map(balances.map((b) => [b.userId, b.balance]));
    for (const t of transfers) {
      net.set(t.fromUserId as number, (net.get(t.fromUserId as number) ?? 0) + t.amount);
      net.set(t.toUserId as number, (net.get(t.toUserId as number) ?? 0) - t.amount);
    }
    expect([...net.values()]).toEqual([0, 0, 0, 0]);
  });
});

describe('budget portions with participants', () => {
  const members = [
    { id: 1, role: 'admin' },
    { id: 2, role: 'editor' },
    { id: 3, role: 'partial' },
  ];
  const participants = [
    { userId: 1, percent: 40 },
    { userId: 2, percent: 30 },
    { userId: 3, percent: 30 },
  ];
  const fullCtx: UtilityViewerContext = {
    viewerId: 1,
    isPartial: false,
    partnerId: 3,
    splitEnabled: true,
    defaultParticipants: participants,
    hasConfiguredParticipants: true,
    members,
  };
  const partialCtx: UtilityViewerContext = { ...fullCtx, viewerId: 3, isPartial: true };

  it('full member budget bears total minus the partial share', () => {
    const shared = bill({ total: 10000, splitParticipants: participants });
    expect(utilitiesCalculations.viewerUtilityPortion(shared, fullCtx)).toBe(7000);
    expect(utilitiesCalculations.viewerUtilityPortion(shared, partialCtx)).toBe(3000);
  });

  it('only full members splitting: the common pot bears the whole bill', () => {
    const fullOnly = [
      { userId: 1, percent: 60 },
      { userId: 2, percent: 40 },
    ];
    const shared = bill({ total: 10000, splitParticipants: fullOnly });
    expect(utilitiesCalculations.viewerUtilityPortion(shared, fullCtx)).toBe(10000);
  });

  it('pure legacy setup keeps the old household share', () => {
    const legacyCtx: UtilityViewerContext = {
      ...fullCtx,
      defaultParticipants: null,
      hasConfiguredParticipants: false,
    };
    const shared = bill({ total: 10000, partnerSharePercent: 30 });
    expect(utilitiesCalculations.viewerUtilityPortion(shared, legacyCtx)).toBe(7000);
    expect(
      utilitiesCalculations.viewerUtilityPortion(shared, { ...legacyCtx, viewerId: 3, isPartial: true }),
    ).toBe(3000);
  });

  it('paid portion follows who paid', () => {
    const paidByPartial = bill({
      total: 10000,
      paidDate: '2026-12-03',
      paidBy: 'partner',
      paidByUserId: 3,
      splitParticipants: participants,
    });
    expect(utilitiesCalculations.viewerBudgetBillPortion(paidByPartial, fullCtx)).toBe(0);
    expect(utilitiesCalculations.viewerBudgetBillPortion(paidByPartial, partialCtx)).toBe(10000);
    const paidByFull = { ...paidByPartial, paidBy: 'household' as const, paidByUserId: 2 };
    expect(utilitiesCalculations.viewerBudgetBillPortion(paidByFull, fullCtx)).toBe(10000);
    expect(utilitiesCalculations.viewerBudgetBillPortion(paidByFull, partialCtx)).toBe(0);
  });

  it('private bill of the partial participant is outside the household budget', () => {
    const priv = bill({
      total: 4000,
      splitRule: 'partner-private',
      privateOwnerUserId: 3,
    });
    expect(utilitiesCalculations.viewerUtilityPortion(priv, fullCtx)).toBe(0);
    expect(utilitiesCalculations.viewerUtilityPortion(priv, partialCtx)).toBe(4000);
  });
});

describe('settings split_participants', () => {
  it('resolves and round-trips through the API payload', () => {
    const settings = resolveUtilitiesSettings({
      utilities_settings: {
        split_participants: [
          { user_id: 1, percent: 50 },
          { user_id: 2, percent: 30 },
          { user_id: 3, percent: 20 },
        ],
      },
    });
    expect(settings.split_participants).toEqual([
      { user_id: 1, percent: 50 },
      { user_id: 2, percent: 30 },
      { user_id: 3, percent: 20 },
    ]);
    expect(utilitiesSettingsForApi(settings).split_participants).toEqual(
      settings.split_participants,
    );
    expect(resolveUtilitiesSettings(null).split_participants).toEqual([]);
  });
});

describe('bill form payload participants', () => {
  it('shared override, reset to default, and private owner', () => {
    const override = utilitiesCalculations.buildBillFormPayload(
      {
        type: 'Internet',
        total: '7200',
        dueDate: '2026-12-10',
        splitRule: 'shared',
        partnerSharePercent: 20,
        splitParticipants: [
          { userId: 1, percent: 40 },
          { userId: 2, percent: 40 },
          { userId: 3, percent: 20 },
        ],
        privateOwnerUserId: null,
      },
      true,
      null,
    );
    expect(override.splitParticipants).toHaveLength(3);
    expect(override.privateOwnerUserId).toBeNull();

    const existing = bill({
      splitParticipants: [{ userId: 1, percent: 100 }],
    });
    const reset = utilitiesCalculations.buildBillFormPayload(
      {
        type: 'Internet',
        total: '7200',
        dueDate: '2026-12-10',
        splitRule: 'shared',
        splitParticipants: null,
      },
      true,
      existing,
    );
    expect(reset.splitParticipants).toBeNull();

    const priv = utilitiesCalculations.buildBillFormPayload(
      {
        type: 'Előfizetés',
        total: '3000',
        dueDate: '2026-12-10',
        splitRule: 'household-private',
        privateOwnerUserId: 2,
      },
      true,
      null,
    );
    expect(priv.splitParticipants).toBeNull();
    expect(priv.privateOwnerUserId).toBe(2);
  });
});


describe('equalize and dashboard transfers', () => {
  it('equalize respects locked percents', () => {
    const list = [
      { userId: 1, percent: 50 },
      { userId: 2, percent: 30 },
      { userId: 3, percent: 20 },
    ];
    expect(percents(equalizePercents(list))).toEqual([34, 33, 33]);
    expect(percents(equalizePercents(list, [3]))).toEqual([40, 40, 20]);
  });

  it('dashboard transfers merge months and filter for partial viewers', () => {
    const split: UtilitySplitSettlement = {
      enabled: true,
      partner: { id: 3, name: 'Csilla' },
      partner_share_percent: 20,
      participants: [
        { user_id: 1, name: 'Anna', percent: 50 },
        { user_id: 2, name: 'Bence', percent: 30 },
        { user_id: 3, name: 'Csilla', percent: 20 },
      ],
      total_net_amount: 0,
      open_months: [
        {
          year: 2026,
          month: 11,
          net_amount: 0,
          partner_owes: 0,
          household_owes: 0,
          transfers: [
            { from_user_id: 1, from_name: 'Anna', to_user_id: 2, to_name: 'Bence', amount: 1000 },
            { from_user_id: 3, from_name: 'Csilla', to_user_id: 2, to_name: 'Bence', amount: 500 },
          ],
        },
        {
          year: 2026,
          month: 12,
          net_amount: 0,
          partner_owes: 0,
          household_owes: 0,
          transfers: [
            { from_user_id: 1, from_name: 'Anna', to_user_id: 2, to_name: 'Bence', amount: 250 },
          ],
        },
      ],
    };
    expect(utilitySplitTransfers(split)).toEqual([
      { fromUserId: 1, fromName: 'Anna', toUserId: 2, toName: 'Bence', amount: 1250 },
      { fromUserId: 3, fromName: 'Csilla', toUserId: 2, toName: 'Bence', amount: 500 },
    ]);
    expect(
      utilitySplitTransfers(split, { viewerId: 3, isPartial: true }),
    ).toEqual([
      { fromUserId: 3, fromName: 'Csilla', toUserId: 2, toName: 'Bence', amount: 500 },
    ]);
  });
});

describe('group participants', () => {
  const group: SplitParticipant = {
    id: 'kk-1',
    name: 'Közös kassza',
    memberUserIds: [1, 2],
    percent: 50,
  };
  const ctx: SplitContext = {
    defaultParticipants: [group, { userId: 3, percent: 50 }],
    partnerId: 3,
    members: [
      { id: 1, name: 'Anna', role: 'admin' },
      { id: 2, name: 'Bence', role: 'editor' },
      { id: 3, name: 'Csilla', role: 'partial' },
    ],
    householdSideName: 'Otthon',
  };
  const paid = (partial: Partial<UtilityBill>): UtilityBill =>
    bill({ paidDate: '2026-12-03', ...partial });

  it('preview example: Csilla owes the group 4800 Ft', () => {
    const bills = [
      paid({ id: 1, type: 'Gáz', total: 24000, paidBy: 'household', paidByUserId: 1 }),
      paid({ id: 2, type: 'Villany', total: 16000, paidBy: 'partner', paidByUserId: 3 }),
      paid({ id: 3, type: 'Víz', total: 10000, paidBy: 'household', paidByUserId: 2 }),
      paid({
        id: 4,
        type: 'Internet',
        total: 6000,
        paidBy: 'household',
        paidByUserId: 1,
        splitParticipants: [
          { ...group, percent: 70 },
          { userId: 3, percent: 30 },
        ],
      }),
      paid({
        id: 5,
        type: 'Parkolóbérlet',
        total: 9000,
        paidBy: 'partner',
        paidByUserId: 3,
        splitRule: 'household-private',
        privateOwnerParticipant: { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2] },
      }),
      paid({
        id: 6,
        type: 'Kuka',
        total: 3000,
        paidBy: 'household',
        paidByUserId: 2,
        splitRule: 'partner-private',
        privateOwnerUserId: 3,
      }),
      bill({ id: 7, type: 'Távhő', total: 20000 }),
    ];
    const result = computeMultiSettlement(bills, ctx);
    expect(result.participantBalances).toEqual([
      {
        key: 'group:kk-1', userId: null, groupId: 'kk-1', isGroup: true,
        name: 'Közös kassza', memberUserIds: [1, 2],
        shareTotal: 38200, paidTotal: 43000, balance: 4800,
      },
      {
        key: 'user:3', userId: 3, groupId: null, isGroup: false, name: 'Csilla',
        memberUserIds: [3], shareTotal: 29800, paidTotal: 25000, balance: -4800,
      },
    ]);
    expect(result.transfers).toEqual([
      {
        fromKey: 'user:3', fromUserId: 3, fromName: 'Csilla', fromMemberUserIds: [3],
        toKey: 'group:kk-1', toUserId: null, toName: 'Közös kassza',
        toMemberUserIds: [1, 2], amount: 4800,
      },
    ]);
    // Payer mapping: Anna paid, the group is credited; names are exact.
    expect(result.breakdown[0].paidByName).toBe('Anna');
    expect(result.breakdown[0].creditedToKeys).toEqual(['group:kk-1']);
    expect(result.breakdown[0].creditedToNames).toEqual(['Közös kassza']);
    expect(result.breakdown[2].paidByName).toBe('Bence');
    expect(result.breakdown[2].creditedToNames).toEqual(['Közös kassza']);
    expect(result.breakdown[3].shares.map((s) => [s.name, s.amount])).toEqual([
      ['Közös kassza', 4200],
      ['Csilla', 1800],
    ]);
    expect(result.unpaidShares).toEqual([
      {
        key: 'group:kk-1', userId: null, isGroup: true, name: 'Közös kassza',
        memberUserIds: [1, 2], amount: 10000,
      },
      {
        key: 'user:3', userId: 3, isGroup: false, name: 'Csilla',
        memberUserIds: [3], amount: 10000,
      },
    ]);
  });

  it('private person who is a group member is borne by the group', () => {
    expect(
      billSharePercents(
        bill({ splitRule: 'household-private', privateOwnerUserId: 1 }),
        ctx,
      ),
    ).toEqual([{ ...group, percent: 100 }]);
    // A standalone partial owner still bears their own private cost.
    expect(
      billSharePercents(
        bill({ splitRule: 'partner-private', privateOwnerUserId: 3 }),
        ctx,
      ),
    ).toEqual([{ userId: 3, percent: 100 }]);
  });

  it('private group snapshot bears 100% even after the group changed', () => {
    const oldCtx: SplitContext = {
      ...ctx,
      defaultParticipants: [
        { userId: 1, percent: 25 },
        { userId: 2, percent: 25 },
        { userId: 3, percent: 50 },
      ],
    };
    const shares = billSharePercents(
      bill({
        splitRule: 'household-private',
        privateOwnerParticipant: { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2] },
      }),
      oldCtx,
    );
    expect(shares).toEqual([
      { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2], percent: 100 },
    ]);
    expect(normalizePrivateOwnerParticipant(null)).toBeNull();
    expect(
      normalizePrivateOwnerParticipant({ id: 'x', name: ' Csoport ', member_user_ids: ['1', 2, 2] }),
    ).toEqual({ id: 'x', name: 'Csoport', memberUserIds: [1, 2] });
  });

  it('legacy bills calculate exactly as before with a group default', () => {
    // Legacy shared bill, partner snapshot 50%: group 50 / Csilla 50.
    expect(billSharePercents(bill({ total: 10000, partnerSharePercent: 50 }), ctx)).toEqual([
      { userId: 3, percent: 50 },
      { ...group, percent: 50 },
    ]);
    // Legacy partner ratio 30%: Csilla 30, household remainder to the group.
    expect(billSharePercents(bill({ total: 10000, partnerSharePercent: 30 }), ctx)).toEqual([
      { userId: 3, percent: 30 },
      { ...group, percent: 70 },
    ]);
    // Household-private without an owner: the household side (group) bears.
    expect(billSharePercents(bill({ splitRule: 'household-private' }), ctx)).toEqual([
      { ...group, percent: 100 },
    ]);
    // Person-only legacy month is untouched by group support.
    const legacyCtx: SplitContext = { ...ctx, defaultParticipants: null };
    const result = computeMultiSettlement(
      [
        paid({ id: 1, total: 10000, paidBy: 'household', partnerSharePercent: 30 }),
        paid({ id: 2, total: 20000, paidBy: 'partner', paidByUserId: 3, partnerSharePercent: 30 }),
      ],
      legacyCtx,
    );
    expect(result.participantBalances.find((b) => b.userId === 3)?.balance).toBe(11000);
    expect(result.participantBalances.every((b) => !b.isGroup)).toBe(true);
  });

  it('slider redistribution, lock, equalize, add, remove and split with a group', () => {
    const three: SplitParticipant[] = [
      { ...group, percent: 50 },
      { userId: 3, percent: 30 },
      { userId: 4, percent: 20 },
    ];
    expect(percents(redistributePercents(three, participantKey(group), 60))).toEqual([60, 24, 16]);
    // Group locked at 50: the moved slider caps at 50, the rest absorbs.
    expect(percents(redistributePercents(three, 3, 60, [participantKey(group)]))).toEqual([50, 50, 0]);
    expect(percents(redistributePercents(three, 3, 10, [participantKey(group)]))).toEqual([50, 10, 40]);
    expect(percents(equalizePercents(three, [participantKey(group)]))).toEqual([50, 25, 25]);
    expect(percents(equalizePercents(three))).toEqual([34, 33, 33]);

    const withGroup = addParticipant(
      [
        { userId: 3, percent: 50 },
        { userId: 4, percent: 50 },
      ],
      { id: 'g2', name: 'Közös', memberUserIds: [1, 2], percent: 0 },
    );
    expect(sum(withGroup)).toBe(100);
    expect(withGroup[2]).toEqual({ id: 'g2', name: 'Közös', memberUserIds: [1, 2], percent: 33 });
    // A member already claimed is never added again.
    expect(addParticipant(three, 1)).toEqual(three);
    expect(percents(removeParticipant(three, participantKey(group)))).toEqual([60, 40]);

    // Converting standalone persons into a group absorbs their percents.
    const converted = upsertGroupParticipant(
      [
        { userId: 1, percent: 25 },
        { userId: 2, percent: 25 },
        { userId: 3, percent: 50 },
      ],
      { id: 'kk-9', name: 'Közös kassza', memberUserIds: [1, 2] },
    );
    expect(converted).toEqual([
      { userId: 3, percent: 50 },
      { id: 'kk-9', name: 'Közös kassza', memberUserIds: [1, 2], percent: 50 },
    ]);
    const split = splitGroupParticipant(three, 'kk-1');
    expect(split).toEqual([
      { userId: 1, percent: 25 },
      { userId: 2, percent: 25 },
      { userId: 3, percent: 30 },
      { userId: 4, percent: 20 },
    ]);
    expect(sum(split)).toBe(100);
  });

  it('normalization: both forms, one member one participant, settings round-trip', () => {
    expect(
      normalizeSplitParticipants([
        { id: 'kk-1', name: 'Közös kassza', member_user_ids: [1, 2], percent: 50 },
        { user_id: 3, percent: 50 },
      ]),
    ).toEqual([group, { userId: 3, percent: 50 }]);
    // Anna claimed by the group first: her person row drops out.
    expect(
      normalizeSplitParticipants([
        { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2], percent: 50 },
        { userId: 1, percent: 25 },
        { userId: 3, percent: 25 },
      ]),
    ).toEqual([
      { ...group, percent: 67 },
      { userId: 3, percent: 33 },
    ]);
    const settings = resolveUtilitiesSettings({
      utilities_settings: {
        split_participants: [
          { id: 'kk-1', name: 'Közös kassza', member_user_ids: [1, 2], percent: 50 },
          { user_id: 3, percent: 50 },
        ],
      },
    });
    expect(settings.split_participants).toEqual([
      { id: 'kk-1', name: 'Közös kassza', member_user_ids: [1, 2], percent: 50 },
      { user_id: 3, percent: 50 },
    ]);
    expect(utilitiesSettingsForApi(settings).split_participants).toEqual(
      settings.split_participants,
    );
    expect(participantsEqual([group, { userId: 3, percent: 50 }], [{ userId: 3, percent: 50 }, group])).toBe(true);
    expect(
      participantsEqual([group], [{ ...group, name: 'Más név' }]),
    ).toBe(false);
  });

  it('partial member cannot join a group (settings validation)', () => {
    const members = ctx.members;
    expect(
      validateUtilitySplitSettings({
        splitEnabled: true,
        partnerId: 3,
        partnerSharePercent: 50,
        participantCount: 2,
        participants: [
          { id: 'g', name: 'Csoport', memberUserIds: [1, 3], percent: 50 },
          { userId: 2, percent: 50 },
        ],
        members,
      }),
    ).toMatch(/Részleges/);
    expect(
      validateUtilitySplitSettings({
        splitEnabled: true,
        partnerId: 3,
        partnerSharePercent: 50,
        participantCount: 2,
        participants: [group, { userId: 3, percent: 50 }],
        members,
      }),
    ).toBeNull();
    expect(deriveLegacyPartner([group, { userId: 3, percent: 50 }], members, 3)).toEqual({
      partnerId: 3,
      partnerSharePercent: 50,
    });
  });

  it('budget portions: partial sees own share, household bears the rest', () => {
    const viewerCtx: UtilityViewerContext = {
      viewerId: 1,
      isPartial: false,
      partnerId: 3,
      splitEnabled: true,
      defaultParticipants: ctx.defaultParticipants,
      hasConfiguredParticipants: true,
      members: ctx.members,
    };
    const shared = bill({ total: 10000 });
    expect(utilitiesCalculations.viewerUtilityPortion(shared, viewerCtx)).toBe(5000);
    expect(
      utilitiesCalculations.viewerUtilityPortion(shared, {
        ...viewerCtx,
        viewerId: 3,
        isPartial: true,
      }),
    ).toBe(5000);
    const groupPrivate = bill({
      total: 9000,
      splitRule: 'household-private',
      privateOwnerParticipant: { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2] },
    });
    expect(utilitiesCalculations.viewerUtilityPortion(groupPrivate, viewerCtx)).toBe(9000);
    expect(
      utilitiesCalculations.viewerUtilityPortion(groupPrivate, {
        ...viewerCtx,
        viewerId: 3,
        isPartial: true,
      }),
    ).toBe(0);
  });

  it('bill form payload carries the group bearer snapshot only', () => {
    const payload = utilitiesCalculations.buildBillFormPayload(
      {
        type: 'Parkolóbérlet',
        total: '9000',
        dueDate: '2026-12-10',
        splitRule: 'household-private',
        privateOwnerUserId: null,
        privateOwnerParticipant: { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2] },
      },
      true,
      null,
    );
    expect(payload.privateOwnerParticipant).toEqual({
      id: 'kk-1',
      name: 'Közös kassza',
      memberUserIds: [1, 2],
    });
    expect(payload.privateOwnerUserId).toBeNull();
    expect(payload.splitParticipants).toBeNull();

    const shared = utilitiesCalculations.buildBillFormPayload(
      {
        type: 'Internet',
        total: '6000',
        dueDate: '2026-12-10',
        splitRule: 'shared',
        splitParticipants: [
          { ...group, percent: 70 },
          { userId: 3, percent: 30 },
        ],
      },
      true,
      null,
    );
    expect(shared.splitParticipants).toEqual([
      { ...group, percent: 70 },
      { userId: 3, percent: 30 },
    ]);
    expect(shared.privateOwnerParticipant).toBeNull();
  });
});

describe('group settlement display regressions', () => {
  const group: SplitParticipant = {
    id: 'kk-1',
    name: 'Közös kassza',
    memberUserIds: [1, 2],
    percent: 50,
  };
  const ctx: SplitContext = {
    defaultParticipants: [group, { userId: 3, percent: 50 }],
    partnerId: 3,
    members: [
      { id: 1, name: 'Anna', role: 'admin' },
      { id: 2, name: 'Bence', role: 'editor' },
      { id: 3, name: 'Csilla', role: 'partial' },
    ],
    householdSideName: 'Háztartás',
  };
  const paid = (partial: Partial<UtilityBill>): UtilityBill =>
    bill({ paidDate: '2026-12-03', ...partial });

  it('stale person snapshot on a private bill never creates a separate participant', () => {
    // Four odd shared bills paid by a group member: the partner's exact
    // half is 20 924 Ft; rounding each bill to whole Ft first would
    // drift the balance to 20 926 Ft, away from the recorded settlement.
    const bills = [
      paid({ id: 1, type: 'Villany', total: 10001, paidBy: 'household', paidByUserId: 1 }),
      paid({ id: 2, type: 'Gáz', total: 10001, paidBy: 'household', paidByUserId: 2 }),
      paid({ id: 3, type: 'Víz', total: 10001, paidBy: 'household', paidByUserId: 1 }),
      paid({ id: 4, type: 'Internet', total: 11845, paidBy: 'household', paidByUserId: 2 }),
      paid({
        id: 5,
        type: 'Saját villany',
        total: 10823,
        paidBy: 'household',
        paidByUserId: 1,
        splitRule: 'household-private',
        privateOwnerUserId: 1,
        // Stale snapshot from before the group was configured.
        splitParticipants: [{ userId: 1, percent: 100 }],
      }),
    ];
    const result = computeMultiSettlement(bills, ctx);
    expect(result.participantBalances.map((b) => [b.name, b.balance])).toEqual([
      ['Közös kassza', 20924],
      ['Csilla', -20924],
    ]);
    expect(result.transfers.map((t) => [t.fromName, t.toName, t.amount])).toEqual([
      ['Csilla', 'Közös kassza', 20924],
    ]);
    const priv = result.breakdown.find((entry) => entry.billId === 5);
    expect(priv?.shares.map((s) => [s.name, s.amount])).toEqual([['Közös kassza', 10823]]);
    expect(priv?.creditedToNames).toEqual(['Közös kassza']);
    // Every bill's shares sum exactly to the bill total.
    for (const entry of result.breakdown) {
      expect(entry.shares.reduce((sum, s) => sum + s.amount, 0)).toBe(entry.total);
    }
  });

  it('stale person snapshot on a shared bill maps members into their group', () => {
    const bills = [
      paid({
        id: 1,
        total: 10000,
        paidBy: 'household',
        paidByUserId: 1,
        splitParticipants: [
          { userId: 1, percent: 25 },
          { userId: 2, percent: 25 },
          { userId: 3, percent: 50 },
        ],
      }),
    ];
    const result = computeMultiSettlement(bills, ctx);
    expect(result.participantBalances.map((b) => [b.name, b.shareTotal, b.balance])).toEqual([
      ['Közös kassza', 5000, 5000],
      ['Csilla', 5000, -5000],
    ]);
    expect(result.breakdown[0].shares.map((s) => [s.name, s.percent, s.amount])).toEqual([
      ['Közös kassza', 50, 5000],
      ['Csilla', 50, 5000],
    ]);
  });
});

describe('recorded settlement and dashboard labels with a group', () => {
  const ctx: SplitContext = {
    defaultParticipants: [
      { id: 'kk-1', name: 'Közös kassza', memberUserIds: [1, 2], percent: 50 },
      { userId: 3, percent: 50 },
    ],
    partnerId: 3,
    members: [
      { id: 1, name: 'Anna', role: 'admin' },
      { id: 2, name: 'Bence', role: 'editor' },
      { id: 3, name: 'Csilla', role: 'partial' },
    ],
    householdSideName: 'Háztartás',
  };

  it('legacy recorded transfer names the group, amount unchanged', () => {
    expect(
      canonicalRecordedTransfers(
        [
          {
            from_user_id: 3,
            from_name: 'Csilla',
            to_user_id: null,
            to_name: 'Háztartás',
            amount: 20924,
          },
          {
            from_user_id: 1,
            from_name: 'Anna',
            to_user_id: 3,
            to_name: 'Csilla',
            amount: 1000,
          },
        ],
        ctx,
      ).map((t) => [t.fromName, t.toName, t.amount]),
    ).toEqual([
      ['Csilla', 'Közös kassza', 20924],
      ['Közös kassza', 'Csilla', 1000],
    ]);
  });

  it('dashboard labels name the group instead of the household', () => {
    const split: UtilitySplitSettlement = {
      enabled: true,
      partner: { id: 3, name: 'Csilla' },
      partner_share_percent: 50,
      participants: [
        { user_id: null, id: 'kk-1', member_user_ids: [1, 2], name: 'Közös kassza', percent: 50 },
        { user_id: 3, name: 'Csilla', percent: 50 },
      ],
      open_months: [
        {
          year: 2026,
          month: 12,
          net_amount: 20924,
          partner_owes: 20924,
          household_owes: 0,
          transfers: [
            { from_user_id: 3, from_name: 'Csilla', to_user_id: null, to_name: 'Háztartás', amount: 20924 },
          ],
        },
      ],
      total_net_amount: 20924,
    };
    const fmt = (amount: number) => `${amount} Ft`;
    expect(utilitySplitTransfers(split).map((t) => [t.fromName, t.toName])).toEqual([
      ['Csilla', 'Közös kassza'],
    ]);
    expect(utilitySplitBalanceLabel(split, fmt)).toContain('Csilla tartozik Közös kasszának');
    expect(
      utilitySplitMonthLabel(split.open_months[0], 'Csilla', fmt, 'Közös kassza'),
    ).toBe('Csilla ad Közös kasszának: 20924 Ft');
  });
});
