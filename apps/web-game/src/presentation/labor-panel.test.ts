import type { StageDefinition } from 'game-core';
import { describe, expect, it } from 'vitest';

import { GameSession } from '../application/game-session';
import { laborScenarioStage } from '../dev/labor-scenario';
import { laborPanelState } from './labor-panel';

function sessionFor(stage: StageDefinition = laborScenarioStage()): GameSession {
  return GameSession.newPlay('labor-ui', stage);
}

describe('labor panel', () => {
  it('stays hidden for the current city and for an empty selection', () => {
    const session = GameSession.newPlay('play-1');

    expect(laborPanelState(session.queryLabor('workshop-1')).visible).toBe(false);
    expect(laborPanelState(session.queryLabor('storage-1')).visible).toBe(false);
    expect(laborPanelState(null).visible).toBe(false);
    expect(laborPanelState(null).showQueue).toBe(false);
    expect(session.queryLabor('workshop-1')).toBeNull();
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
      available: 'Available 2',
      residents: [{ id: 'resident-1', status: 'Assigned' }],
      showQueue: false,
    });

    const same = session.setWorkerTarget('labor-1', 1);
    expect(same.ok).toBe(true);
    expect(same.changed).toBe(false);

    session.setWorkerTarget('labor-1', 0);
    expect(laborPanelState(session.queryLabor('labor-1'))).toMatchObject({
      status: 'Unstaffed',
      target: 'Target 0',
      assigned: 'Assigned 0',
      shortage: 'Shortage 0',
      available: 'Available 3',
      residents: [],
      decreaseEnabled: false,
    });
  });

  it('shows the labor queue in query order when seats remain', () => {
    const stage = laborScenarioStage();
    const session = sessionFor({
      ...stage,
      laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 4 }],
    });
    session.setWorkerTarget('labor-1', 4);
    const panel = laborPanelState(session.queryLabor('labor-1'));

    expect(panel.status).toBe('Short');
    expect(panel.shortageMarked).toBe(true);
    expect(panel.shortage).toBe('Shortage 1');
    expect(panel.residents.map((resident) => resident.id)).toEqual([
      'resident-1',
      'resident-2',
      'resident-3',
    ]);
    expect(panel.showQueue).toBe(true);
    expect(panel.queue).toEqual([{ sequence: 1, seats: 1, label: 'Sequence 1, 1 waiting' }]);
  });

  it('does not assign the same resident to a second facility', () => {
    const session = sessionFor();
    session.setWorkerTarget('labor-1', 2);
    session.setWorkerTarget('labor-2', 2);
    const first = laborPanelState(session.queryLabor('labor-1'));
    const second = laborPanelState(session.queryLabor('labor-2'));

    expect(first.residents.map((resident) => resident.id)).toEqual(['resident-1', 'resident-2']);
    expect(second).toMatchObject({
      assigned: 'Assigned 1',
      shortage: 'Shortage 1',
      available: 'Available 0',
      residents: [{ id: 'resident-3', status: 'Assigned' }],
    });

    session.setWorkerTarget('labor-1', 1);
    expect(laborPanelState(session.queryLabor('labor-1')).residents).toEqual([
      { id: 'resident-1', status: 'Assigned' },
    ]);
    expect(laborPanelState(session.queryLabor('labor-2')).residents).toEqual([
      { id: 'resident-3', status: 'Assigned' },
    ]);

    session.onFrame(0, true);
    session.onFrame(50, true);
    expect(
      laborPanelState(session.queryLabor('labor-2')).residents.map((resident) => resident.id),
    ).toEqual(['resident-3', 'resident-2']);
    expect(laborPanelState(session.queryLabor('labor-1')).residents).toEqual([
      { id: 'resident-1', status: 'Assigned' },
    ]);
  });
});
