export type SettlementBreakdown = {
  grossMinor: number;
  chargesMinor: number;
  commissionMinor: number;
  ownerNetMinor: number;
  paybillPayoutMinor: number;
  paybillWholeShillings: number;
  nextRemainderMinor: number;
};

/**
 * Computes commission from the net settled amount after collection fees and
 * reconciles whole-shilling M-Pesa Paybill payouts without dropping fractional cents.
 */
export function calculateSettlement(
  grossMinor: number,
  chargesMinor: number,
  carriedRemainderMinor = 0,
): SettlementBreakdown {
  if (!Number.isSafeInteger(grossMinor) || grossMinor < 0) throw new Error("Invalid gross amount");
  if (!Number.isSafeInteger(chargesMinor) || chargesMinor < 0)
    throw new Error("Invalid charges amount");
  if (!Number.isSafeInteger(carriedRemainderMinor) || carriedRemainderMinor < 0) {
    throw new Error("Invalid carried remainder");
  }

  if (chargesMinor > grossMinor) throw new Error("Charges exceed gross amount");
  const settledMinor = grossMinor - chargesMinor;
  const commissionMinor = Math.round(settledMinor * 0.06);
  const ownerNetMinor = settledMinor - commissionMinor;
  const distributableMinor = ownerNetMinor + carriedRemainderMinor;
  const paybillWholeShillings = distributableMinor > 0 ? Math.floor(distributableMinor / 100) : 0;
  const paybillPayoutMinor = paybillWholeShillings * 100;
  const nextRemainderMinor = distributableMinor - paybillPayoutMinor;

  return {
    grossMinor,
    chargesMinor,
    commissionMinor,
    ownerNetMinor,
    paybillPayoutMinor,
    paybillWholeShillings,
    nextRemainderMinor,
  };
}
