declare module '@paystack/inline-js' {
  export default class PaystackPop {
    resumeTransaction(
      accessCode: string,
      callbacks?: {
        onSuccess?: () => void;
        onCancel?: () => void;
        onError?: (error: { message: string }) => void;
      }
    ): unknown;
  }
}
