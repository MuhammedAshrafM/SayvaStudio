'use client';

import { COURSES, LANGUAGES, lessonById, SIGNS, type CourseFixture } from '../fixtures';
import { cn } from './cn';
import { EYEBROW } from './parts';
import { SidebarHeading, SidebarLink } from './shell';

const STATE_GLYPH = {
  Draft: '○',
  Active: '●',
  Published: '●',
  Hidden: '◐',
  Deprecated: '⊘',
} as const;

function StateGlyph({ state }: { state: keyof typeof STATE_GLYPH }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'w-300 shrink-0 text-caption',
          state === 'Active' || state === 'Published'
            ? 'text-status-success-fg'
            : 'text-text-tertiary',
        )}
      >
        {STATE_GLYPH[state]}
      </span>
      <span className="sr-only">{state}: </span>
    </>
  );
}

/** What one language contains, with a count beside each list. */
export function contentSidebar(
  current: 'overview' | 'courses' | 'vocabulary' | 'settings',
  hasContent: boolean,
  code: string,
) {
  return {
    label: 'Language content',
    content: (
      <>
        <SidebarHeading>Content — {code}</SidebarHeading>
        <SidebarLink to="language" label="Overview" current={current === 'overview'} />
        <SidebarLink
          to="courses"
          label="Courses"
          count={hasContent ? COURSES.length : 0}
          current={current === 'courses'}
        />
        {hasContent
          ? COURSES.map((course) => (
              <SidebarLink
                key={course.id}
                to="courses/course"
                id={course.id}
                label={course.title.en}
                depth={2}
              />
            ))
          : null}
        <SidebarLink
          to="vocabulary"
          label="Vocabulary"
          count={hasContent ? SIGNS.length : 0}
          current={current === 'vocabulary'}
        />
        <div className="mx-400 my-300 border-t border-border-default" />
        <SidebarLink
          to="language/settings"
          label="Language settings"
          current={current === 'settings'}
        />
      </>
    ),
  };
}

/** One course as a tree: the way around while working inside it. */
export function courseSidebar(course: CourseFixture, currentId: string) {
  return {
    label: 'Course outline',
    content: (
      <>
        <SidebarHeading>Course outline</SidebarHeading>
        <SidebarLink
          to="courses/course"
          id={course.id}
          label={course.title.en}
          current={currentId === course.id}
        />
        {course.categories.map((category) => (
          <div key={category.id} className="pt-100">
            <SidebarLink
              to="courses/category"
              id={category.id}
              label={category.title.en}
              count={category.lessons.length}
              depth={1}
              current={currentId === category.id}
            />
            {category.lessons.map((lessonId) => {
              const lesson = lessonById(lessonId);
              return lesson ? (
                <SidebarLink
                  key={lessonId}
                  to="lesson"
                  id={lessonId}
                  label={lesson.title.en}
                  depth={2}
                  glyph={<StateGlyph state={lesson.state} />}
                  current={currentId === lessonId}
                />
              ) : null;
            })}
          </div>
        ))}
      </>
    ),
  };
}

/** Every sign in order, so an author can work down the list. */
export function signSidebar(currentId: string) {
  return {
    label: 'Signs',
    content: (
      <>
        <SidebarHeading>Signs — {SIGNS.length}</SidebarHeading>
        {SIGNS.map((sign) => (
          <SidebarLink
            key={sign.id}
            to="vocabulary/sign"
            id={sign.id}
            label={sign.name.en}
            glyph={<StateGlyph state={sign.state} />}
            current={currentId === sign.id}
          />
        ))}
      </>
    ),
  };
}

/** The project's languages, for the project-level screens. */
export function ProjectSidebarContent({ current }: { current: 'languages' }) {
  return (
    <>
      <SidebarHeading>Project</SidebarHeading>
      <SidebarLink
        to="languages"
        label="Languages"
        count={LANGUAGES.length}
        current={current === 'languages'}
      />
      <p className={cn(EYEBROW, 'px-400 pt-400 pb-200')}>Open a language</p>
      {LANGUAGES.filter((candidate) => candidate.state !== 'Archived').map((candidate) => (
        <SidebarLink key={candidate.id} to="language" lang={candidate.id} label={candidate.name} />
      ))}
    </>
  );
}
