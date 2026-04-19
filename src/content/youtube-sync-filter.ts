const RELEVANT_MUTATION_TARGET_SELECTOR =
  '.ytp-right-controls, ytd-transcript-renderer, ytd-transcript-segment-renderer, .ytd-transcript-segment-renderer';
const RELEVANT_MUTATION_NODE_SELECTOR =
  '#movie_player, .html5-video-player, .ytp-chrome-controls, .ytp-right-controls, ytd-transcript-renderer, ytd-transcript-segment-renderer, .ytd-transcript-segment-renderer';

export function shouldSyncForMutations(mutations: MutationRecord[]) {
  return mutations.some((mutation) => {
    const target = mutation.target;
    if (target instanceof Element && target.closest(RELEVANT_MUTATION_TARGET_SELECTOR)) {
      return true;
    }

    return hasRelevantMutationNode(mutation.addedNodes) || hasRelevantMutationNode(mutation.removedNodes);
  });
}

function hasRelevantMutationNode(nodes: NodeList) {
  return Array.from(nodes).some((node) => {
    if (!(node instanceof Element)) {
      return false;
    }

    return node.matches(RELEVANT_MUTATION_NODE_SELECTOR) || Boolean(node.querySelector(RELEVANT_MUTATION_NODE_SELECTOR));
  });
}
