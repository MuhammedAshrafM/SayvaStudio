import { workspaceRoot } from '@/composition-root';
import { ProjectPickerBody } from '@/project-picker/project-picker';
import { viewProjectPicker } from '@/project-picker/view-project-picker';

/**
 * Rendered per request, not at build time.
 *
 * The workspace root is deployment configuration (ADR-003 SR-09), and a build
 * should not need it: prerendering this page would make `next build` fail on
 * any machine that has not set `SAYVA_WORKSPACE_ROOT`, including CI. Being
 * per-request is also what makes Retry a real re-scan.
 */
export const dynamic = 'force-dynamic';

/**
 * The pre-shell Project Picker's list, at the application root (ADR-004). The
 * header and the Create drawer are the layout's, around it.
 *
 * A Server Component doing exactly what AD-07 allows: invoke a Query use case
 * and render the View Model it returns. Which state to show, the order of the
 * rows and how their dates read were all decided inside the query; nothing
 * is caught, counted or formatted here. Every prop crosses into a Client
 * Component, so each is a plain serializable value.
 */
export default async function HomePage() {
  const { list, ...rest } = await viewProjectPicker();
  return <ProjectPickerBody root={workspaceRoot()} view={list} {...rest} />;
}
