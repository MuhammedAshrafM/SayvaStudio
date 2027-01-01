'use client';

import { useState } from 'react';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import {
  assetById,
  lessonById,
  placeOfLesson,
  signById,
  type LessonFixture,
  type Question,
} from '../fixtures';
import { usePreview } from '../preview-context';
import { AssetThumb } from '../ui/art';
import { cn } from '../ui/cn';
import { Icon, type IconName } from '../ui/icons';
import { MoveButtons, newId, useOrder } from '../ui/order';
import { CheckRow, EditButton, HIT, Input, LocalizedField, Panel } from '../ui/parts';
import { AssetPicker, SignPicker } from '../ui/pickers';
import { Screen } from '../ui/shell';
import { courseSidebar } from '../ui/sidebars';
import { Localized } from './lesson';

const KINDS: { kind: Question['kind']; icon: IconName; help: string }[] = [
  { kind: 'Sign recognition', icon: 'signs', help: 'The learner performs a sign' },
  { kind: 'Multiple choice', icon: 'list', help: 'Pick one answer in words' },
  { kind: 'Image selection', icon: 'image', help: 'Pick one picture' },
];

/** The domain's rules for a question, and nothing beyond them. */
function problemsIn(question: Question): string[] {
  const problems = question.prompt.en.trim() ? [] : ['Write the prompt.'];
  if (question.kind === 'Sign recognition') {
    if (!question.sign) problems.push('Choose the sign to recognise.');
    return problems;
  }
  if (question.options.length < 2) problems.push('Add at least two options.');
  if (!question.options.some((option) => option.id === question.correct)) {
    problems.push('Mark one option as correct.');
  }
  if (
    question.kind === 'Multiple choice' &&
    question.options.some((option) => !option.text.en.trim())
  ) {
    problems.push('Give every option some text.');
  }
  return problems;
}

const UNFINISHED: Question = {
  id: 'unfinished',
  kind: 'Multiple choice',
  prompt: { en: '' },
  options: [{ id: 'a', text: { en: 'Good evening', ar: 'مساء الخير' } }],
  correct: null,
};

const exerciseOf = (lesson: LessonFixture) =>
  lesson.blocks.find((block) => block.kind === 'Exercise');

const useLesson = () => {
  const { id, state } = usePreview();
  // An empty quiz can only belong to a draft.
  const requested = lessonById(state === 'empty' ? 'how-are-you' : id);
  return requested && exerciseOf(requested) ? requested : lessonById('saying-hello')!;
};

export function QuizEditor() {
  const lesson = useLesson();
  return <QuizBody key={lesson.id} lesson={lesson} />;
}

const SELECTED_BY_STATE: Record<string, string> = {
  default: 'q1',
  choice: 'q2',
  image: 'q3',
  invalid: 'unfinished',
};

function QuizBody({ lesson }: { lesson: LessonFixture }) {
  const { state, language, go, notBuilt, canEdit } = usePreview();
  const { course, category } = placeOfLesson(lesson.id)!;
  const exercise = exerciseOf(lesson)!;
  const { items, setItems, move, live } = useOrder<Question>(exercise.questions);
  const [passMark, setPassMark] = useState(String(exercise.passingScore ?? ''));
  const [shuffle, setShuffle] = useState(exercise.shuffle);
  // The state picker chooses a question until the author does.
  const [chosen, setChosen] = useState<{ state: string; id: string } | null>(null);
  const [picking, setPicking] = useState<'sign' | 'asset' | null>(null);

  const questions =
    state === 'empty' && items === exercise.questions
      ? []
      : state === 'invalid' && !items.some((question) => question.id === UNFINISHED.id)
        ? [...items, UNFINISHED]
        : items;
  const wanted = chosen?.state === state ? chosen.id : SELECTED_BY_STATE[state];
  const selected = questions.find((question) => question.id === wanted) ?? questions[0] ?? null;
  const passInvalid =
    passMark !== '' && !(Number(passMark) >= 0 && Number(passMark) <= 100)
      ? 'Use a number from 0 to 100.'
      : undefined;
  const unfinished = questions.filter((question) => problemsIn(question).length > 0).length;

  const update = (next: Question) =>
    setItems(questions.map((question) => (question.id === next.id ? next : question)));

  function add(kind: Question['kind']) {
    const id = newId();
    const blank: Question =
      kind === 'Sign recognition'
        ? { id, kind, prompt: { en: '' }, sign: null }
        : kind === 'Multiple choice'
          ? {
              id,
              kind,
              prompt: { en: '' },
              options: [
                { id: 'a', text: { en: '' } },
                { id: 'b', text: { en: '' } },
              ],
              correct: null,
            }
          : { id, kind, prompt: { en: '' }, options: [], correct: null };
    setItems([...questions, blank]);
    setChosen({ state, id });
  }

  function remove(id: string) {
    const next = questions.filter((question) => question.id !== id);
    setItems(next);
    setChosen(next[0] ? { state, id: next[0].id } : null);
  }

  return (
    <Screen
      section="content"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: course.title.en, to: 'courses/course', id: course.id },
        { label: category.title.en, to: 'courses/category', id: category.id },
        { label: lesson.title.en, to: 'lesson', id: lesson.id },
        { label: 'Quiz' },
      ]}
      title={`Quiz: ${lesson.title.en}`}
      meta={`${questions.length} ${questions.length === 1 ? 'question' : 'questions'}`}
      sidebar={courseSidebar(course, lesson.id)}
      actions={
        <>
          {questions.length > 0 ? (
            <SyButton
              variant="secondary"
              onClick={() => go('lesson/quiz-preview', { id: lesson.id })}
            >
              Preview
            </SyButton>
          ) : null}
          <EditButton
            doing="Saving changes"
            blocked={
              unfinished > 0
                ? `Finish ${unfinished === 1 ? 'the question that needs' : `${unfinished} questions that need`} attention first.`
                : passInvalid
            }
            onClick={() => notBuilt('Saving a quiz')}
          >
            Save changes
          </EditButton>
        </>
      }
    >
      <div className="flex max-w-6xl flex-col gap-400">
        <Panel title="Quiz settings">
          <div className="grid gap-400 md:grid-cols-2">
            <Input
              label="Pass mark in percent"
              variant="number"
              value={passMark}
              onChange={setPassMark}
              invalid={passInvalid}
              helper="Leave empty for practice with no pass mark."
            />
            <div className="md:pt-400">
              <CheckRow
                label="Shuffle questions"
                detail="Learners get them in a different order each time."
                checked={shuffle}
                disabled={!canEdit}
                onChange={setShuffle}
              />
            </div>
          </div>
        </Panel>

        <div className="grid items-start gap-400 lg:grid-cols-[2fr_3fr]">
          <Panel title="Questions" note={String(questions.length)} flush>
            {questions.length === 0 ? (
              <SyStateBlock
                state="first-run"
                size="panel"
                headingLevel={3}
                heading="No questions yet"
                description="A published lesson needs at least one."
              />
            ) : (
              <ol className="divide-y divide-border-default">
                {questions.map((question, index) => {
                  const current = question.id === selected?.id;
                  const broken = problemsIn(question).length > 0;
                  return (
                    <li
                      key={question.id}
                      className={cn('flex items-center pe-200', current && 'bg-accent-subtle')}
                    >
                      <button
                        type="button"
                        aria-current={current ? 'true' : undefined}
                        onClick={() => setChosen({ state, id: question.id })}
                        className="flex min-w-0 flex-1 items-center gap-300 px-300 py-200 text-start -outline-offset-2"
                      >
                        <span className="text-mono text-text-tertiary">{index + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate', current && 'text-body-strong')}>
                            {question.prompt.en || 'No prompt yet'}
                          </span>
                          <span className="block text-caption text-text-tertiary">
                            {question.kind}
                          </span>
                        </span>
                        {broken ? (
                          <span className="text-status-danger-fg">
                            <Icon name="error" />
                            <span className="sr-only">Needs attention</span>
                          </span>
                        ) : null}
                      </button>
                      <MoveButtons
                        name={`question ${index + 1}`}
                        index={index}
                        count={questions.length}
                        onMove={(step) => move(question.id, step, `Question ${index + 1}`)}
                      />
                    </li>
                  );
                })}
              </ol>
            )}
            {canEdit ? (
              <div
                role="group"
                aria-label="Add a question"
                className="flex flex-col gap-100 border-t border-border-default p-200"
              >
                {KINDS.map((option) => (
                  <button
                    key={option.kind}
                    type="button"
                    onClick={() => add(option.kind)}
                    className={cn(
                      'flex items-center gap-200 rounded-sm px-200 text-start hover:bg-accent-subtle',
                      HIT,
                    )}
                  >
                    <Icon name="plus" className="text-accent-default" />
                    <span>Add {option.kind.toLowerCase()}</span>
                    <span className="ms-auto text-caption text-text-tertiary">{option.help}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </Panel>

          {selected ? (
            <QuestionEditor
              key={selected.id}
              question={selected}
              onChange={update}
              onRemove={() => remove(selected.id)}
              onPick={setPicking}
            />
          ) : null}
        </div>
      </div>
      {live}

      {picking === 'sign' && selected?.kind === 'Sign recognition' ? (
        <SignPicker
          title="Choose the sign to recognise"
          multiple={false}
          initial={selected.sign ? [selected.sign] : []}
          onClose={() => setPicking(null)}
          onChoose={([sign]) => {
            update({ ...selected, sign: sign ?? null });
            setPicking(null);
          }}
        />
      ) : null}
      {picking === 'asset' && selected?.kind === 'Image selection' ? (
        <AssetPicker
          title="Add a picture"
          type="Image"
          onClose={() => setPicking(null)}
          onChoose={(asset) => {
            update({
              ...selected,
              options: [...selected.options, { id: newId(), asset }],
            });
            setPicking(null);
          }}
        />
      ) : null}
    </Screen>
  );
}

function QuestionEditor({
  question,
  onChange,
  onRemove,
  onPick,
}: {
  question: Question;
  onChange: (question: Question) => void;
  onRemove: () => void;
  onPick: (what: 'sign' | 'asset') => void;
}) {
  const { canEdit } = usePreview();
  const problems = problemsIn(question);
  const sign = question.kind === 'Sign recognition' ? signById(question.sign) : undefined;

  return (
    <Panel
      title={question.kind}
      note={problems.length > 0 ? 'needs attention' : undefined}
      noteTone="danger"
      actions={
        <EditButton doing="Removing a question" variant="ghost" size="sm" onClick={onRemove}>
          Remove question
        </EditButton>
      }
    >
      <div className="flex flex-col gap-400">
        {problems.length > 0 ? (
          <ul className="flex flex-col gap-100 text-status-danger-fg">
            {problems.map((problem) => (
              <li key={problem} className="flex items-center gap-200">
                <Icon name="error" />
                {problem}
              </li>
            ))}
          </ul>
        ) : null}
        <LocalizedField
          label="Prompt"
          required
          value={question.prompt}
          onChange={(prompt) => onChange({ ...question, prompt })}
          invalid={question.prompt.en.trim() ? undefined : 'Write the prompt.'}
        />

        {question.kind === 'Sign recognition' ? (
          <div className="flex flex-col gap-200">
            <h3 className="text-caption">Sign to recognise</h3>
            <div className="flex flex-wrap items-center gap-300 border border-border-default p-300">
              {sign ? (
                <>
                  {sign.asset ? (
                    <AssetThumb asset={assetById(sign.asset)} className="h-16 w-20 shrink-0" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-body-strong">{sign.name.en}</p>
                    <p className="text-mono text-text-tertiary">{sign.label}</p>
                  </div>
                </>
              ) : (
                <p className="min-w-0 flex-1 text-text-secondary">No sign chosen.</p>
              )}
              <EditButton
                doing="Choosing a sign"
                variant="secondary"
                onClick={() => onPick('sign')}
              >
                {sign ? 'Change' : 'Choose sign'}
              </EditButton>
            </div>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-200">
            <legend className="mb-200 text-caption">Options. Mark the correct one.</legend>
            {question.kind === 'Multiple choice' ? (
              <>
                {question.options.map((option, index) => (
                  <div
                    key={option.id}
                    className={cn(
                      'flex items-start gap-300 border p-300',
                      option.id === question.correct
                        ? 'border-accent-border bg-accent-subtle'
                        : 'border-border-default',
                    )}
                  >
                    <CheckRow
                      type="radio"
                      name={`correct-${question.id}`}
                      hideLabel
                      label={`Option ${index + 1} is correct`}
                      checked={option.id === question.correct}
                      disabled={!canEdit}
                      onChange={() => onChange({ ...question, correct: option.id })}
                    />
                    <div className="min-w-0 flex-1">
                      <LocalizedField
                        label={`Option ${index + 1}`}
                        value={option.text}
                        onChange={(text) =>
                          onChange({
                            ...question,
                            options: question.options.map((other) =>
                              other.id === option.id ? { ...other, text } : other,
                            ),
                          })
                        }
                      />
                    </div>
                    {canEdit ? (
                      <SyButton
                        variant="icon-only"
                        icon={<Icon name="close" />}
                        label={`Remove option ${index + 1}`}
                        onClick={() =>
                          onChange({
                            ...question,
                            options: question.options.filter((other) => other.id !== option.id),
                          })
                        }
                      />
                    ) : null}
                  </div>
                ))}
                <span>
                  <EditButton
                    doing="Adding an option"
                    variant="secondary"
                    icon={<Icon name="plus" />}
                    onClick={() =>
                      onChange({
                        ...question,
                        options: [...question.options, { id: newId(), text: { en: '' } }],
                      })
                    }
                  >
                    Add option
                  </EditButton>
                </span>
              </>
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-300 md:grid-cols-3">
                  {question.options.map((option, index) => {
                    const asset = assetById(option.asset);
                    const correct = option.id === question.correct;
                    return (
                      <li
                        key={option.id}
                        className={cn(
                          'flex flex-col border',
                          correct ? 'border-accent-default' : 'border-border-default',
                        )}
                      >
                        <AssetThumb asset={asset} className="h-28 w-full" />
                        <div
                          className={cn(
                            'flex items-center gap-200 ps-200',
                            correct && 'bg-accent-subtle',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <CheckRow
                              type="radio"
                              name={`correct-${question.id}`}
                              label={correct ? 'Correct' : `Picture ${index + 1}`}
                              checked={correct}
                              disabled={!canEdit}
                              onChange={() => onChange({ ...question, correct: option.id })}
                            />
                          </div>
                          {canEdit ? (
                            <SyButton
                              variant="icon-only"
                              icon={<Icon name="close" />}
                              label={`Remove picture ${index + 1}, ${asset?.file ?? 'missing'}`}
                              onClick={() =>
                                onChange({
                                  ...question,
                                  options: question.options.filter(
                                    (other) => other.id !== option.id,
                                  ),
                                })
                              }
                            />
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <span>
                  <EditButton
                    doing="Adding a picture"
                    variant="secondary"
                    icon={<Icon name="plus" />}
                    onClick={() => onPick('asset')}
                  >
                    Add picture
                  </EditButton>
                </span>
              </>
            )}
          </fieldset>
        )}
      </div>
    </Panel>
  );
}

export function QuizPreview() {
  const { state, setState, language, go } = usePreview();
  const lesson = useLesson();
  const { course, category } = placeOfLesson(lesson.id)!;
  const { questions, passingScore } = exerciseOf(lesson)!;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const reveal = state === 'answers';
  const question = questions[index];

  return (
    <Screen
      section="content"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: category.title.en, to: 'courses/category', id: category.id },
        { label: lesson.title.en, to: 'lesson', id: lesson.id },
        { label: 'Quiz', to: 'lesson/quiz', id: lesson.id },
        { label: 'Preview' },
      ]}
      title={`Quiz preview: ${lesson.title.en}`}
      description="Questions and answers only. Sayva Mobile decides how a quiz looks and is scored."
      sidebar={courseSidebar(course, lesson.id)}
      actions={
        <>
          {questions.length > 0 ? (
            <SyButton
              variant="secondary"
              aria-pressed={reveal}
              onClick={() => setState(reveal ? 'default' : 'answers')}
            >
              {reveal ? 'Hide answers' : 'Show answers'}
            </SyButton>
          ) : null}
          <SyButton variant="secondary" onClick={() => go('lesson/quiz', { id: lesson.id })}>
            Back to editing
          </SyButton>
        </>
      }
    >
      {question ? (
        <article className="mx-auto flex max-w-xl flex-col gap-400 border border-border-default bg-surface-default p-600">
          <p className="text-mono text-text-tertiary">
            Question {index + 1} of {questions.length}
            {passingScore === null ? '' : ` · pass mark ${passingScore}%`}
          </p>
          <h2 className="text-heading-lg">
            <Localized text={question.prompt} locale="en-US" />
          </h2>
          <QuestionPreview
            question={question}
            answer={answers[question.id]}
            reveal={reveal}
            onAnswer={(answer) => setAnswers({ ...answers, [question.id]: answer })}
          />
          <div className="flex justify-between gap-200 border-t border-border-default pt-400">
            {index === 0 ? (
              <SyButton variant="secondary" disabled disabledReason="This is the first question.">
                Previous
              </SyButton>
            ) : (
              <SyButton variant="secondary" onClick={() => setIndex(index - 1)}>
                Previous
              </SyButton>
            )}
            {index === questions.length - 1 ? (
              <SyButton variant="secondary" disabled disabledReason="This is the last question.">
                Next
              </SyButton>
            ) : (
              <SyButton onClick={() => setIndex(index + 1)}>Next</SyButton>
            )}
          </div>
        </article>
      ) : (
        <SyStateBlock
          state="first-run"
          heading="No questions to preview"
          description="Add a question to this quiz first."
          action={{
            label: 'Add questions',
            onAction: () => go('lesson/quiz', { id: lesson.id }),
          }}
        />
      )}
    </Screen>
  );
}

function QuestionPreview({
  question,
  answer,
  reveal,
  onAnswer,
}: {
  question: Question;
  answer: string | undefined;
  reveal: boolean;
  onAnswer: (id: string) => void;
}) {
  if (question.kind === 'Sign recognition') {
    const sign = signById(question.sign);
    return (
      <div className="flex flex-col items-center gap-300 bg-surface-canvas px-400 py-800 text-center">
        <Icon name="signs" size="grid" className="text-icon-subtle" />
        <p>The learner signs to the camera here.</p>
        {reveal && sign ? (
          <p className="text-status-success-fg">
            Correct answer: {sign.name.en} ({sign.label})
          </p>
        ) : null}
      </div>
    );
  }
  const look = (id: string) =>
    reveal && id === question.correct
      ? 'border-status-success-fg bg-status-success-bg'
      : id === answer
        ? 'border-accent-default bg-accent-subtle'
        : 'border-border-strong hover:bg-surface-subtle';
  const correctMark = (id: string) =>
    reveal && id === question.correct ? (
      <span className="flex items-center gap-100 text-status-success-fg">
        <Icon name="check" />
        Correct
      </span>
    ) : null;

  if (question.kind === 'Multiple choice') {
    return (
      <div role="group" aria-label="Answers" className="flex flex-col gap-200">
        {question.options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === answer}
            onClick={() => onAnswer(option.id)}
            className={cn(
              'flex min-h-[var(--hit-touch)] items-center justify-between gap-300 rounded-sm border px-400 text-start',
              look(option.id),
            )}
          >
            {option.text.en}
            {correctMark(option.id)}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Answers" className="grid grid-cols-2 gap-300">
      {question.options.map((option) => {
        const asset = assetById(option.asset);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === answer}
            aria-label={asset?.alt ?? 'Missing picture'}
            onClick={() => onAnswer(option.id)}
            className={cn('flex flex-col rounded-sm border p-100', look(option.id))}
          >
            <AssetThumb asset={asset} className="h-36 w-full" />
            {reveal ? (
              <span className="flex min-h-600 items-center px-200">{correctMark(option.id)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
