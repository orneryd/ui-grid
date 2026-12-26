# Fix browser WASM opt-in

Initialize the package's web runtime when enabling WASM in a browser, while preserving the existing Node loader, so Vite applications can use the documented opt-in.
