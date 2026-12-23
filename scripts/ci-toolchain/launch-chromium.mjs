// Playwright's Linux dependency preflight uses ldd in the launcher process.
// Do not export the Chromium libraries to the entire CI job (Python, Java, etc.).
export async function launchChromium(chromium, options) {
  const libraries = process.env.AMIS_CHROMIUM_LIBRARY_PATH;
  if (!libraries) return chromium.launch(options);
  const previous = process.env.LD_LIBRARY_PATH;
  process.env.LD_LIBRARY_PATH = previous ? `${libraries}:${previous}` : libraries;
  try { return await chromium.launch(options); }
  finally {
    if (previous === undefined) delete process.env.LD_LIBRARY_PATH;
    else process.env.LD_LIBRARY_PATH = previous;
  }
}
