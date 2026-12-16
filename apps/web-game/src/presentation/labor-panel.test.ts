import type { StageDefinition } from 'game-core';
import { describe, expect, it } from 'vitest';

import { GameSession } from '../application/game-session';
import { laborScenarioStage } from '../dev/labor-scenario';
import { laborCommandNotice, laborPanelState } from './labor-panel';

function sessionFor(stage: StageDefinition = laborScenarioStage()): GameSession {
  return GameSession.newPlay('labor-ui', stage);
}

describe('labor panel', () => {
  it('stays hidden for the current city and for an empty selection', () => {
    const session = GameSession.newPlay('play-1');

    expect(laborPanelState(session.queryLabor('workshop-1')).visible).toBe(false);
    expect(laborPanelState(session.queryLabor('storage-1')).visible).toBe(false);
    expect(laborPanelState(null).visible).toBe(false);
    expect(laborPanelState(null).showHeroes).toBe(false);
    expect(laborPanelState(null).showQueue).toBe(false);
  });

  it('shows the facility, assignment list, and available residents after the target changes', () => {
    const session = sessionFor();
    const raised = session.setWorkerTarget('labor-1', 1);
    expect(raised.changed).toBe(true);
    const panel = laborPanelState(session.queryLabor('labor-1'));

    expect(panel).toMatchObject({
      visible: true,
      facilityId: 'labor-1',
      kind: 'test-labor',
      status: 'Staffed',
      target: 'Target 1',
      assigned: 'Assigned 1',
      shortage: 'Shortage 0',
      available: 'Available 1',
      residents: [{ id: 'resident-1', status: 'Assigned' }],
      showQueue: false,
    });

    const same = session.setWorkerTarget('labor-1', 1);
    expect(same.ok).toBe(true);
    expect(same.changed).toBe(false);
  });

  it('shows the labor queue in query order when seats remain', () => {
    const stage = laborScenarioStage();
    const session = sessionFor({
      ...stage,
      laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 3 }],
    });
    session.setWorkerTarget('labor-1', 3);
    const panel = laborPanelState(session.queryLabor('labor-1'));

    expect(panel.status).toBe('Short');
    expect(panel.shortageMarked).toBe(true);
    expect(panel.residents.map((resident) => resident.id)).toEqual(['resident-1', 'resident-2']);
    expect(panel.showQueue).toBe(true);
    expect(panel.queue).toEqual([{ sequence: 1, seats: 1, label: 'Sequence 1, 1 waiting' }]);
  });

  it('keeps a hero without a record assignable and separate from general workers', () => {
    const session = sessionFor();
    session.setWorkerTarget('labor-1', 2);
    const full = laborPanelState(session.queryLabor('labor-1'));
    expect(full.heroes[0]).toMatchObject({
      id: 'hero-1',
      eligibility: 'No record',
      assignment: 'Unassigned',
      canAssign: false,
      canUnassign: false,
    });

    const blocked = session.assignHero('labor-1', 'hero-1');
    expect(blocked.changed).toBe(false);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(laborCommandNotice(blocked.reason)).toBe('Capacity exceeded');
    }
    expect(
      laborPanelState(session.queryLabor('labor-1')).residents.map((resident) => resident.id),
    ).toEqual(['resident-1', 'resident-2']);

    session.setWorkerTarget('labor-1', 1);
    expect(laborPanelState(session.queryLabor('labor-1')).heroes[0]?.canAssign).toBe(true);
    const assigned = session.assignHero('labor-1', 'hero-1');
    expect(assigned.ok).toBe(true);
    const staffed = laborPanelState(session.queryLabor('labor-1'));
    expect(staffed.residents).toEqual([{ id: 'resident-1', status: 'Assigned' }]);
    expect(staffed.heroes[0]).toMatchObject({
      eligibility: 'No record',
      assignment: 'Assigned to labor-1',
      canAssign: false,
      canUnassign: true,
    });

    session.unassignHero('labor-1', 'hero-1');
    const cleared = laborPanelState(session.queryLabor('labor-1'));
    expect(cleared.residents).toEqual([{ id: 'resident-1', status: 'Assigned' }]);
    expect(cleared.heroes[0]?.assignment).toBe('Unassigned');
  });

  it('disables assign when the hero is ineligible or already assigned elsewhere', () => {
    const base = laborScenarioStage();
    const blocked = sessionFor({
      ...base,
      initialLaborEligibility: [
        ...base.initialLaborEligibility,
        { residentId: 'hero-1', eligible: false },
      ],
    });
    const ineligible = laborPanelState(blocked.queryLabor('labor-1')).heroes[0];
    expect(ineligible?.eligibility).toBe('Ineligible');
    expect(ineligible?.canAssign).toBe(false);

    const confirmed = sessionFor({
      ...base,
      initialLaborEligibility: [
        ...base.initialLaborEligibility,
        { residentId: 'hero-1', eligible: true },
      ],
    });
    expect(laborPanelState(confirmed.queryLabor('labor-1')).heroes[0]?.eligibility).toBe(
      'Eligible',
    );

    const elsewhere = sessionFor({
      ...base,
      initialFacilities: [
        ...base.initialFacilities,
        { id: 'labor-2', kind: 'test-labor', anchor: { x: 2, y: 2 }, rotation: 0 },
      ],
    });
    elsewhere.assignHero('labor-2', 'hero-1');
    expect(laborPanelState(elsewhere.queryLabor('labor-1')).heroes[0]).toMatchObject({
      assignment: 'Assigned to labor-2',
      canAssign: false,
      canUnassign: false,
    });
  });
});
