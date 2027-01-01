import { claimWorkspace, locateWorkspace } from '../src/workspace/workspace-ownership.ts';

/** Another Studio, as far as the workspace can tell. Prints one word. */
try {
  await claimWorkspace(await locateWorkspace(process.argv[2]), {
    isVerified: async () => true,
    isSynced: async () => false,
  });
  console.log('owned');
  // Owning a workspace doesn't keep a process alive, so this does.
  setInterval(() => {}, 1000);
} catch (error) {
  console.log(error.reason ?? error.message);
}
