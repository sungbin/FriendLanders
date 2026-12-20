import type { StageDefinition } from 'game-core';
import { professions, type Profession } from '../../../../packages/game-content/src/professions';

// Stage-specific scenarios can omit a facility or supply their own recipe.
export function bindProfessions(
  stage: StageDefinition,
  definitions: readonly Profession[] = professions,
): StageDefinition {
  const ids = new Set<string>(),
    sites = new Map<string, Profession>();
  const productionCatalog = [...stage.productionCatalog];
  for (const def of definitions) {
    const { id, facilityKind, recipe } = def;
    if (!id.trim() || !facilityKind.trim() || ids.has(id) || sites.has(facilityKind))
      throw Error('Invalid or duplicate profession: ' + id + ' / ' + facilityKind);
    ids.add(id);
    sites.set(facilityKind, def);
    if (!recipe) continue;
    if (
      !stage.facilityCatalog.some((f) => f.kind === facilityKind) ||
      !stage.laborCatalog.some((f) => f.facilityKind === facilityKind)
    )
      throw Error(id + ' missing workplace ' + facilityKind);
    if (
      def.action !== 'process' ||
      recipe.inputs.length !== 1 ||
      recipe.outputs.length !== 1 ||
      productionCatalog.some((r) => r.facilityKind === facilityKind)
    )
      throw Error(id + ' unsupported or duplicate recipe');
    for (const item of [...recipe.inputs, ...recipe.outputs])
      if (!stage.resourceCatalog.some((r) => r.id === item.resourceId))
        throw Error(id + ' unknown resource ' + item.resourceId);
    productionCatalog.push({ ...recipe, facilityKind });
  }
  for (const { facilityKind } of productionCatalog) {
    const job = sites.get(facilityKind);
    if (job && job.action !== 'process')
      throw Error(job.id + ' incompatible production site ' + facilityKind);
  }
  for (const { facilityKind } of stage.gatheringCatalog) {
    const job = sites.get(facilityKind);
    if (job && job.action !== 'gather')
      throw Error(job.id + ' incompatible gathering site ' + facilityKind);
  }
  return {
    ...stage,
    productionCatalog,
    laborCatalog: stage.laborCatalog.map((site) => {
      const def = sites.get(site.facilityKind);
      return def ? { ...site, professionId: def.id, workAction: def.action } : site;
    }),
  };
}
