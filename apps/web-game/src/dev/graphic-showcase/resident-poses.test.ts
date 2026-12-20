import {describe,expect,it} from 'vitest'
import {NullEngine,Scene,TransformNode,StandardMaterial} from '@babylonjs/core'
import {mealTiming,harvestTiming,seatedMeal,reap} from './resident-poses'

describe('showcase character poses',()=>{
it('takes two bites only while seated and ends upright',()=>{
expect(mealTiming(0)).toEqual(mealTiming(7.6))
expect(mealTiming(0).sit).toBe(0)
for(const t of [2.8,4.9])expect(mealTiming(t)).toMatchObject({bite:1,sit:1})
expect(mealTiming(3.8).bite).toBe(0)
})
it('winds up before the cut and resets without a pose jump',()=>{
expect(harvestTiming(.7).wind).toBe(1)
expect(harvestTiming(1.56)).toMatchObject({bend:1,cut:1})
expect(harvestTiming(0)).toEqual(harvestTiming(2.65))
})
it('anchors feet while seated and keeps the sickle attached when seeking',()=>{
const engine=new NullEngine()
try{
const scene=new Scene(engine),person=new TransformNode('actor',scene)
person.metadata={}
const joints=new Map<string,TransformNode>()
for(const id of ['Chest','Pelvis','Neck','carried-sickle',...['Arm','Thigh','Shin','Hem','Foot'].flatMap(k=>[k+'.L',k+'.R'])]){
const joint=new TransformNode('actor/'+id,scene)
joint.parent=person;joints.set(id,joint)
}
const meal=seatedMeal(person,()=>new StandardMaterial('bread',scene))
meal(0,false)
const feet=joints.get('Foot.R')!.position.clone()
meal(2.8,false)
expect(joints.get('Foot.R')!.position.equals(feet)).toBe(true)
expect(joints.get('Pelvis')!.position.y).toBeLessThan(11)
meal(7.6,false)
expect(scene.getMeshByName('bread')?.isEnabled()).toBe(false)
const cut=reap(person)
cut(.84)
const sickle=joints.get('carried-sickle')!,start=sickle.rotationQuaternion!.clone()
cut(1.56)
expect(sickle.rotationQuaternion!.equals(start)).toBe(false)
cut(.84)
expect(sickle.rotationQuaternion!.equals(start)).toBe(true)
}finally{engine.dispose()}
})
})