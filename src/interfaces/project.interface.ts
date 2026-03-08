export interface IProject {
  projectName: string;
  projectId: string;

  clientKey: string;
  secretKey: string;

  sslStoreId: string;
  sslStorePass: string;

  sslPaymentApi: string;
  sslValidationApi: string;

  successBackendUrl: string;
  failBackendUrl: string;
  cancelBackendUrl: string;

  successFrontendUrl: string;
  failFrontendUrl: string;
  cancelFrontendUrl: string;
}
