import { SceneLoader, TransformNode } from '@babylonjs/core';
import officeUrl from '../../../../../assets/exported/production/forestry-nursery.glb?url';
import seeded from '../../../../../assets/exported/production/bed-seeded.glb?url';
import sprout from '../../../../../assets/exported/production/bed-sprout.glb?url';
import ready from '../../../../../assets/exported/production/bed-ready.glb?url';

/** Same sockets and authored bed scale as showcase-eight. No freestanding plots. */
export async function attachNursery(parent: TransformNode) {
  const scene = parent.getScene();
  const [office, ...plants] = await Promise.all(
    [officeUrl, seeded, sprout, ready].map(url =>
      SceneLoader.LoadAssetContainerAsync('', url, scene))
  );
  const copy = office!.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
  for (const root of copy.rootNodes) root.parent = parent;
  parent.rotation.y = Math.PI;
  const parts = parent.getChildTransformNodes();
  for (let i = 0; i < 6; i++) {
    const socket = parts.find(n=>n.name === 'bed-' + i);
    if (!socket) throw Error('Missing forestry-nursery socket bed-' + i);
    const bed = plants[i % 3]!.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
    const holder = new TransformNode('seedling-' + i,scene);
    holder.parent = socket;
    holder.scaling.setAll(0.94);
    for (const root of bed.rootNodes) root.parent = holder;
  }
  for(const mesh of parent.getChildMeshes()) mesh.isPickable=true;
}