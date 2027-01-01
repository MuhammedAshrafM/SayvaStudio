import 'server-only';

import { cache } from 'react';
import { projectService } from '@/composition-root';

/**
 * What the Picker shows, looked up once for each request. The header, which the
 * layout has, and the list, which the page has, can't disagree about whether the
 * folder can be used (ADR-006 WL-03).
 */
export const viewProjectPicker = cache(() => projectService().viewProjectPicker());
