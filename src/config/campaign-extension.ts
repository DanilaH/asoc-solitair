import { acceptedGameplay267 } from './release-candidate';
/** Explicit candidate flag: historical 200-level regressions remain reproducible.
 * The new store workflow and focused acceptance set the same flag. */
const requested = import.meta.env?.VITE_ASOC_CAMPAIGN_1000;
if (requested && requested !== '0' && requested !== '1') throw Error('Unknown campaign expansion profile');
if (requested === '1' && (!acceptedGameplay267 || import.meta.env?.VITE_HITAPPS_FIXTURES === '1'))
  throw Error('Campaign expansion requires ordinary Rules4 gameplay');
export const campaign1000Enabled = requested === '1';
export const CAMPAIGN_1000_LENGTH = 1000;
