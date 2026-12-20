export const campfire = { kind: 'campfire', width: 1, depth: 1, rotationAllowed: false } as const;
export const campfireCost = {
  facilityKind: campfire.kind,
  resourceId: 'wood',
  quantity: 1,
} as const;
