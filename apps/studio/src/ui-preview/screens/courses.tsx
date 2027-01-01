'use client';

import { useState } from 'react';
import { SyStateBlock } from '@sayva/design-system';
import {
  categoryById,
  courseById,
  COURSES,
  lessonById,
  lessonsOf,
  TRACE_ID,
  type CategoryFixture,
  type CourseFixture,
  type LessonFixture,
} from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { cn } from '../ui/cn';
import { MoveButtons, useOrder } from '../ui/order';
import {
  Banner,
  ConfirmDialog,
  EditButton,
  Facts,
  FormDrawer,
  HIT,
  InspectorSection,
  Input,
  LINK,
  LoadingRows,
  LocalizedField,
  Panel,
  Select,
  StateBadge,
  Table,
  Td,
  Th,
  Tr,
} from '../ui/parts';
import { Screen } from '../ui/shell';
import { contentSidebar, courseSidebar } from '../ui/sidebars';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function Courses() {
  const { state, setState, closeOverlay, language, hasContent, notBuilt } = usePreview();
  const { items, move, live } = useOrder(COURSES);
  const empty = state === 'empty' || !hasContent;
  const bare = empty || state === 'loading' || state === 'error';

  return (
    <Screen
      section="content"
      crumbs={[{ label: language.name, to: 'language' }, { label: 'Courses' }]}
      title="Courses"
      meta={bare ? undefined : plural(COURSES.length, 'course', 'courses')}
      description="Learners meet courses in this order."
      sidebar={contentSidebar('courses', !empty, language.code)}
      actions={
        empty || state === 'error' ? null : (
          <EditButton doing="Creating a course" onClick={() => setState('new')}>
            New course
          </EditButton>
        )
      }
      flush
    >
      {state === 'loading' ? (
        <LoadingRows label="Loading courses" rows={4} />
      ) : state === 'error' ? (
        <SyStateBlock
          state="error"
          heading="Can't read the courses"
          description="Studio couldn't read this project's file."
          traceId={TRACE_ID}
          action={{ label: 'Retry', onAction: () => setState('default') }}
        />
      ) : empty ? (
        <SyStateBlock
          state="first-run"
          heading="No courses yet"
          description="A course groups lessons into categories. It stays a draft until you publish it."
          action={{ label: 'New course', onAction: () => setState('new'), tone: 'primary' }}
        />
      ) : (
        <Table label="Courses, in teaching order">
          <thead>
            <tr>
              <Th className="w-1200">
                <span className="sr-only">Position</span>
              </Th>
              <Th>Title</Th>
              <Th className="w-28">State</Th>
              <Th className="w-28 @max-xl:hidden">Difficulty</Th>
              <Th className="w-20 @max-xl:hidden">Length</Th>
              <Th className="w-24 @max-4xl:hidden">Categories</Th>
              <Th className="w-20 @max-xl:hidden">Lessons</Th>
              <Th className="w-24 @max-4xl:hidden">Updated</Th>
              <Th className="w-28 @max-xl:hidden">Order</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((course, index) => (
              <Tr key={course.id}>
                <Td className="text-mono text-text-tertiary">{index + 1}</Td>
                <Td>
                  <PreviewLink
                    to="courses/course"
                    id={course.id}
                    className={cn(LINK, HIT, 'flex items-center text-body-strong')}
                  >
                    <span className="truncate">{course.title.en}</span>
                  </PreviewLink>
                </Td>
                <Td>
                  <StateBadge state={course.state} />
                </Td>
                <Td className="@max-xl:hidden">{course.difficulty}</Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">
                  {course.minutes} min
                </Td>
                <Td className="text-mono text-text-secondary @max-4xl:hidden">
                  {course.categories.length}
                </Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">
                  {lessonsOf(course).length}
                </Td>
                <Td className="text-mono text-text-secondary @max-4xl:hidden">{course.updated}</Td>
                <Td className="@max-xl:hidden">
                  <MoveButtons
                    name={course.title.en}
                    index={index}
                    count={items.length}
                    onMove={(step) => move(course.id, step, course.title.en)}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {live}
      {state === 'new' ? (
        <CourseDrawer
          title="New course"
          confirmLabel="Create course"
          onClose={closeOverlay}
          onConfirm={() => notBuilt('Creating a course')}
        />
      ) : null}
    </Screen>
  );
}

function CourseDrawer({
  title,
  confirmLabel,
  course,
  onClose,
  onConfirm,
}: {
  title: string;
  confirmLabel: string;
  course?: CourseFixture;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [name, setName] = useState(course?.title ?? { en: '' });
  const [description, setDescription] = useState(course?.description ?? { en: '' });
  const [difficulty, setDifficulty] = useState<string>(course?.difficulty ?? 'Beginner');
  const [minutes, setMinutes] = useState(course ? String(course.minutes) : '');
  const [tried, setTried] = useState(false);
  return (
    <FormDrawer
      title={title}
      wide
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={() => {
        setTried(true);
        if (name.en.trim()) onConfirm();
      }}
    >
      <LocalizedField
        label="Title"
        required
        value={name}
        onChange={setName}
        invalid={tried && !name.en.trim() ? 'Give the course a title.' : undefined}
      />
      <LocalizedField label="Description" multiline value={description} onChange={setDescription} />
      <div className="grid gap-300 md:grid-cols-2">
        <Select
          label="Difficulty"
          value={difficulty}
          options={['Beginner', 'Intermediate', 'Advanced'].map((value) => ({
            value,
            label: value,
          }))}
          onChange={setDifficulty}
        />
        <Input
          label="Estimated length in minutes"
          variant="number"
          value={minutes}
          onChange={setMinutes}
        />
      </div>
    </FormDrawer>
  );
}

function TitleDrawer({
  title,
  confirmLabel,
  noun,
  initial,
  onClose,
  onConfirm,
}: {
  title: string;
  confirmLabel: string;
  noun: string;
  initial?: Pick<CategoryFixture, 'title' | 'description'>;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [name, setName] = useState(initial?.title ?? { en: '' });
  const [description, setDescription] = useState(initial?.description ?? { en: '' });
  const [tried, setTried] = useState(false);
  return (
    <FormDrawer
      title={title}
      wide
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={() => {
        setTried(true);
        if (name.en.trim()) onConfirm();
      }}
    >
      <LocalizedField
        label="Title"
        required
        value={name}
        onChange={setName}
        invalid={tried && !name.en.trim() ? `Give the ${noun} a title.` : undefined}
      />
      <LocalizedField label="Description" multiline value={description} onChange={setDescription} />
    </FormDrawer>
  );
}

export function Course() {
  const { state, id } = usePreview();
  // These states need a course they can be true of.
  const byState = {
    empty: 'numbers-time',
    publish: 'market',
    'publish-blocked': 'numbers-time',
    hide: 'first-conversations',
  }[state];
  const course = courseById(byState ?? id) ?? COURSES[0]!;
  return <CourseBody key={course.id} course={course} />;
}

/** What a lesson contains, in a line: enough to spot an unfinished one. */
function contentsOf(lesson: LessonFixture): string {
  const questions = lesson.blocks.reduce(
    (total, block) => total + (block.kind === 'Exercise' ? block.questions.length : 0),
    0,
  );
  return `${plural(lesson.blocks.length, 'block', 'blocks')} · ${plural(questions, 'question', 'questions')}`;
}

function CourseBody({ course }: { course: CourseFixture }) {
  const { state, setState, closeOverlay, language, notBuilt } = usePreview();
  const { items, move, live } = useOrder(course.categories);
  const empty = state === 'empty';
  const lessons = lessonsOf(course)
    .map((lessonId) => lessonById(lessonId))
    .filter((lesson) => lesson !== undefined);
  const published = lessons.filter((lesson) => lesson.state === 'Published').length;

  const lifecycle =
    course.state === 'Published' ? (
      <EditButton doing="Hiding a course" variant="secondary" onClick={() => setState('hide')}>
        Hide
      </EditButton>
    ) : (
      <EditButton
        doing="Publishing a course"
        variant="secondary"
        blocked={empty ? 'Add a category and a lesson first.' : undefined}
        onClick={() => setState(course.state === 'Draft' ? 'publish-blocked' : 'publish')}
      >
        Publish
      </EditButton>
    );

  return (
    <Screen
      section="content"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: 'Courses', to: 'courses' },
        { label: course.title.en },
      ]}
      title={course.title.en}
      badge={<StateBadge state={course.state} />}
      meta={`${course.difficulty} · ${course.minutes} min`}
      sidebar={courseSidebar(empty ? { ...course, categories: [] } : course, course.id)}
      actions={
        <>
          <EditButton doing="Editing a course" variant="secondary" onClick={() => setState('edit')}>
            Edit details
          </EditButton>
          {lifecycle}
          {empty ? null : (
            <EditButton doing="Creating a category" onClick={() => setState('new-category')}>
              New category
            </EditButton>
          )}
        </>
      }
      inspector={{
        title: 'About this course',
        body: (
          <>
            <InspectorSection title="Details">
              <Facts
                items={[
                  ['State', course.state],
                  ['Difficulty', course.difficulty],
                  ['Length', `${course.minutes} min`],
                  ['Updated', course.updated],
                ]}
              />
            </InspectorSection>
            <InspectorSection title="Description">
              <p>{course.description.en}</p>
            </InspectorSection>
            <InspectorSection title="Progress">
              <p>
                {empty
                  ? 'No lessons yet.'
                  : `${published} of ${plural(lessons.length, 'lesson is', 'lessons are')} published.`}
              </p>
            </InspectorSection>
          </>
        ),
      }}
    >
      <div className="flex max-w-5xl flex-col gap-400">
        {state === 'publish-blocked' ? (
          <Banner tone="danger">
            <p className="text-body-strong">This course can’t be published yet.</p>
            <ul className="list-disc ps-400">
              <li>One to three: “Three” isn’t active, and there is no exercise.</li>
              <li>Days of the week: there is no exercise.</li>
            </ul>
          </Banner>
        ) : null}
        {empty ? (
          <SyStateBlock
            state="first-run"
            heading="No categories yet"
            description="Categories group the lessons of a course, such as Greetings or Courtesy."
            action={{
              label: 'New category',
              onAction: () => setState('new-category'),
              tone: 'primary',
            }}
          />
        ) : (
          items.map((category, index) => (
            <Panel
              key={category.id}
              title={`${index + 1}. ${category.title.en}`}
              note={plural(category.lessons.length, 'lesson', 'lessons')}
              flush
              actions={
                <>
                  <MoveButtons
                    name={category.title.en}
                    index={index}
                    count={items.length}
                    onMove={(step) => move(category.id, step, category.title.en)}
                  />
                  <PreviewLink
                    to="courses/category"
                    id={category.id}
                    aria-label={`Open ${category.title.en}`}
                    className={cn(LINK, HIT, 'inline-flex items-center')}
                  >
                    Open
                  </PreviewLink>
                </>
              }
            >
              <ul className="divide-y divide-border-default">
                {category.lessons.map((lessonId) => {
                  const lesson = lessonById(lessonId);
                  return lesson ? (
                    <li key={lessonId}>
                      <PreviewLink
                        to="lesson"
                        id={lessonId}
                        className="flex min-h-[var(--row-relaxed)] items-center gap-300 px-300 -outline-offset-2 hover:bg-surface-subtle max-md:min-h-[var(--hit-touch)]"
                      >
                        <span className="min-w-0 flex-1 truncate">{lesson.title.en}</span>
                        <span className="text-mono text-text-tertiary max-md:hidden">
                          {contentsOf(lesson)}
                        </span>
                        <span className="flex w-24 justify-end">
                          <StateBadge state={lesson.state} />
                        </span>
                      </PreviewLink>
                    </li>
                  ) : null;
                })}
              </ul>
            </Panel>
          ))
        )}
      </div>
      {live}

      {state === 'edit' ? (
        <CourseDrawer
          title="Edit course"
          confirmLabel="Save changes"
          course={course}
          onClose={closeOverlay}
          onConfirm={() => notBuilt('Saving a course')}
        />
      ) : null}
      {state === 'new-category' ? (
        <TitleDrawer
          title="New category"
          confirmLabel="Create category"
          noun="category"
          onClose={closeOverlay}
          onConfirm={() => notBuilt('Creating a category')}
        />
      ) : null}
      {state === 'publish' ? (
        <ConfirmDialog
          title="Publish this course?"
          confirm={{ label: 'Publish course', onSelect: () => notBuilt('Publishing a course') }}
          onCancel={closeOverlay}
        >
          “{course.title.en}” goes into the next pack you build. Learners see it once that pack
          reaches them. You can hide it again at any time.
        </ConfirmDialog>
      ) : null}
      {state === 'hide' ? (
        <ConfirmDialog
          title="Hide this course?"
          confirm={{ label: 'Hide course', onSelect: () => notBuilt('Hiding a course') }}
          onCancel={closeOverlay}
        >
          “{course.title.en}” and its {plural(lessons.length, 'lesson', 'lessons')} stay here but
          are left out of the next pack. You can publish it again later.
        </ConfirmDialog>
      ) : null}
    </Screen>
  );
}

export function Category() {
  const { id } = usePreview();
  const found = categoryById(id) ?? categoryById('greetings')!;
  return <CategoryBody key={found.category.id} {...found} />;
}

function CategoryBody({ course, category }: { course: CourseFixture; category: CategoryFixture }) {
  const { state, setState, closeOverlay, language, notBuilt } = usePreview();
  const { items, move, live } = useOrder(
    category.lessons
      .map((lessonId) => lessonById(lessonId))
      .filter((lesson) => lesson !== undefined),
  );
  const empty = state === 'empty';

  return (
    <Screen
      section="content"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: 'Courses', to: 'courses' },
        { label: course.title.en, to: 'courses/course', id: course.id },
        { label: category.title.en },
      ]}
      title={category.title.en}
      meta={empty ? undefined : plural(items.length, 'lesson', 'lessons')}
      description={category.description.en}
      sidebar={courseSidebar(course, category.id)}
      actions={
        <>
          <EditButton
            doing="Deleting a category"
            variant="danger"
            onClick={() => setState('delete')}
          >
            Delete
          </EditButton>
          <EditButton
            doing="Editing a category"
            variant="secondary"
            onClick={() => setState('edit')}
          >
            Edit details
          </EditButton>
          {empty ? null : (
            <EditButton doing="Creating a lesson" onClick={() => setState('new-lesson')}>
              New lesson
            </EditButton>
          )}
        </>
      }
      flush
    >
      {empty ? (
        <SyStateBlock
          state="first-run"
          heading="No lessons yet"
          description="A lesson teaches a few signs, then checks them with an exercise."
          action={{
            label: 'New lesson',
            onAction: () => setState('new-lesson'),
            tone: 'primary',
          }}
        />
      ) : (
        <Table label="Lessons, in teaching order">
          <thead>
            <tr>
              <Th className="w-1200">
                <span className="sr-only">Position</span>
              </Th>
              <Th>Title</Th>
              <Th className="w-28">State</Th>
              <Th className="w-48 @max-xl:hidden">Contents</Th>
              <Th className="w-24 @max-xl:hidden">Updated</Th>
              <Th className="w-28 @max-xl:hidden">Order</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((lesson, index) => (
              <Tr key={lesson.id}>
                <Td className="text-mono text-text-tertiary">{index + 1}</Td>
                <Td>
                  <PreviewLink
                    to="lesson"
                    id={lesson.id}
                    className={cn(LINK, HIT, 'flex items-center text-body-strong')}
                  >
                    <span className="truncate">{lesson.title.en}</span>
                  </PreviewLink>
                </Td>
                <Td>
                  <StateBadge state={lesson.state} />
                </Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">
                  {contentsOf(lesson)}
                </Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">{lesson.updated}</Td>
                <Td className="@max-xl:hidden">
                  <MoveButtons
                    name={lesson.title.en}
                    index={index}
                    count={items.length}
                    onMove={(step) => move(lesson.id, step, lesson.title.en)}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {live}

      {state === 'edit' || state === 'new-lesson' ? (
        <TitleDrawer
          key={state}
          title={state === 'edit' ? 'Edit category' : 'New lesson'}
          confirmLabel={state === 'edit' ? 'Save changes' : 'Create lesson'}
          noun={state === 'edit' ? 'category' : 'lesson'}
          initial={state === 'edit' ? category : undefined}
          onClose={closeOverlay}
          onConfirm={() => notBuilt(state === 'edit' ? 'Saving a category' : 'Creating a lesson')}
        />
      ) : null}
      {state === 'delete' ? (
        <ConfirmDialog
          variant="destructive"
          title="Delete this category?"
          confirm={{ label: 'Delete category', onSelect: () => notBuilt('Deleting a category') }}
          onCancel={closeOverlay}
        >
          This permanently deletes “{category.title.en}” and its{' '}
          {plural(category.lessons.length, 'lesson', 'lessons')}. Signs and assets stay. It can’t be
          undone.
        </ConfirmDialog>
      ) : null}
    </Screen>
  );
}
