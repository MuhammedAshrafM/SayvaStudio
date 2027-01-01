'use client';

import { useState } from 'react';
import { SyButton, SyMenu, SyStateBlock } from '@sayva/design-system';
import {
  assetById,
  lessonById,
  placeOfLesson,
  signById,
  TRACE_ID,
  type Block,
  type LessonFixture,
  type Text,
} from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { AssetThumb } from '../ui/art';
import { cn } from '../ui/cn';
import { Icon, type IconName } from '../ui/icons';
import { MoveButtons, newId, useOrder } from '../ui/order';
import {
  Banner,
  ConfirmDialog,
  EditButton,
  EYEBROW,
  Facts,
  HIT,
  InspectorSection,
  LINK,
  LoadingRows,
  LocalizedField,
  MENU_AT_END,
  Segmented,
  StateBadge,
} from '../ui/parts';
import { AssetPicker, SignPicker } from '../ui/pickers';
import { Screen } from '../ui/shell';
import { courseSidebar } from '../ui/sidebars';
import { AudioPlayer } from './assets';

const BLOCK_ICON: Record<Block['kind'], IconName> = {
  Tip: 'tip',
  Media: 'image',
  Vocabulary: 'signs',
  Exercise: 'exercise',
};

const BLOCK_HELP: Record<Block['kind'], string> = {
  Tip: 'Short advice in words',
  Media: 'One image or audio file',
  Vocabulary: 'The signs this lesson teaches',
  Exercise: 'Questions that check them',
};

/** Why a block would stop the lesson from being published, if it would. */
function problemIn(block: Block): string | null {
  switch (block.kind) {
    case 'Tip':
      return block.text.en.trim() ? null : 'Write the tip.';
    case 'Media':
      return assetById(block.asset) ? null : 'This asset is no longer in the library.';
    case 'Vocabulary': {
      if (block.signs.length === 0) return 'Choose at least one sign.';
      const inactive = block.signs
        .map((id) => signById(id))
        .find((sign) => sign && sign.state !== 'Active');
      return inactive ? `“${inactive.name.en}” isn’t active yet.` : null;
    }
    case 'Exercise':
      return block.questions.length > 0 ? null : 'Add at least one question.';
  }
}

function summaryOf(block: Block): string {
  switch (block.kind) {
    case 'Tip':
      return block.text.en || 'Empty';
    case 'Media':
      return assetById(block.asset)?.file ?? 'Missing asset';
    case 'Vocabulary':
      return block.signs.map((id) => signById(id)?.name.en).join(', ') || 'No signs';
    case 'Exercise':
      return `${block.questions.length} ${block.questions.length === 1 ? 'question' : 'questions'}`;
  }
}

export function LessonEditor() {
  const { state, id } = usePreview();
  // These states need a draft they can be true of.
  const byState = {
    empty: 'my-name',
    publish: 'how-are-you',
    'publish-blocked': 'saying-sorry',
  }[state];
  const lesson = lessonById(byState ?? id) ?? lessonById('saying-hello')!;
  return <LessonBody key={lesson.id} lesson={lesson} />;
}

function LessonBody({ lesson }: { lesson: LessonFixture }) {
  const { state, setState, closeOverlay, go, notBuilt, canEdit } = usePreview();
  const { course, category } = placeOfLesson(lesson.id)!;
  const { items, setItems, move, live } = useOrder<Block>(lesson.blocks);
  const [title, setTitle] = useState(lesson.title);
  const [description, setDescription] = useState(lesson.description);
  const [selectedId, setSelectedId] = useState<string | null>(lesson.blocks[0]?.id ?? null);

  const untouched = items === lesson.blocks;
  const blocks = state === 'empty' && untouched ? [] : items;
  const problems = blocks.flatMap((block, index) => {
    const problem = problemIn(block);
    return problem ? [{ id: block.id, index, problem }] : [];
  });
  const hasExercise = blocks.some((block) => block.kind === 'Exercise');
  const chosen = blocks.find((block) => block.id === selectedId) ?? null;
  // Opened from the state list, a picker still needs the block it belongs to.
  const pickerFor = { 'asset-picker': 'Media', 'sign-picker': 'Vocabulary' }[state];
  const selected =
    pickerFor && chosen?.kind !== pickerFor
      ? (blocks.find((block) => block.kind === pickerFor) ?? null)
      : chosen;
  const crumbs = [
    { label: 'Courses', to: 'courses' },
    { label: course.title.en, to: 'courses/course', id: course.id },
    { label: category.title.en, to: 'courses/category', id: category.id },
    { label: lesson.title.en },
  ];
  const sidebar = courseSidebar(course, lesson.id);

  if (state === 'loading' || state === 'error') {
    return (
      <Screen section="content" crumbs={crumbs} title={lesson.title.en} sidebar={sidebar} flush>
        {state === 'loading' ? (
          <LoadingRows label="Loading the lesson" />
        ) : (
          <SyStateBlock
            state="error"
            heading="Can't read this lesson"
            description="Studio couldn't read this project's file."
            traceId={TRACE_ID}
            action={{ label: 'Retry', onAction: () => setState('default') }}
          />
        )}
      </Screen>
    );
  }

  const update = (next: Block) =>
    setItems(items.map((block) => (block.id === next.id ? next : block)));

  function add(kind: Block['kind']) {
    const id = newId();
    const block: Block =
      kind === 'Tip'
        ? { id, kind, text: { en: '' } }
        : kind === 'Media'
          ? { id, kind, asset: 'peace-greeting' }
          : kind === 'Vocabulary'
            ? { id, kind, signs: [] }
            : { id, kind, passingScore: null, shuffle: false, questions: [] };
    setItems([...blocks, block]);
    setSelectedId(id);
  }

  function remove(id: string) {
    const index = items.findIndex((block) => block.id === id);
    const next = items.filter((block) => block.id !== id);
    setItems(next);
    setSelectedId(next[Math.min(index, next.length - 1)]?.id ?? null);
  }

  const openQuestions = () => go('lesson/quiz', { id: lesson.id });

  return (
    <Screen
      section="content"
      crumbs={crumbs}
      title={lesson.title.en}
      badge={<StateBadge state={lesson.state} />}
      meta={`${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'}`}
      sidebar={sidebar}
      actions={
        <>
          <SyButton variant="secondary" onClick={() => go('lesson/preview', { id: lesson.id })}>
            Preview
          </SyButton>
          {lesson.state === 'Published' ? null : (
            <EditButton
              doing="Publishing a lesson"
              variant="secondary"
              onClick={() =>
                setState(problems.length > 0 || !hasExercise ? 'publish-blocked' : 'publish')
              }
            >
              Publish
            </EditButton>
          )}
          <EditButton
            doing="Saving changes"
            blocked={title.en.trim() ? undefined : 'Give the lesson a title first.'}
            onClick={() => notBuilt('Saving a lesson')}
          >
            Save changes
          </EditButton>
        </>
      }
      inspector={{
        title: selected ? `${selected.kind} block` : 'This lesson',
        body: selected ? (
          <BlockSummary block={selected} problem={problemIn(selected)} />
        ) : (
          <InspectorSection title="Blocks">
            <p className="text-text-secondary">Choose a block to see its details.</p>
          </InspectorSection>
        ),
      }}
    >
      <div className="flex max-w-4xl flex-col gap-400">
        {state === 'publish-blocked' ? (
          <Banner tone="danger">
            <p className="text-body-strong">This lesson can’t be published yet.</p>
            <ul className="list-disc ps-400">
              {problems.map((problem) => (
                <li key={problem.id}>
                  Block {problem.index + 1}: {problem.problem}
                </li>
              ))}
              {hasExercise ? null : <li>Add an exercise with at least one question.</li>}
            </ul>
          </Banner>
        ) : problems.length > 0 && lesson.state === 'Published' ? (
          <Banner tone="danger">
            {problems.length === 1
              ? 'One block stops the next pack from being built.'
              : `${problems.length} blocks stop the next pack from being built.`}
          </Banner>
        ) : null}

        <LocalizedField
          label="Title"
          required
          value={title}
          onChange={setTitle}
          invalid={title.en.trim() ? undefined : 'Give the lesson a title.'}
        />
        <LocalizedField label="Description" value={description} onChange={setDescription} />

        <section aria-label="Lesson blocks" className="flex flex-col gap-300">
          <h2 className="text-heading-sm">Blocks</h2>
          {blocks.length === 0 ? (
            <div className="border border-dashed border-border-strong">
              <SyStateBlock
                state="first-run"
                size="panel"
                headingLevel={3}
                heading="No blocks yet"
                description="Lessons are built from four kinds of block. Most start with a tip or a picture, teach a few signs, then end with an exercise."
              />
            </div>
          ) : (
            <ol className="flex flex-col gap-200">
              {blocks.map((block, index) => (
                <li key={block.id}>
                  <BlockCard
                    block={block}
                    index={index}
                    count={blocks.length}
                    selected={block.id === selected?.id}
                    problem={problemIn(block)}
                    onSelect={() => setSelectedId(block.id)}
                    onMove={(step) => move(block.id, step, `${block.kind} block`)}
                    onRemove={() => remove(block.id)}
                    onChange={update}
                    onPickAsset={() => setState('asset-picker')}
                    onPickSigns={() => setState('sign-picker')}
                    onOpenQuestions={openQuestions}
                  />
                </li>
              ))}
            </ol>
          )}
          {canEdit ? (
            <div
              role="group"
              aria-label="Add a block"
              className="grid grid-cols-2 gap-200 lg:grid-cols-4"
            >
              {(['Tip', 'Media', 'Vocabulary', 'Exercise'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => add(kind)}
                  className="flex items-start gap-200 rounded-sm border border-dashed border-border-strong p-300 text-start hover:border-accent-default hover:bg-accent-subtle"
                >
                  <Icon name={BLOCK_ICON[kind]} className="mt-050 text-accent-default" />
                  <span>
                    <span className="block text-body-strong">Add {kind.toLowerCase()}</span>
                    <span className="block text-caption text-text-tertiary">
                      {BLOCK_HELP[kind]}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      </div>
      {live}

      {state === 'asset-picker' ? (
        <AssetPicker
          initial={selected?.kind === 'Media' ? selected.asset : null}
          onClose={closeOverlay}
          onChoose={(asset) => {
            if (selected?.kind === 'Media') {
              update({ ...selected, asset });
              setSelectedId(selected.id);
            }
            closeOverlay();
          }}
        />
      ) : null}
      {state === 'sign-picker' ? (
        <SignPicker
          initial={selected?.kind === 'Vocabulary' ? selected.signs : []}
          onClose={closeOverlay}
          onChoose={(signs) => {
            if (selected?.kind === 'Vocabulary') {
              update({ ...selected, signs });
              setSelectedId(selected.id);
            }
            closeOverlay();
          }}
        />
      ) : null}
      {state === 'publish' ? (
        <ConfirmDialog
          title="Publish this lesson?"
          confirm={{ label: 'Publish lesson', onSelect: () => notBuilt('Publishing a lesson') }}
          onCancel={closeOverlay}
        >
          “{lesson.title.en}” goes into the next pack you build, as long as its course is published
          too.
        </ConfirmDialog>
      ) : null}
    </Screen>
  );
}

function BlockCard({
  block,
  index,
  count,
  selected,
  problem,
  onSelect,
  onMove,
  onRemove,
  onChange,
  onPickAsset,
  onPickSigns,
  onOpenQuestions,
}: {
  block: Block;
  index: number;
  count: number;
  selected: boolean;
  problem: string | null;
  onSelect: () => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  onChange: (block: Block) => void;
  onPickAsset: () => void;
  onPickSigns: () => void;
  onOpenQuestions: () => void;
}) {
  const { canEdit } = usePreview();
  const name = `block ${index + 1}, ${block.kind}`;
  return (
    <article
      aria-label={name}
      className={cn(
        'border bg-surface-default',
        selected
          ? 'border-accent-default outline-1 outline-accent-default'
          : 'border-border-default',
      )}
    >
      <header
        className={cn(
          'flex items-center gap-200 pe-200',
          selected ? 'border-b border-border-default bg-accent-subtle' : 'bg-surface-default',
        )}
      >
        <button
          type="button"
          aria-expanded={selected}
          onClick={onSelect}
          className="flex min-h-[var(--row-relaxed)] min-w-0 flex-1 items-center gap-300 px-300 text-start -outline-offset-2 max-md:min-h-[var(--hit-touch)]"
        >
          <span className="w-300 text-mono text-text-tertiary">{index + 1}</span>
          <Icon name={BLOCK_ICON[block.kind]} className="text-accent-default" />
          <span className="w-20 shrink-0 text-body-strong">{block.kind}</span>
          <span className="min-w-0 truncate text-text-secondary">
            {selected ? '' : summaryOf(block)}
          </span>
        </button>
        {problem ? (
          <span className="flex shrink-0 items-center gap-100 text-status-danger-fg">
            <Icon name="error" />
            <span className="max-lg:sr-only">{problem}</span>
          </span>
        ) : null}
        <MoveButtons name={name} index={index} count={count} onMove={onMove} />
        {canEdit ? (
          <SyMenu
            triggerLabel={`Actions for ${name}`}
            triggerIcon={<Icon name="more" />}
            className={MENU_AT_END}
            groups={[
              {
                id: 'block',
                items: [
                  {
                    id: 'remove',
                    label: 'Remove from lesson',
                    tone: 'destructive',
                    onSelect: onRemove,
                  },
                ],
              },
            ]}
          />
        ) : null}
      </header>
      {selected ? (
        <div className="flex flex-col gap-400 p-400">
          <BlockEditor
            block={block}
            onChange={onChange}
            onPickAsset={onPickAsset}
            onPickSigns={onPickSigns}
            onOpenQuestions={onOpenQuestions}
          />
        </div>
      ) : null}
    </article>
  );
}

const cleared = (text: Text): Text | undefined => (text.en || text.ar ? text : undefined);

function BlockEditor({
  block,
  onChange,
  onPickAsset,
  onPickSigns,
  onOpenQuestions,
}: {
  block: Block;
  onChange: (block: Block) => void;
  onPickAsset: () => void;
  onPickSigns: () => void;
  onOpenQuestions: () => void;
}) {
  switch (block.kind) {
    case 'Tip':
      return (
        <LocalizedField
          label="Tip"
          multiline
          required
          value={block.text}
          onChange={(text) => onChange({ ...block, text })}
        />
      );
    case 'Media': {
      const asset = assetById(block.asset);
      return (
        <>
          <div className="flex flex-wrap items-start gap-400">
            {asset?.type === 'Audio' ? (
              <div className="min-w-0 flex-1 basis-64">
                <AudioPlayer asset={asset} />
              </div>
            ) : (
              <AssetThumb asset={asset} className="h-40 w-54 shrink-0" />
            )}
            <div className="flex min-w-0 flex-col items-start gap-200">
              <p className={asset ? 'text-body-strong break-all' : 'text-status-danger-fg'}>
                {asset ? asset.file : 'This asset is no longer in the library.'}
              </p>
              {asset ? <p className="text-text-secondary">{asset.alt}</p> : null}
              <EditButton doing="Choosing an asset" variant="secondary" onClick={onPickAsset}>
                {asset ? 'Change asset' : 'Choose another asset'}
              </EditButton>
            </div>
          </div>
          <LocalizedField
            label="Caption"
            value={block.caption ?? { en: '' }}
            onChange={(caption) => onChange({ ...block, caption: cleared(caption) })}
          />
        </>
      );
    }
    case 'Vocabulary':
      return (
        <>
          <div className="flex flex-col items-start gap-200">
            <ul className="w-full divide-y divide-border-default border border-border-default empty:hidden">
              {block.signs.map((id) => {
                const sign = signById(id);
                if (!sign) return null;
                return (
                  <li key={id} className="flex items-center gap-300 px-300 py-200">
                    <AssetThumb
                      asset={sign.asset ? assetById(sign.asset) : undefined}
                      className={cn(
                        'h-600 w-800 shrink-0 rounded-xs',
                        !sign.asset && 'invisible max-md:hidden',
                      )}
                    />
                    <PreviewLink
                      to="vocabulary/sign"
                      id={id}
                      className={cn(LINK, HIT, 'flex min-w-0 flex-1 items-center')}
                    >
                      {sign.name.en}
                    </PreviewLink>
                    <span className="truncate text-mono text-text-tertiary max-md:hidden">
                      {sign.label}
                    </span>
                    {sign.state === 'Active' ? null : <StateBadge state={sign.state} />}
                  </li>
                );
              })}
            </ul>
            <EditButton doing="Choosing signs" variant="secondary" onClick={onPickSigns}>
              Choose signs
            </EditButton>
          </div>
          <LocalizedField
            label="Note"
            value={block.note ?? { en: '' }}
            onChange={(note) => onChange({ ...block, note: cleared(note) })}
          />
        </>
      );
    case 'Exercise':
      return (
        <div className="flex flex-col items-start gap-300">
          {block.questions.length > 0 ? (
            <ol className="w-full divide-y divide-border-default border border-border-default">
              {block.questions.map((question, index) => (
                <li key={question.id} className="flex items-center gap-300 px-300 py-200">
                  <span className="text-mono text-text-tertiary">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{question.prompt.en}</span>
                  <span className={cn(EYEBROW, 'shrink-0 max-md:hidden')}>{question.kind}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-text-secondary">
              No questions yet. A published lesson needs at least one.
            </p>
          )}
          <SyButton variant="secondary" onClick={onOpenQuestions}>
            {block.questions.length > 0 ? 'Edit questions' : 'Add questions'}
          </SyButton>
        </div>
      );
  }
}

function BlockSummary({ block, problem }: { block: Block; problem: string | null }) {
  const facts: [string, string][] =
    block.kind === 'Exercise'
      ? [
          ['Questions', String(block.questions.length)],
          ['Pass mark', block.passingScore === null ? 'None' : `${block.passingScore}%`],
          ['Shuffle', block.shuffle ? 'On' : 'Off'],
        ]
      : block.kind === 'Vocabulary'
        ? [['Signs', String(block.signs.length)]]
        : block.kind === 'Media'
          ? [
              ['File', assetById(block.asset)?.file ?? 'Missing'],
              ['Type', assetById(block.asset)?.type ?? 'Unknown'],
            ]
          : [['Length', `${block.text.en.length} characters`]];
  const text =
    block.kind === 'Tip' ? block.text : block.kind === 'Media' ? block.caption : undefined;
  const note = block.kind === 'Vocabulary' ? block.note : text;
  return (
    <>
      <InspectorSection title="About this block">
        <p className="text-text-secondary">{BLOCK_HELP[block.kind]}.</p>
        <Facts items={facts} />
      </InspectorSection>
      <InspectorSection title="Checks">
        {problem ? (
          <p className="flex items-start gap-200 text-status-danger-fg">
            <Icon name="error" className="mt-050" />
            {problem}
          </p>
        ) : null}
        {note?.en && !note.ar ? (
          <p className="flex items-start gap-200 text-status-warning-fg">
            <Icon name="warning" className="mt-050" />
            Not translated into ar-SA.
          </p>
        ) : null}
        {!problem && !(note?.en && !note.ar) ? (
          <p className="text-text-secondary">Nothing to fix.</p>
        ) : null}
      </InspectorSection>
    </>
  );
}

/** `LocalizedText` as a learner gets it: their locale, or the base one. */
export function Localized({ text, locale }: { text: Text; locale: 'en-US' | 'ar-SA' }) {
  if (locale === 'ar-SA' && text.ar) {
    return (
      <span lang="ar" dir="rtl" className="block">
        {text.ar}
      </span>
    );
  }
  return (
    <span className="block">
      {text.en}
      {locale === 'ar-SA' ? (
        <span className="ms-200 text-mono text-status-warning-fg">shown in en-US</span>
      ) : null}
    </span>
  );
}

export function LessonPreview() {
  const { state, setState, id, language, go } = usePreview();
  const lesson = lessonById(id) ?? lessonById('saying-hello')!;
  const { course, category } = placeOfLesson(lesson.id)!;
  const locale = state === 'ar' ? 'ar-SA' : 'en-US';

  return (
    <Screen
      section="content"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: course.title.en, to: 'courses/course', id: course.id },
        { label: category.title.en, to: 'courses/category', id: category.id },
        { label: lesson.title.en, to: 'lesson', id: lesson.id },
        { label: 'Preview' },
      ]}
      title={`Preview: ${lesson.title.en}`}
      description="Content and order only. Sayva Mobile decides how a lesson looks."
      sidebar={courseSidebar(course, lesson.id)}
      actions={
        <>
          <Segmented
            label="Locale"
            value={locale}
            options={[
              { value: 'en-US', label: 'en-US' },
              { value: 'ar-SA', label: 'ar-SA' },
            ]}
            onChange={(next) => setState(next === 'ar-SA' ? 'ar' : 'default')}
          />
          <SyButton variant="secondary" onClick={() => go('lesson', { id: lesson.id })}>
            Back to editing
          </SyButton>
        </>
      }
    >
      <article className="mx-auto flex max-w-xl flex-col gap-600 border border-border-default bg-surface-default p-600">
        <header className="flex flex-col gap-100">
          <h2 className="text-heading-lg">
            <Localized text={lesson.title} locale={locale} />
          </h2>
          <div className="text-text-secondary">
            <Localized text={lesson.description} locale={locale} />
          </div>
        </header>
        {lesson.blocks.map((block) => {
          switch (block.kind) {
            case 'Tip':
              return (
                <div
                  key={block.id}
                  className="flex gap-300 border-s-2 border-accent-default bg-accent-subtle p-400"
                >
                  <Icon name="tip" size="toolbar" className="text-accent-default" />
                  <div className="min-w-0 flex-1">
                    <Localized text={block.text} locale={locale} />
                  </div>
                </div>
              );
            case 'Media': {
              const asset = assetById(block.asset);
              return (
                <figure key={block.id} className="flex flex-col gap-200">
                  {asset?.type === 'Audio' ? (
                    <AudioPlayer asset={asset} />
                  ) : (
                    <AssetThumb asset={asset} className="h-64 w-full" />
                  )}
                  {block.caption ? (
                    <figcaption className="text-text-secondary">
                      <Localized text={block.caption} locale={locale} />
                    </figcaption>
                  ) : null}
                </figure>
              );
            }
            case 'Vocabulary':
              return (
                <div key={block.id} className="flex flex-col gap-300">
                  {block.note ? <Localized text={block.note} locale={locale} /> : null}
                  <ul className="divide-y divide-border-default border-y border-border-default">
                    {block.signs.map((signId) => {
                      const sign = signById(signId);
                      return sign ? (
                        <li key={signId} className="flex items-center gap-400 py-300">
                          {sign.asset ? (
                            <AssetThumb
                              asset={assetById(sign.asset)}
                              className="h-16 w-20 shrink-0"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1 text-heading-sm">
                            <Localized text={sign.name} locale={locale} />
                          </div>
                        </li>
                      ) : null;
                    })}
                  </ul>
                </div>
              );
            case 'Exercise':
              return (
                <div
                  key={block.id}
                  className="flex flex-wrap items-center gap-300 border border-border-default p-400"
                >
                  <Icon name="exercise" size="toolbar" className="text-accent-default" />
                  <p className="min-w-0 flex-1 text-body-strong">
                    {block.questions.length === 0
                      ? 'Exercise with no questions yet'
                      : `Exercise: ${block.questions.length} ${block.questions.length === 1 ? 'question' : 'questions'}`}
                  </p>
                  {block.questions.length > 0 ? (
                    <PreviewLink
                      to="lesson/quiz-preview"
                      id={lesson.id}
                      className={cn(LINK, HIT, 'inline-flex items-center')}
                    >
                      Preview questions
                    </PreviewLink>
                  ) : null}
                </div>
              );
          }
        })}
      </article>
    </Screen>
  );
}
