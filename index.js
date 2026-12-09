// -----------------------------------------------------------------------------
// Entry point: wires the Gladys SDK to the EARN-E hub (src/app.js). No device
// logic here. Handlers are registered before connect().
//
// Environment provided by the Gladys supervisor: GLADYS_HOST_API_URL,
// GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR (read by the SDK).
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

// A capture by the core answers after its whole duration (up to 30 s): the
// SDK's default 15 s request timeout would abort the 15 and 30 s ones.
const REQUEST_TIMEOUT_MS = 45_000;
const gladys = new GladysIntegration({ requestTimeout: REQUEST_TIMEOUT_MS });
const app = registerHandlers(gladys);

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal}, stopping`);
  return app.stop(); // ends the capture loop and the last write under /data
});

logger.info('Starting the EARN-E P1 integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
