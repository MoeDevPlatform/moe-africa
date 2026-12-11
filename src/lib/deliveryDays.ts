export const DELIVERY_DAYS = Array.from({ length: 100 }, (_, index) => index + 1);

export const deliveryDaysValue = (days: number) => `${days} day${days === 1 ? "" : "s"}`;

export const deliveryDaysNumber = (value: string): number | undefined => {
  const match = value.trim().match(/^(\d+)\s+days?$/i);
  if (!match) return undefined;
  const days = Number(match[1]);
  return Number.isInteger(days) && days >= 1 && days <= 100 ? days : undefined;
};
