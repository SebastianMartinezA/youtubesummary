import { describe, expect, it } from 'vitest';

import { shouldSyncForMutations } from '@content/youtube-sync-filter';

function createMutationRecord(target: Node, addedNodes: Node[] = [], removedNodes: Node[] = []) {
  const addedContainer = document.createElement('div');
  const removedContainer = document.createElement('div');
  addedContainer.append(...addedNodes);
  removedContainer.append(...removedNodes);

  return {
    type: 'childList',
    target,
    addedNodes: addedContainer.childNodes,
    removedNodes: removedContainer.childNodes,
    previousSibling: null,
    nextSibling: null,
    attributeName: null,
    attributeNamespace: null,
    oldValue: null
  } as MutationRecord;
}

describe('youtube-content mutation filtering', () => {
  it('ignores progress-bar churn that should not trigger a full sync', () => {
    const progressBar = document.createElement('div');
    progressBar.className = 'ytp-progress-bar-container';

    expect(
      shouldSyncForMutations([createMutationRecord(progressBar, [document.createElement('span')])])
    ).toBe(false);
  });

  it('still reacts when YouTube replaces the right controls container', () => {
    const target = document.createElement('div');
    const controls = document.createElement('div');
    controls.className = 'ytp-right-controls';

    expect(shouldSyncForMutations([createMutationRecord(target, [controls])])).toBe(true);
  });
});
