/** Tunable village happiness, health, and birth-multiplier settings. */
export type HappinessBand = {
  min: number;
  max: number;
  value: number;
};

export type HappinessSettings = {
  weights: {
    housing: number;
    population: number;
    satiety: number;
  };
  population: {
    /** Productive share that scores 100. Lower values spare mixed villages. */
    targetProductiveShare: number;
    /** Villages at or below this size keep at least `smallVillageFloor`. */
    smallVillageMax: number;
    smallVillageFloor: number;
  };
  /** Score used when the village has no living residents. */
  emptyVillageScore: number;
  /** Days without a meal that count as starving. Death still uses the 3-day rule. */
  starvingAfterDays: number;
  birthMultipliers: readonly HappinessBand[];
  healthDeltas: readonly HappinessBand[];
  mealHealth: {
    satiated: number;
    hungry: number;
    starving: number;
  };
  defaultHealth: number;
};

export type MealMood = 'satiated' | 'hungry' | 'starving';

export type HappinessCategoryScores = {
  housing: number;
  population: number;
  satiety: number;
};

export type HappinessView = {
  overall: number;
  categories: HappinessCategoryScores;
  birthMultiplier: number;
  healthDelta: number;
};

export type HousingStats = {
  houses: number;
  capacity: number;
  housed: number;
  homeless: number;
};

export type VillageStats = {
  population: number;
  adults: number;
  children: number;
  elderly: number;
  houses: number;
  housingCapacity: number;
  housed: number;
  homeless: number;
  unassigned: number;
  satiated: number;
  hungry: number;
  starving: number;
  averageSatiety: number;
  averageHealth: number;
  happiness: number;
  happinessCategories: HappinessCategoryScores;
};

export type ResidentHealth = {
  residentId: string;
  health: number;
};

export type HealthState = {
  residents: readonly ResidentHealth[];
  /** Game day of the last morning settlement. 0 means none yet. */
  lastSettledDay: number;
};
