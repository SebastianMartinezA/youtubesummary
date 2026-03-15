import type { ProviderInjectMessage, ProviderPingMessage } from '@shared/messages';

import { createProviderPingResponse, handleInjectionRequest } from './provider-runtime';

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    (message: ProviderInjectMessage | ProviderPingMessage, _sender, sendResponse) => {
      if (message.type === 'provider:ping') {
        sendResponse(createProviderPingResponse(message.payload.provider, document, window.location.href));
        return false;
      }

      if (message.type === 'provider:inject') {
        void handleInjectionRequest(message.payload, document)
          .then((result) => sendResponse(result))
          .catch(() =>
            sendResponse({
              ok: false,
              reason: 'composer-not-found',
              shouldCopyToClipboard: true
            })
          );
        return true;
      }

      return false;
    }
  );
}
