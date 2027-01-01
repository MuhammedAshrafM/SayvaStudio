'use client';

import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import {
  SyButton,
  SyDialog,
  SyDrawer,
  SyField,
  SyStatusBadge,
  type SyButtonProps,
  type SyDialogProps,
  type SyDrawerProps,
  type SyMenuItem,
  type SyStatusBadgeTone,
} from '@sayva/design-system';
import type { EntityState, Text } from '../fixtures';
import { PreviewLink, usePreview, type Target } from '../preview-context';
import { cn } from './cn';
import { Icon, type IconName } from './icons';

/**
 * Presentation-only pieces the design system does not have yet. Each one is a
 * gap to decide on, not a new primitive: see README.md, “Component gaps”.
 */

/** The smallest box a control may have: 32px, or 44px on touch and below 900px. */
export const HIT =
  'min-h-[var(--hit-min)] pointer-coarse:min-h-[var(--hit-touch)] max-md:min-h-[var(--hit-touch)]';

export const EYEBROW = 'sy-mono text-label uppercase tracking-wide text-text-tertiary';

export const LINK =
  'text-accent-default underline-offset-4 hover:underline aria-[current=page]:text-text-primary';

/** `SyMenu` always opens from its start edge; at the end of a row it must not. */
export const MENU_AT_END = '[&>[role=menu]]:end-0';

/** A menu item, off with a stated reason when there is one. */
export function menuItem(
  item: Pick<SyMenuItem, 'id' | 'label' | 'onSelect' | 'tone'>,
  reason: string | null,
): SyMenuItem {
  return reason ? { ...item, disabled: true, disabledReason: reason } : item;
}

/* ---------------------------------------------------------------- Status */

const STATE_LOOK: Record<EntityState, { tone: SyStatusBadgeTone; glyph: string }> = {
  Draft: { tone: 'neutral', glyph: '○' },
  Active: { tone: 'success', glyph: '●' },
  Published: { tone: 'success', glyph: '●' },
  Hidden: { tone: 'warning', glyph: '◐' },
  Deprecated: { tone: 'warning', glyph: '⊘' },
  Archived: { tone: 'neutral', glyph: '▣' },
};

export function StateBadge({ state }: { state: EntityState }) {
  return <SyStatusBadge label={state} {...STATE_LOOK[state]} />;
}

export function SeverityBadge({ severity }: { severity: 'Error' | 'Warning' }) {
  return severity === 'Error' ? (
    <SyStatusBadge label="Error" tone="danger" glyph="✕" />
  ) : (
    <SyStatusBadge label="Warning" tone="warning" glyph="!" />
  );
}

/* --------------------------------------------------------------- Buttons */

type EditButtonProps = {
  /** “Creating a course”: completes the approved narrow-window sentence. */
  doing: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: SyButtonProps['size'];
  icon?: ReactNode;
  loading?: boolean;
  /** A reason that applies at any width, such as a blocked build. */
  blocked?: string;
  children: ReactNode;
};

/** A button that changes something, so it is off below 900px and says why. */
export function EditButton({ doing, blocked, ...rest }: EditButtonProps) {
  const { canEdit } = usePreview();
  if (!canEdit) {
    return (
      <SyButton
        {...rest}
        disabled
        disabledReason={`${doing} needs a window at least 900px wide.`}
      />
    );
  }
  if (blocked) return <SyButton {...rest} disabled disabledReason={blocked} />;
  return <SyButton {...rest} />;
}

/* --------------------------------------------------------------- Banners */

const BANNER = {
  danger: 'border-status-danger-border bg-status-danger-bg text-status-danger-fg',
  warning: 'border-status-warning-border bg-status-warning-bg text-status-warning-fg',
  success: 'border-status-success-border bg-status-success-bg text-status-success-fg',
  info: 'border-status-info-border bg-status-info-bg text-status-info-fg',
} as const;

const BANNER_ICON: Record<keyof typeof BANNER, IconName> = {
  danger: 'error',
  warning: 'warning',
  success: 'check',
  info: 'error',
};

export function Banner({
  tone,
  children,
  action,
}: {
  tone: keyof typeof BANNER;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-300 gap-y-100 rounded-sm border px-300 py-200',
        BANNER[tone],
      )}
    >
      <Icon name={BANNER_ICON[tone]} />
      <div className="min-w-0 flex-1 text-text-primary">{children}</div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------- Selection */

export function CheckRow({
  label,
  detail,
  checked,
  onChange,
  disabled,
  type = 'checkbox',
  name,
  hideLabel = false,
}: {
  label: ReactNode;
  detail?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  type?: 'checkbox' | 'radio';
  name?: string;
  hideLabel?: boolean;
}) {
  return (
    <label className={cn('flex items-center gap-200', HIT, disabled && 'text-text-tertiary')}>
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="size-[var(--icon-dense)] shrink-0 accent-accent-default"
      />
      <span className={cn('min-w-0 flex-1', hideLabel && 'sr-only')}>
        <span className="block break-words">{label}</span>
        {detail ? <span className="block text-caption text-text-tertiary">{detail}</span> : null}
      </span>
    </label>
  );
}

export function Segmented<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: { value: Value; label: string; icon?: IconName }[];
  onChange: (value: Value) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 divide-x divide-border-strong overflow-hidden rounded-sm border border-border-strong"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'inline-flex items-center gap-100 px-300 -outline-offset-2 focus-visible:-outline-offset-2',
            HIT,
            option.value === value
              ? 'bg-accent-subtle text-accent-default'
              : 'bg-surface-default text-text-secondary hover:bg-surface-subtle',
          )}
        >
          {option.icon ? <Icon name={option.icon} /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A labelled filter in the drawn chip shape: muted name, strong value. */
export function FilterChip({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const active = value !== options[0]?.value;
  return (
    <label
      className={cn(
        'inline-flex shrink-0 items-center gap-100 rounded-sm border ps-300 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-default',
        HIT,
        active
          ? 'border-accent-border bg-accent-subtle'
          : 'border-border-strong bg-surface-default',
      )}
    >
      <span className="text-text-tertiary">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="self-stretch bg-transparent pe-200 text-body-strong outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SearchInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label
      className={cn(
        'flex w-full items-center gap-200 rounded-sm border border-border-strong bg-surface-default px-300 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-default md:w-54',
        HIT,
      )}
    >
      <Icon name="search" className="text-icon-subtle" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 bg-transparent outline-none placeholder:text-text-tertiary"
      />
    </label>
  );
}

/* ---------------------------------------------------------------- Panels */

/** A bordered region with a heading row, as drawn for “Reference media”. */
export function Panel({
  title,
  note,
  noteTone = 'muted',
  actions,
  flush = false,
  children,
}: {
  title: string;
  note?: ReactNode;
  noteTone?: 'muted' | 'danger';
  actions?: ReactNode;
  /** For lists and tables that bring their own row padding. */
  flush?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border border-border-default bg-surface-default">
      <header className="flex min-h-[var(--row-relaxed)] flex-wrap items-center gap-x-200 gap-y-100 border-b border-border-default bg-surface-subtle px-300 py-100">
        <h2 id={id} className="text-body-strong">
          {title}
        </h2>
        {note ? (
          <span
            className={cn(
              'text-mono',
              noteTone === 'danger' ? 'text-status-danger-fg' : 'text-text-tertiary',
            )}
          >
            {note}
          </span>
        ) : null}
        {actions ? (
          <span className="ms-auto flex flex-wrap items-center gap-200">{actions}</span>
        ) : null}
      </header>
      <div className={flush ? undefined : 'p-300'}>{children}</div>
    </section>
  );
}

/** Details-pane section: a band with a small heading, then its content. */
export function InspectorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-border-default">
      <h3 className={cn(EYEBROW, 'border-b border-border-default px-400 py-200')}>{title}</h3>
      <div className="flex flex-col gap-200 px-400 py-300">{children}</div>
    </section>
  );
}

export function Facts({ items }: { items: [term: string, value: ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-200">
      {items.map(([term, value]) => (
        <div key={term} className="flex gap-300">
          <dt className="w-20 shrink-0 text-text-tertiary">{term}</dt>
          <dd className="min-w-0 flex-1 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A link to one piece of content: small type label, then its name. */
export function EntityLink({
  type,
  name,
  to,
  ...target
}: { type: string; name: string; to: string } & Target) {
  return (
    <PreviewLink
      to={to}
      {...target}
      className={cn(
        'flex items-center gap-200 rounded-sm border border-border-default bg-surface-default px-200 hover:border-border-strong',
        HIT,
      )}
    >
      <span className={cn(EYEBROW, 'shrink-0')}>{type}</span>
      <span className="min-w-0 truncate">{name}</span>
    </PreviewLink>
  );
}

/** Progress of a long step. `value` is a share from 0 to 1. */
export function Progress({ label, value }: { label: string; value: number }) {
  const percent = Math.round(value * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-200 w-full overflow-hidden rounded-full bg-viz-track"
    >
      <div className="h-full bg-viz-fill-default" style={{ inlineSize: `${percent}%` }} />
    </div>
  );
}

export type StepState = 'done' | 'current' | 'waiting' | 'failed';

export function StepList({
  steps,
  doneText = 'Done',
}: {
  steps: { label: string; state: StepState }[];
  doneText?: string;
}) {
  const look: Record<StepState, { icon: ReactNode; text: string; className: string }> = {
    done: { icon: <Icon name="check" />, text: doneText, className: 'text-status-success-fg' },
    current: {
      icon: <span className="size-200 animate-pulse rounded-full bg-accent-default" />,
      text: 'In progress',
      className: 'text-accent-default',
    },
    waiting: {
      icon: <span className="size-200 rounded-full border border-border-strong" />,
      text: 'Waiting',
      className: 'text-text-tertiary',
    },
    failed: { icon: <Icon name="close" />, text: 'Failed', className: 'text-status-danger-fg' },
  };
  return (
    <ol className="divide-y divide-border-default">
      {steps.map((step) => (
        <li
          key={step.label}
          className="flex min-h-[var(--row-relaxed)] items-center gap-300 px-300"
        >
          <span
            className={cn(
              'flex size-[var(--icon-dense)] items-center justify-center',
              look[step.state].className,
            )}
          >
            {look[step.state].icon}
          </span>
          <span className={step.state === 'waiting' ? 'text-text-tertiary' : undefined}>
            {step.label}
          </span>
          <span className={cn('ms-auto text-mono', look[step.state].className)}>
            {look[step.state].text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/* --------------------------------------------------------------- Loading */

/** Placeholder rows in the shape of the list they stand for. */
export function LoadingRows({ label, rows = 7 }: { label: string; rows?: number }) {
  const widths = ['w-2/5', 'w-1/3', 'w-1/2', 'w-1/4'];
  return (
    <div role="status" aria-label={label} className="divide-y divide-border-default">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex min-h-[var(--row-relaxed)] animate-pulse items-center gap-400 px-400"
        >
          <span
            className={cn('h-300 rounded-xs bg-control-disabled-bg', widths[index % widths.length])}
          />
          <span className="ms-auto h-300 w-16 rounded-xs bg-surface-canvas" />
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- Forms */

/**
 * A field below 900px: its value to read, not a control that refuses to work.
 * The page header says once why editing is off.
 */
function ReadValue({ label, value, rtl }: { label: string; value: string; rtl?: boolean }) {
  return (
    <div className="flex flex-col gap-050 border-b border-border-default pb-200">
      <span className="text-caption text-text-tertiary">{label}</span>
      {value ? (
        <span dir={rtl ? 'rtl' : undefined} lang={rtl ? 'ar' : undefined} className="break-words">
          {value}
        </span>
      ) : (
        <span className="text-text-tertiary">Empty</span>
      )}
    </div>
  );
}

/**
 * One localized field, an input per locale. The base locale comes first and
 * is the only one that can be required. A gap elsewhere is a warning.
 */
export function LocalizedField({
  label,
  value,
  onChange,
  required,
  multiline,
  invalid,
  helper,
}: {
  label: string;
  value: Text;
  onChange: (value: Text) => void;
  required?: boolean;
  multiline?: boolean;
  invalid?: string;
  helper?: string;
}) {
  const { language, canEdit } = usePreview();
  const base = language.locales[0] ?? 'en-US';
  const hasArabic = language.locales.includes('ar-SA');
  const variant = multiline ? ('textarea' as const) : ('text' as const);
  if (!canEdit) {
    return (
      <>
        <ReadValue label={hasArabic ? `${label} — ${base}` : label} value={value.en} />
        {hasArabic ? <ReadValue label={`${label} — ar-SA`} value={value.ar ?? ''} rtl /> : null}
      </>
    );
  }
  return (
    <div className={cn('grid gap-300', hasArabic && 'md:grid-cols-2')}>
      <SyField
        label={hasArabic ? `${label} — ${base}` : label}
        variant={variant}
        value={value.en}
        onValueChange={(en) => onChange({ ...value, en })}
        required={required}
        invalid={invalid}
        helper={helper}
      />
      {hasArabic ? (
        // SyField takes neither a language nor a direction, so the control's
        // own direction is set by class. Recorded as a component gap.
        <SyField
          label={`${label} — ar-SA`}
          variant={variant}
          value={value.ar ?? ''}
          onValueChange={(ar) => onChange({ ...value, ar })}
          warning={value.ar || !value.en ? undefined : `Not translated. Learners will see ${base}.`}
          className="[direction:rtl]"
        />
      ) : null}
    </div>
  );
}

/** `SyField`, or its value alone below 900px. */
export function Input({
  label,
  value,
  onChange,
  variant = 'text',
  required,
  invalid,
  helper,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  variant?: 'text' | 'mono' | 'number' | 'textarea';
  required?: boolean;
  invalid?: string;
  helper?: ReactNode;
}) {
  const { canEdit } = usePreview();
  if (!canEdit) return <ReadValue label={label} value={value} />;
  return (
    <SyField
      label={label}
      variant={variant}
      value={value}
      onValueChange={onChange}
      required={required}
      invalid={invalid}
      helper={helper}
    />
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
  helper,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  helper?: string;
}) {
  const { canEdit } = usePreview();
  if (!canEdit) {
    return (
      <ReadValue
        label={label}
        value={options.find((option) => option.value === value)?.label ?? value}
      />
    );
  }
  return (
    <SyField
      label={label}
      variant="select"
      value={value}
      options={options}
      onValueChange={onChange}
      helper={helper}
    />
  );
}

/* -------------------------------------------------------------- Overlays */

/** `SyDrawer` with a width. The primitive has none, and none was drawn. */
export function FormDrawer({
  confirmLabel,
  onConfirm,
  submitting,
  wide = false,
  children,
  ...rest
}: Omit<SyDrawerProps, 'open' | 'footer' | 'className' | 'dirty' | 'onRequestDiscard'> & {
  confirmLabel?: string;
  onConfirm?: () => void;
  submitting?: boolean;
  wide?: boolean;
}) {
  return (
    <SyDrawer
      {...rest}
      open
      onSubmit={onConfirm}
      className={cn('w-full min-w-0 gap-400 p-600', wide ? 'max-w-xl' : 'max-w-md')}
      footer={
        <>
          <SyButton variant="secondary" onClick={rest.onClose}>
            {confirmLabel ? 'Cancel' : 'Close'}
          </SyButton>
          {confirmLabel ? (
            <SyButton loading={submitting} onClick={onConfirm}>
              {confirmLabel}
            </SyButton>
          ) : null}
        </>
      }
    >
      {/* The small inset keeps focus rings clear of the scrolling edge. */}
      <div className="flex flex-col gap-400 p-100">{children}</div>
    </SyDrawer>
  );
}

/** `SyDialog` with a width, over a scrim. The primitive has neither. */
export function ConfirmDialog(props: Omit<SyDialogProps, 'open' | 'className'>) {
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-10 bg-text-primary/25" />
      <SyDialog
        {...props}
        open
        className="w-full max-w-md min-w-0 p-600 break-words max-md:max-w-none"
      />
    </>
  );
}

/* ---------------------------------------------------------------- Tables */

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <table aria-label={label} className="w-full table-fixed border-collapse text-start">
      {children}
    </table>
  );
}

export function Th({ className, children, ...rest }: ComponentPropsWithRef<'th'>) {
  return (
    <th
      scope="col"
      {...rest}
      className={cn(
        EYEBROW,
        'h-[var(--row-default)] border-b border-border-default bg-surface-subtle px-200 text-start first:ps-400 last:pe-400',
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({ className, children, ...rest }: ComponentPropsWithRef<'td'>) {
  return (
    <td {...rest} className={cn('px-200 first:ps-400 last:pe-400', className)}>
      {children}
    </td>
  );
}

/**
 * A row that can be the current one. Pointing at it or moving keyboard focus
 * into it selects it, so the details pane follows either way.
 */
export function Tr({
  selected,
  dense = false,
  onSelect,
  children,
}: {
  selected?: boolean;
  /** The drawn 32px row, for long lists. */
  dense?: boolean;
  onSelect?: () => void;
  children: ReactNode;
}) {
  return (
    // The row is a pointer shortcut. Its link and menu are the real controls,
    // and focusing either one selects the row.
    <tr
      onClick={onSelect}
      onFocus={onSelect}
      className={cn(
        'border-b border-border-default max-md:h-1200',
        dense ? 'h-[var(--row-default)]' : 'h-[var(--row-relaxed)]',
        selected ? 'bg-surface-selected' : 'hover:bg-surface-subtle',
      )}
    >
      {children}
    </tr>
  );
}
