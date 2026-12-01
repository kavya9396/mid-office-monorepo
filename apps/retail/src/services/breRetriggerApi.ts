import { createApi } from "@reduxjs/toolkit/query/react";
import {
  absoluteApiBaseUrl,
  breUrls,
  createBusinessBaseQuery,
  getSessionBusinessType,
  useMock,
} from "@insurance-poc/utils";
import {
  mapBreRetriggerOutput,
  mutateBreRetrigger,
  readBreOutputFromResponse,
  type BreRetriggerBaseQuery,
  type BreRetriggerMappedFinal,
} from "@insurance-poc/common/bre-retrigger";
import reinstatementBreRetriggerMock from "../../../../mock/drs/suw-reinstatement-bre-retrigger.json";

const MOCK_REINSTATEMENT_BRE_RETRIGGER_DELAY_MS = 100;

export type BreRetriggerInput = {
  applicationNumber: string;
};

export const retailBreRetriggerApi = createApi({
  reducerPath: "retailBreRetriggerApi",
  baseQuery: createBusinessBaseQuery(absoluteApiBaseUrl),
  endpoints: (build) => ({
    retriggerRetailBre: build.mutation<BreRetriggerMappedFinal, BreRetriggerInput>({
      async queryFn({ applicationNumber }, _api, _extra, baseQuery) {
        const businessType = getSessionBusinessType() ?? "RETAIL";
        return await mutateBreRetrigger(
          baseQuery as BreRetriggerBaseQuery,
          breUrls.retrigger,
          applicationNumber,
          businessType,
        );
      },
    }),
    /**
     * Retail SUW Reinstatement BRE retrigger: its own endpoint (`VITE_REINSTATEMENT_BRE_RETRIGGER_API`)
     * and its own mock. The real request body and response shape are not confirmed yet; both currently
     * reuse the shared BRE retrigger shapes as placeholders.
     */
    retriggerReinstatementBre: build.mutation<BreRetriggerMappedFinal, BreRetriggerInput>({
      async queryFn({ applicationNumber }, _api, _extra, baseQuery) {
        if (useMock) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, MOCK_REINSTATEMENT_BRE_RETRIGGER_DELAY_MS);
          });
          return { data: mapBreRetriggerOutput(readBreOutputFromResponse(reinstatementBreRetriggerMock)) };
        }
        const businessType = getSessionBusinessType() ?? "RETAIL";
        return await mutateBreRetrigger(
          baseQuery as BreRetriggerBaseQuery,
          breUrls.reinstatementRetrigger,
          applicationNumber,
          businessType,
        );
      },
    }),
  }),
});

export const { useRetriggerRetailBreMutation, useRetriggerReinstatementBreMutation } = retailBreRetriggerApi;
