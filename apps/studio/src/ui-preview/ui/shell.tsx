'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { SyButton, SyDrawer, SyMenu } from '@sayva/design-system';
import { ISSUES, LANGUAGES, PROJECT_NAME } from '../fixtures';
import { PreviewLink, usePreview, type Target } from '../preview-context';
import { cn } from './cn';
import { Icon, type IconName } from './icons';
import { EYEBROW, HIT, menuItem } from './parts';

export type Section = 'languages' | 'content' | 'assets' | 'validate' | 'packs' | 'transfer';

/**
 * Six destinations, all inside v1. The approved drawing has seven, of which
 * Data, Models, Health and Admin have nothing behind them in v1.
 */
const RAIL: {
  id: Section;
  label: string;
  icon: IconName;
  to: string;
  /** Needs a sign language to be about. */
  ofLanguage?: true;
}[] = [
  { id: 'languages', label: 'Languages', icon: 'languages', to: 'languages' },
  { id: 'content', label: 'Content', icon: 'content', to: 'language', ofLanguage: true },
  { id: 'assets', label: 'Assets', icon: 'assets', to: 'assets' },
  { id: 'validate', label: 'Validate', icon: 'validate', to: 'validation', ofLanguage: true },
  { id: 'packs', label: 'Packs', icon: 'packs', to: 'packs', ofLanguage: true },
  { id: 'transfer', label: 'Export', icon: 'transfer', to: 'export' },
];

export type Crumb = { label: string; to?: string } & Target;

export type Inspector = { title: string; body: ReactNode; footer?: ReactNode };

export type ScreenProps = {
  section: Section;
  crumbs: Crumb[];
  title: string;
  badge?: ReactNode;
  /** Short facts beside the title: counts, versions, last change. */
  meta?: string;
  description?: string;
  actions?: ReactNode;
  /** Filters or tabs that stay put while the content scrolls. */
  toolbar?: ReactNode;
  sidebar?: { label: string; content: ReactNode };
  inspector?: Inspector;
  footer?: ReactNode;
  /** Lists and tables draw their own edges and take no page padding. */
  flush?: boolean;
  children: ReactNode;
};

/**
 * The product frame: scope bar, rail, sidebar, content and details pane.
 *
 * Below 1280px the sidebar moves behind a button. Below 900px the rail joins
 * it and the page scrolls as one. Where the details pane docks depends on the
 * rule chosen in the prototype bar.
 */
export function Screen(props: ScreenProps) {
  const { section, sidebar, inspector, footer, flush, toolbar, children } = props;
  const { isLarge, canEdit, inspectorDocks } = usePreview();
  const [navOpen, setNavOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const navTrigger = useRef<HTMLButtonElement>(null);
  const detailsTrigger = useRef<HTMLButtonElement>(null);
  const contentId = useId();

  const needsNavButton = !canEdit || (!isLarge && sidebar !== undefined);

  return (
    <div className="flex h-full flex-col">
      <a
        href={`#${contentId}`}
        className="absolute start-200 top-200 z-20 -translate-y-1200 rounded-sm bg-surface-default px-300 py-200 focus:translate-y-0"
      >
        Skip to content
      </a>

      <ScopeBar
        menuButton={
          needsNavButton ? (
            <SyButton
              ref={navTrigger}
              variant="icon-only"
              icon={<Icon name="menu" size="toolbar" />}
              label={canEdit ? `Show ${sidebar?.label ?? 'sidebar'}` : 'Show menu'}
              aria-expanded={navOpen}
              onClick={() => setNavOpen(true)}
            />
          ) : null
        }
      />

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Main"
          className="w-[var(--pane-rail)] shrink-0 border-e border-border-default bg-surface-subtle py-200 max-md:hidden"
        >
          <RailItems section={section} />
        </nav>

        {sidebar && isLarge ? (
          <nav
            aria-label={sidebar.label}
            className="w-54 shrink-0 overflow-y-auto border-e border-border-default py-300"
          >
            {sidebar.content}
          </nav>
        ) : null}

        <main
          id={contentId}
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col outline-none max-md:overflow-y-auto"
        >
          <PageHeader
            {...props}
            detailsButton={
              inspector && !inspectorDocks ? (
                <SyButton
                  ref={detailsTrigger}
                  variant="secondary"
                  icon={<Icon name="panel" />}
                  aria-expanded={detailsOpen}
                  onClick={() => setDetailsOpen(true)}
                >
                  Details
                </SyButton>
              ) : null
            }
          />
          {toolbar ? <div className="shrink-0 px-400 pb-300">{toolbar}</div> : null}
          <div
            className={cn(
              // A container, so tables drop columns by the room they have,
              // which depends on the docked panes and not only on the window.
              '@container flex-1 md:min-h-0 md:overflow-y-auto',
              flush ? 'border-t border-border-default' : 'p-400 pt-100',
            )}
          >
            {children}
          </div>
          {footer ? (
            <footer className="flex shrink-0 flex-wrap items-center gap-x-400 gap-y-200 border-t border-border-default bg-surface-default px-400 py-200">
              {footer}
            </footer>
          ) : null}
        </main>

        {inspector && inspectorDocks ? (
          <aside
            aria-label={inspector.title}
            className="flex w-73 shrink-0 flex-col border-s border-border-default bg-surface-subtle"
          >
            <h2 className="border-b border-border-default px-400 py-300 text-body-strong">
              {inspector.title}
            </h2>
            <div className="min-h-0 flex-1 overflow-y-auto">{inspector.body}</div>
            {inspector.footer ? (
              <div className="flex flex-wrap gap-200 border-t border-border-default px-400 py-300">
                {inspector.footer}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {navOpen && needsNavButton ? (
        <SyDrawer
          open
          onClose={() => setNavOpen(false)}
          title={canEdit ? (sidebar?.label ?? 'Menu') : 'Menu'}
          triggerRef={navTrigger}
          className="start-0 end-auto w-72 min-w-0 border-s-0 border-e"
          footer={
            <SyButton variant="secondary" onClick={() => setNavOpen(false)}>
              Close
            </SyButton>
          }
        >
          {canEdit ? null : (
            <nav aria-label="Main" className="border-b border-border-default pb-300">
              <RailItems section={section} wide />
            </nav>
          )}
          {sidebar ? (
            <nav aria-label={sidebar.label} className="-mx-200 pt-300">
              {sidebar.content}
            </nav>
          ) : null}
        </SyDrawer>
      ) : null}

      {inspector && !inspectorDocks && detailsOpen ? (
        <SyDrawer
          open
          onClose={() => setDetailsOpen(false)}
          title={inspector.title}
          triggerRef={detailsTrigger}
          className="w-full max-w-sm min-w-0"
          footer={
            <>
              {inspector.footer}
              <SyButton variant="secondary" onClick={() => setDetailsOpen(false)}>
                Close
              </SyButton>
            </>
          }
        >
          <div className="-mx-400 border-t border-border-default">{inspector.body}</div>
        </SyDrawer>
      ) : null}
    </div>
  );
}

function ScopeBar({ menuButton }: { menuButton: ReactNode }) {
  const { go, language, canEdit, hasContent, screen, state } = usePreview();
  const noLanguages = useNoLanguages();
  // States that show a clean or unbuilt language must not contradict it here.
  const settled =
    !hasContent ||
    state === 'empty' ||
    state === 'archived' ||
    ((screen.path === 'validation' || screen.path === 'packs') && state !== 'default');
  const errors = settled ? 0 : ISSUES.filter((issue) => issue.severity === 'Error').length;
  return (
    <header className="flex min-h-[var(--row-relaxed)] shrink-0 items-center gap-200 border-b border-border-default bg-surface-subtle px-300 py-100">
      {menuButton}
      <span
        aria-hidden="true"
        className="size-[var(--icon-toolbar)] shrink-0 rounded-xs bg-accent-default max-md:hidden"
      />
      <span className="flex min-w-0 items-center">
        <span className="truncate text-body-strong">{PROJECT_NAME}</span>
        <SyMenu
          triggerLabel="Project menu"
          triggerIcon={<Icon name="chevron-down" />}
          groups={[
            {
              id: 'project',
              label: 'This project',
              items: [
                { id: 'languages', label: 'Languages', onSelect: () => go('languages') },
                { id: 'export', label: 'Export project', onSelect: () => go('export') },
              ],
            },
            {
              id: 'all',
              items: [
                { id: 'projects', label: 'All projects', onSelect: () => go('projects') },
                menuItem(
                  { id: 'import', label: 'Import a project', onSelect: () => go('import') },
                  canEdit ? null : 'Importing needs a window at least 900px wide.',
                ),
              ],
            },
          ]}
        />
      </span>
      {noLanguages ? null : (
        <>
          <span aria-hidden="true" className="text-border-strong">
            /
          </span>
          <label className="min-w-0">
            <span className="sr-only">Sign language</span>
            <select
              value={language.id}
              onChange={(event) => go('language', { lang: event.target.value })}
              className={cn(
                'w-full truncate rounded-sm border border-border-strong bg-surface-default px-200 text-body-strong',
                HIT,
              )}
            >
              {LANGUAGES.filter(
                (candidate) => candidate.state !== 'Archived' || candidate.id === language.id,
              ).map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <span className="ms-auto shrink-0">
        {errors > 0 ? (
          <PreviewLink
            to="validation"
            className={cn(
              'inline-flex items-center gap-200 rounded-sm px-200 hover:bg-surface-canvas',
              HIT,
            )}
          >
            <span aria-hidden="true" className="size-200 rounded-full bg-status-danger-fg" />
            {errors} errors
          </PreviewLink>
        ) : null}
      </span>
    </header>
  );
}

/** A project that has no sign language yet has nothing to choose or build. */
function useNoLanguages(): boolean {
  const { screen, state } = usePreview();
  return screen.path === 'languages' && state === 'empty';
}

function RailItems({ section, wide = false }: { section: Section; wide?: boolean }) {
  const noLanguages = useNoLanguages();
  return (
    <ul className={cn('flex flex-col gap-100', wide ? '' : 'items-center')}>
      {RAIL.filter((item) => !(noLanguages && item.ofLanguage)).map((item) => {
        const current = item.id === section;
        return (
          <li key={item.id} className={wide ? 'w-full' : undefined}>
            <PreviewLink
              to={item.to}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'flex items-center rounded-sm hover:bg-surface-canvas',
                wide
                  ? cn('gap-300 px-200', HIT)
                  : 'h-1200 w-14 flex-col justify-center gap-050 text-label',
                current ? 'bg-accent-subtle text-accent-default' : 'text-text-secondary',
              )}
            >
              <Icon name={item.icon} size="toolbar" />
              {item.label}
            </PreviewLink>
          </li>
        );
      })}
    </ul>
  );
}

function PageHeader({
  crumbs,
  title,
  badge,
  meta,
  description,
  actions,
  detailsButton,
}: ScreenProps & { detailsButton: ReactNode }) {
  const { canEdit } = usePreview();
  return (
    <div className="flex shrink-0 flex-col gap-200 px-400 pt-200 pb-300">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center text-mono text-text-tertiary">
          {crumbs.map((crumb, index) => (
            <li
              key={`${crumb.label}-${index}`}
              // Narrow windows show one step back; the title already says where you are.
              className={cn(
                'flex min-w-0 items-center',
                index !== crumbs.length - 2 && 'max-md:hidden',
              )}
            >
              <Icon name="chevron-right" className="rotate-180 md:hidden" />
              {index > 0 ? (
                <span aria-hidden="true" className="px-100 max-md:hidden">
                  /
                </span>
              ) : null}
              {crumb.to === undefined ? (
                <span aria-current="page" className="truncate text-text-primary">
                  {crumb.label}
                </span>
              ) : (
                <PreviewLink
                  to={crumb.to}
                  id={crumb.id}
                  state={crumb.state}
                  className="relative inline-flex items-center after:absolute after:inset-x-0 after:top-1/2 after:min-h-[var(--hit-min)] after:-translate-y-1/2 hover:text-text-primary hover:underline max-md:min-h-[var(--hit-touch)]"
                >
                  {crumb.label}
                </PreviewLink>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-center gap-x-400 gap-y-200">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-300 gap-y-100">
          <h1
            data-page-heading
            tabIndex={-1}
            className="min-w-0 text-heading-lg break-words outline-none"
          >
            {title}
          </h1>
          {badge}
          {meta ? <span className="text-mono text-text-tertiary">{meta}</span> : null}
        </div>
        {actions || detailsButton ? (
          <div className="flex flex-wrap items-center gap-200">
            {detailsButton}
            {actions}
          </div>
        ) : null}
      </div>
      {description ? <p className="max-w-3xl text-text-secondary">{description}</p> : null}
      {canEdit ? null : (
        <p className="border-s-2 border-status-info-fg ps-300 text-text-secondary">
          You can read and review here. Editing needs a window at least 900px wide.
        </p>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Sidebar */

export function SidebarHeading({ children }: { children: ReactNode }) {
  return <h2 className={cn(EYEBROW, 'px-400 pb-200')}>{children}</h2>;
}

export function SidebarLink({
  label,
  count,
  current,
  depth = 0,
  glyph,
  to,
  ...target
}: {
  label: string;
  count?: string | number;
  current?: boolean;
  depth?: 0 | 1 | 2;
  glyph?: ReactNode;
  to: string;
} & Target) {
  return (
    <PreviewLink
      to={to}
      {...target}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'mx-200 flex items-center gap-200 rounded-xs pe-200 py-100 hover:bg-surface-subtle',
        HIT,
        { 0: 'ps-200', 1: 'ps-400', 2: 'ps-600' }[depth],
        current && 'bg-accent-subtle text-body-strong hover:bg-accent-subtle',
      )}
    >
      {glyph}
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      {count === undefined ? null : <span className="text-mono text-text-tertiary">{count}</span>}
    </PreviewLink>
  );
}
