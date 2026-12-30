import { configureStore, createListenerMiddleware } from "@reduxjs/toolkit";
import { authApi } from "@insurance-poc/common/auth-api";
import { authReducer, sessionExpired } from "@insurance-poc/utils";
import { retailBreRetriggerApi } from "../services/breRetriggerApi";
import { retailCompleteTaskApi } from "../services/completeTaskApi";
import { retailCvtValidationApi } from "../services/cvtValidationApi";
import { retailDrsApi } from "../services/drsApi";
import { retailItApplicationApi } from "../services/itApplicationApi";
import { retailMmtGrievanceApi } from "../services/mmtGrievanceService";
import { retailFinancialApi } from "../services/financialApi";
import { retailMedicalApi } from "../services/medicalApi";
import { retailInboxApi } from "../services/inboxApi";
import { retailNsdlApi } from "../services/nsdlApi";
import { retailPreIssuanceCvtApi } from "../services/preIssuanceCvtApi";
import { retailCmoDecisionApi } from "../services/cmoDecisionApi";
import {
  bulkCommentsApi,
  caseMovementApi,
  caseReallocationApi,
  decisionUpdateApi,
  fupCodeClosureApi,
  masterApi,
  reinsurerDecisionApi,
} from "@insurance-poc/common/utility-apis";

const listenerMiddleware = createListenerMiddleware();

listenerMiddleware.startListening({
  actionCreator: sessionExpired,
  effect: (_action, listenerApi) => {
    listenerApi.dispatch(retailInboxApi.util.resetApiState());
    listenerApi.dispatch(retailCompleteTaskApi.util.resetApiState());
    listenerApi.dispatch(retailDrsApi.util.resetApiState());
    listenerApi.dispatch(retailMmtGrievanceApi.util.resetApiState());
    listenerApi.dispatch(retailBreRetriggerApi.util.resetApiState());
    listenerApi.dispatch(retailFinancialApi.util.resetApiState());
    listenerApi.dispatch(retailMedicalApi.util.resetApiState());
    listenerApi.dispatch(retailCvtValidationApi.util.resetApiState());
    listenerApi.dispatch(retailNsdlApi.util.resetApiState());
	  listenerApi.dispatch(retailPreIssuanceCvtApi.util.resetApiState());
	  listenerApi.dispatch(retailCmoDecisionApi.util.resetApiState());
	},
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    [authApi.reducerPath]: authApi.reducer,
    [retailInboxApi.reducerPath]: retailInboxApi.reducer,
    [retailCompleteTaskApi.reducerPath]: retailCompleteTaskApi.reducer,
    [retailDrsApi.reducerPath]: retailDrsApi.reducer,
    [retailMmtGrievanceApi.reducerPath]: retailMmtGrievanceApi.reducer,
    [retailBreRetriggerApi.reducerPath]: retailBreRetriggerApi.reducer,
    [retailFinancialApi.reducerPath]: retailFinancialApi.reducer,
    [retailMedicalApi.reducerPath]: retailMedicalApi.reducer,
    [retailCvtValidationApi.reducerPath]: retailCvtValidationApi.reducer,
    [retailNsdlApi.reducerPath]: retailNsdlApi.reducer,
    [retailPreIssuanceCvtApi.reducerPath]: retailPreIssuanceCvtApi.reducer,
    [retailCmoDecisionApi.reducerPath]: retailCmoDecisionApi.reducer,
    [retailItApplicationApi.reducerPath]: retailItApplicationApi.reducer,
    [masterApi.reducerPath]: masterApi.reducer,
    [bulkCommentsApi.reducerPath]: bulkCommentsApi.reducer,
    [reinsurerDecisionApi.reducerPath]: reinsurerDecisionApi.reducer,
    [caseMovementApi.reducerPath]: caseMovementApi.reducer,
    [caseReallocationApi.reducerPath]: caseReallocationApi.reducer,
    [fupCodeClosureApi.reducerPath]: fupCodeClosureApi.reducer,
    [decisionUpdateApi.reducerPath]: decisionUpdateApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .prepend(listenerMiddleware.middleware)
      .concat(
        authApi.middleware,
        retailInboxApi.middleware,
        retailCompleteTaskApi.middleware,
        retailDrsApi.middleware,
        retailMmtGrievanceApi.middleware,
        retailBreRetriggerApi.middleware,
        retailFinancialApi.middleware,
        retailMedicalApi.middleware,
        retailCvtValidationApi.middleware,
        retailNsdlApi.middleware,
      retailPreIssuanceCvtApi.middleware,
        retailCmoDecisionApi.middleware,
        retailItApplicationApi.middleware,
        masterApi.middleware,
        bulkCommentsApi.middleware,
        reinsurerDecisionApi.middleware,
        caseMovementApi.middleware,
        caseReallocationApi.middleware,
        fupCodeClosureApi.middleware,
        decisionUpdateApi.middleware,
      ),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
