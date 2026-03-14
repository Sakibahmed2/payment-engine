export interface IPaymentGateway {
  createPayment(payload: any): Promise<any>;
  verifyPayment(payload: any): Promise<any>;
}
