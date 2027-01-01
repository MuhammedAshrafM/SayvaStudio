'use client';

import type { ReactNode } from 'react';
import { AssetDetails, AssetLibrary } from './assets';
import { Category, Course, Courses } from './courses';
import { Exploratory, Start, System } from './outside';
import { LanguageOverview, Languages, LanguageSettings } from './languages';
import { LessonEditor, LessonPreview } from './lesson';
import { PackBuilder, PackDetails } from './packs';
import { ProjectPicker, WorkspaceEntry } from './projects';
import { QuizEditor, QuizPreview } from './quiz';
import { ExportProject, ImportProject } from './transfer';
import { Validation } from './validation';
import { SignEditor, Vocabulary } from './vocabulary';

const VIEWS: Record<string, () => ReactNode> = {
  '': Start,
  projects: ProjectPicker,
  workspace: WorkspaceEntry,
  languages: Languages,
  language: LanguageOverview,
  'language/settings': LanguageSettings,
  assets: AssetLibrary,
  'assets/asset': AssetDetails,
  vocabulary: Vocabulary,
  'vocabulary/sign': SignEditor,
  courses: Courses,
  'courses/course': Course,
  'courses/category': Category,
  lesson: LessonEditor,
  'lesson/preview': LessonPreview,
  'lesson/quiz': QuizEditor,
  'lesson/quiz-preview': QuizPreview,
  validation: Validation,
  packs: PackBuilder,
  'packs/pack': PackDetails,
  import: ImportProject,
  export: ExportProject,
  system: System,
  exploratory: Exploratory,
};

export function renderScreen(path: string): ReactNode {
  const View = VIEWS[path];
  return View ? <View /> : null;
}
