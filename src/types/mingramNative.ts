type MingramNativeApi = {
  checkUpdate: NoneToVoidFunction;
};

declare global {
  interface Window {
    // Injected by the Mingram Android app
    MingramNative?: MingramNativeApi;
  }
}

export {};
