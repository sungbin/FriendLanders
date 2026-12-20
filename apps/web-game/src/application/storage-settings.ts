import { facilityDisplayCapacity, productTownBalance } from './town-balance';

export const townBalance = productTownBalance('mvp-single-city');
export const townCapacity = townBalance.storage.sharedCapacityVolume;
if (!Number.isSafeInteger(townCapacity) || townCapacity <= 0)
  throw new RangeError('Invalid town warehouse capacity');

export function townDisplayCapacity(
  kind: string,
  resourceId: string,
  role: 'input' | 'output',
): number | null {
  return facilityDisplayCapacity(townBalance, kind, resourceId, role);
}
