/** The worklet of the demo page: the browser loads this file into its audio thread. */

import { registerMicrophone } from "@procedures/talk/worklet";

registerMicrophone();
