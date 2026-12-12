"use client";

import { ArrowUp, FileText, Mic, Plus, RotateCw, X } from "lucide-react";
import { Command as CommandPrimitive } from "cmdk";
import { flushSync } from "react-dom";
import {
  type ClipboardEvent,
  type Dispatch,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Command,
  CommandEmpty,
  CommandError,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandShortcut,
  commandFilter,
} from "../components/command.js";
import {
  Composer,
  ComposerActions,
  ComposerAttachments,
  ComposerBanner,
  type ComposerHandle,
  ComposerInput,
  type ComposerInputProps,
  type ComposerLayout,
  ComposerSubmit,
  useComposer,
} from "../components/composer.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/dropdown-menu.js";
import { IconAction } from "../components/icon-action.js";
import { Popover, PopoverAnchor, PopoverContent } from "../components/popover.js";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "./attachment.js";
import { cn } from "../lib/utils.js";
import { isLongPaste, type Paste, type PasteLimits, PastedTextChips } from "./pasted-text.js";

/** A command the "/" menu offers. run gets the message without the "/query", and what empties it. */
export type ComposerCommand = {
  id: string;
  label: string;
  /** Said after the label, dimmed: what it does, or its shortcut. */
  hint?: string;
  icon?: ReactNode;
  /** What else finds it, besides its label. */
  keywords?: string[];
  run: (message: { text: string; clear: () => void }) => void;
};

/** What "@" can name in a message: a person, an agent, a file. kind tells the app which of its lists it came from. */
export type ComposerMention = {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  keywords?: string[];
  kind?: string;
};

/**
 * A section of the "@" list, under its heading: its items, or load, which reads them each time the list opens (most
 * recent first, say), the list saying it is loading until then. icon goes on its rows that have none; onPick is told
 * the one picked, as a file attached once it is named. description is said under the heading, as what picking one
 * does when it is more than naming it.
 */
export type ComposerMentionGroup = {
  heading: string;
  description?: string;
  icon?: ReactNode;
  items?: ComposerMention[];
  load?: () => Promise<ComposerMention[]>;
  onPick?: (mention: ComposerMention) => void;
};

/**
 * What a message sends: its text, its files (each as attachments.onAdd prepared it), what it names with "@" that is
 * still in its text, and its long pastes, which the app joins to the text as it sends them to a model.
 */
export type AIComposerMessage<P = File> = {
  text: string;
  attachments: P[];
  mentions: ComposerMention[];
  pastes: string[];
};

/**
 * How far a file's upload has got: value from 0 to 1, and what it is doing now ("Reading…") in place of "Uploading".
 * Told after onAdd resolved, it is still being processed, as a document being read: the message can go with it
 * meanwhile. done says the processing finished; error that it failed, which Send then waits on, as on a failed upload.
 */
export type AttachmentProgress = { value?: number; label?: string; done?: boolean; error?: string };

/** Prepares something attached for sending, as an upload: told when it is removed, and how far it has got. */
export type PrepareAttachment<P> = (signal: AbortSignal, progress: (progress: AttachmentProgress) => void) => Promise<P>;

/** Files, attached from "+", pasted or dropped. */
export type AIComposerAttachments<P = File> = {
  /** The types it takes, as a file input's accept ("image/*,.pdf"): it also filters what is pasted or dropped. */
  accept?: string;
  /** How many go with one message. */
  max?: number;
  /**
   * The app's upload or prepare step, called once a file is added: its chip shows it uploading, with what progress
   * reports, and Send waits until the promise settles. What it resolves is what the message sends for that file; a
   * rejection marks the chip with its message and a retry, and Send waits until the file is retried or removed. The
   * signal aborts when the file is removed, retried, sent, or the composer unmounts. Without it, the message sends the
   * File itself. Progress told after it resolved shows the file still being processed (AttachmentProgress); a retry
   * calls onAdd again.
   */
  onAdd?: (file: File, signal: AbortSignal, progress: (progress: AttachmentProgress) => void) => Promise<P>;
  /**
   * Told what onAdd resolved for a file removed before it was sent, or that resolved after it was removed: to delete
   * the app's copy. Not called on retry, so an app can retry processing an existing upload without re-uploading it.
   */
  onRemove?: (prepared: P) => void;
  /** Told the files that weren't attached: of a type accept leaves out, or more than max. */
  onRefuse?: (files: File[], reason: "type" | "full") => void;
  /**
   * Told the files pasted, dropped, picked or added from the ref, before accept and max: returns those to attach. For
   * an app with limits of its own, as on each kind of file, which says itself why it left the others out.
   */
  filter?: (files: File[]) => File[];
  /**
   * Hides what can't go for now, as images while the model can't see them: out of view and out of the message, and
   * still attached, so it shows and goes again once this no longer hides it.
   */
  hidden?: (attached: AttachedItem) => boolean;
};

/** Where a message sent while a reply streams waits: onAdd takes it, and list shows what waits, above the box. */
export type AIComposerQueue<P = File> = {
  // biome-ignore lint/suspicious/noConfusingVoidType: a queue that takes it at once returns nothing
  onAdd: (message: AIComposerMessage<P>) => void | Promise<boolean>;
  list?: ReactNode;
};

/** Something attached that isn't a local file, as one from the user's library: what its chip shows. */
export type AttachedItem = { name: string; type?: string; size?: number };

/** What an AIComposer's ref reaches: the Composer's handle, and its attachments. */
export type AIComposerHandle<P = File> = ComposerHandle & {
  /** Attaches files as a paste or drop would, as from a drop anywhere on the page or a screenshot. */
  addFiles: (files: File[]) => void;
  /** Attaches something prepare makes ready, as a copy of a library file: its chip shows it as a file's would. */
  attach: (item: AttachedItem, prepare: PrepareAttachment<P>) => void;
  /** Replaces the long pastes, as when a draft is restored. */
  setPastes: (texts: string[]) => void;
};

export type AIComposerProps<P = File> = {
  ref?: Ref<AIComposerHandle<P>>;
  /** Sends the message. A promise resolving false keeps it in the box, as when the server refuses it. */
  // biome-ignore lint/suspicious/noConfusingVoidType: a send that answers at once returns nothing
  onSend: (message: AIComposerMessage<P>) => void | Promise<boolean>;
  /** A reply is streaming: Send is Stop, and Enter waits, or goes to the queue. */
  streaming?: boolean;
  onStop?: () => void;
  /** While a reply streams, Enter and a "Queue message" button beside Stop send to the queue. */
  queue?: AIComposerQueue<P>;
  /** Nothing can be sent for now, as while offline: the message can still be written, and waits. */
  disabled?: boolean;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (text: string) => void;
  layout?: ComposerLayout;
  /** The "/" menu: "/" typed where the message is empty or after a space opens it, and what follows filters it. */
  commands?: ComposerCommand[];
  /** What "@" names: "@" typed at a word's start opens the list, and picking one writes "@label". Mentions and
   * groups may mix: mentions outside a group are listed without a heading. */
  mentions?: (ComposerMention | ComposerMentionGroup)[];
  /** Told as the "/" or "@" list opens. */
  onMenuOpen?: (menu: "commands" | "mentions") => void;
  attachments?: AIComposerAttachments<P>;
  /** Long pastes become chips, which the message sends as pastes, rather than filling the box. A paste with Shift held
   * (⌘⇧V, Ctrl+Shift+V) still goes in as text. */
  pastes?: boolean | PasteLimits;
  /** Told the long pastes whenever they change, as to keep them in a draft with the text. */
  onPastesChange?: (texts: string[]) => void;
  /** Voice: while the box is empty, Send's place starts it. */
  voice?: { onStart: () => void; label?: string; icon?: ReactNode; onPrepare?: () => void };
  /** Rows of the "+" menu after "Add files": DropdownMenuItems, such as a tool to turn on. */
  tools?: ReactNode;
  /** In place of the "+" menu, the app's own: it attaches through the ref's addFiles. */
  plus?: ReactNode;
  /** What is on for the next messages, as chips after "+" (ActiveTools). */
  active?: ReactNode;
  /** The app's own controls, as a repository picker: after "+" and its chips, and on a phone a row of their own under
   * the message. */
  actions?: ReactNode;
  /** How full the model's context is, before the model. */
  context?: ReactNode;
  /** The model's picker, before Send. */
  model?: ReactNode;
  /** Buttons between the model and Send, as dictation's (DictateButton). */
  trailing?: ReactNode;
  /** A notice above the box about what is sent from it. */
  banner?: ReactNode;
  /** The message box's own props, as its id, aria-label, onFocus, or an onKeyDown for Up in the empty box. Its keys come
   * after the "/" and "@" lists' and before the composer's. */
  inputProps?: Omit<ComposerInputProps, "placeholder">;
  className?: string;
};

type Attached<P> = {
  key: number;
  name: string;
  type: string;
  size?: number;
  file?: File;
  prepare?: PrepareAttachment<P>;
  state: "uploading" | "processing" | "error" | "done";
  /** onAdd or prepare resolved prepared: the app has a copy to delete if it is removed. */
  resolved?: boolean;
  prepared?: P;
  error?: string;
  progress?: AttachmentProgress;
  abort: AbortController;
};

/** Whether a file is one of accept's types: ".pdf" by its name, "image/*" or "application/pdf" by its type. */
export function acceptsFile(accept: string | undefined, file: File): boolean {
  if (!accept?.trim()) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .some((token) =>
      token.startsWith(".")
        ? name.endsWith(token)
        : token.endsWith("/*")
          ? type.startsWith(token.slice(0, -1))
          : token !== "" && type === token,
    );
}

let nextKey = 0;
const fileKey = () => nextKey++;

/**
 * A chat's composer: the core Composer, with a "/" menu of commands, "@" mentions, files, long pastes as chips, voice,
 * the "+" menu, a queue while a reply streams, and the model's picker beside Send. Every part is optional; what it
 * leaves out, an app adds in its slots or composes from Composer's parts.
 */
// The Composer's handle with AIComposer's own; outside the component, as the compiler takes no getter.
function handleOver<H extends object>(composer: RefObject<ComposerHandle | null>, own: H): ComposerHandle & H {
  return {
    focus: () => composer.current?.focus(),
    insertText: (text) => composer.current?.insertText(text),
    setSelection: (start, end) => composer.current?.setSelection(start, end),
    clear: () => composer.current?.clear(),
    get textarea() {
      return composer.current?.textarea ?? null;
    },
    ...own,
  };
}

export function AIComposer<P = File>({
  ref,
  onSend,
  streaming = false,
  onStop,
  queue,
  disabled,
  placeholder = "Ask anything",
  value,
  defaultValue,
  onValueChange,
  layout,
  commands = [],
  mentions = [],
  onMenuOpen,
  attachments,
  pastes: pasteLimits,
  onPastesChange,
  voice,
  tools,
  plus,
  active,
  actions,
  context,
  model,
  trailing,
  banner,
  inputProps,
  className,
}: AIComposerProps<P>) {
  const [files, setFiles] = useState<Attached<P>[]>([]);
  const [picked, setPicked] = useState<ComposerMention[]>([]);
  const [pastes, setPasteList] = useState<Paste[]>([]);
  const composer = useRef<ComposerHandle>(null);
  const max = attachments?.max ?? Number.POSITIVE_INFINITY;
  const latest = useRef(attachments);
  useEffect(() => {
    latest.current = attachments;
  });
  // Uploads still running when the composer goes are aborted.
  const shown = useRef(files);
  useEffect(() => {
    shown.current = files;
  });
  useEffect(() => () => shown.current.forEach((f) => f.abort.abort()), []);
  // The pastes, told once they change.
  const toldPastes = useRef(pastes);
  const pastesChanged = useRef(onPastesChange);
  useEffect(() => {
    pastesChanged.current = onPastesChange;
  });
  useEffect(() => {
    if (toldPastes.current === pastes) return;
    toldPastes.current = pastes;
    pastesChanged.current?.(pastes.map((paste) => paste.text));
  }, [pastes]);

  const update = (key: number, change: Partial<Attached<P>>) =>
    setFiles((now) => now.map((f) => (f.key === key ? { ...f, ...change } : f)));

  // Runs an attachment's prepare step. One that resolves after it was removed is told to onRemove, to delete it.
  // Progress told after it resolved is the processing that follows (AttachmentProgress).
  function start(entry: Attached<P>) {
    const { signal } = entry.abort;
    let resolved = false;
    const report = (progress: AttachmentProgress) => {
      if (signal.aborted) return;
      if (!resolved) update(entry.key, { progress });
      else if (progress.error) update(entry.key, { state: "error", error: progress.error, progress: undefined });
      else if (progress.done) update(entry.key, { state: "done", progress: undefined });
      else update(entry.key, { state: "processing", progress });
    };
    entry.prepare?.(signal, report).then(
      (prepared) => {
        resolved = true;
        if (signal.aborted) latest.current?.onRemove?.(prepared);
        else update(entry.key, { state: "done", resolved: true, prepared, progress: undefined });
      },
      (error: unknown) =>
        signal.aborted ||
        update(entry.key, {
          state: "error",
          progress: undefined,
          error: error instanceof Error && error.message ? error.message : "Couldn't upload",
        }),
    );
  }

  function addFiles(offered: File[]): boolean {
    if (!attachments) return false;
    const added = attachments.filter && offered.length > 0 ? attachments.filter(offered) : offered;
    const typed = added.filter((file) => acceptsFile(attachments.accept, file));
    const refused = added.filter((file) => !typed.includes(file));
    const taken = typed.slice(0, Math.max(0, max - files.length));
    if (refused.length > 0) attachments.onRefuse?.(refused, "type");
    if (taken.length < typed.length) attachments.onRefuse?.(typed.slice(taken.length), "full");
    // Files the app's filter turned away were still taken from a paste, which would otherwise write their names.
    if (taken.length === 0) return typed.length > 0 || added.length < offered.length;
    const onAdd = attachments.onAdd;
    const entries: Attached<P>[] = taken.map((file) => ({
      key: fileKey(),
      name: file.name,
      type: file.type,
      size: file.size,
      file,
      prepare: onAdd && ((signal, progress) => onAdd(file, signal, progress)),
      state: onAdd ? "uploading" : "done",
      prepared: onAdd ? undefined : (file as P),
      abort: new AbortController(),
    }));
    setFiles((now) => [...now, ...entries]);
    entries.forEach(start);
    return true;
  }

  function attach(item: AttachedItem, prepare: PrepareAttachment<P>) {
    if (files.length >= max) return;
    const entry: Attached<P> = {
      key: fileKey(),
      name: item.name,
      type: item.type ?? "",
      size: item.size,
      prepare,
      state: "uploading",
      abort: new AbortController(),
    };
    setFiles((now) => [...now, entry]);
    start(entry);
  }

  function retry(key: number) {
    const failed = files.find((f) => f.key === key);
    if (!failed?.prepare) return;
    failed.abort.abort();
    const entry: Attached<P> = {
      ...failed,
      state: "uploading",
      resolved: false,
      prepared: undefined,
      error: undefined,
      progress: undefined,
      abort: new AbortController(),
    };
    setFiles((now) => now.map((f) => (f.key === key ? entry : f)));
    start(entry);
  }

  function remove(key: number) {
    const gone = files.find((f) => f.key === key);
    gone?.abort.abort();
    if (gone?.prepare && gone.resolved) attachments?.onRemove?.(gone.prepared as P);
    setFiles((now) => now.filter((f) => f.key !== key));
  }

  const keyed = (texts: string[]) => texts.map((text) => ({ key: fileKey(), text }));

  useImperativeHandle(ref, () =>
    handleOver(composer, {
      addFiles: (added) => void addFiles(added),
      attach,
      setPastes: (texts) => setPasteList(keyed(texts)),
    }),
  );

  const hidden = attachments?.hidden;
  const inView = hidden ? files.filter((f) => !hidden({ name: f.name, type: f.type, size: f.size })) : files;

  function send(text: string) {
    const message: AIComposerMessage<P> = {
      text,
      attachments: inView.map((f) => f.prepared as P),
      mentions: picked.filter((m) => text.includes(`@${m.label}`)),
      pastes: pastes.map((paste) => paste.text),
    };
    const going = new Set(inView.map((f) => f.key));
    const sent = () => {
      inView.forEach((f) => f.abort.abort());
      setFiles((now) => now.filter((f) => !going.has(f.key)));
      setPicked([]);
      setPasteList([]);
    };
    // While a reply streams, a message waits in the queue.
    const went = (streaming && queue ? queue.onAdd : onSend)(message);
    if (!(went instanceof Promise)) return sent();
    return went.then((ok) => {
      if (ok) sent();
      return ok;
    });
  }

  const extras = inView.length > 0 || pastes.length > 0;
  return (
    <>
      {queue?.list}
      <Composer
        ref={composer}
        onSubmit={send}
        busy={streaming}
        onStop={onStop}
        submitWhileBusy={queue !== undefined}
        disabled={disabled}
        // A file being processed can go; one uploading or failed is waited for.
        preparing={inView.some((f) => f.state === "uploading" || f.state === "error")}
        allowEmpty={extras}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        layout={layout}
        onFiles={attachments ? addFiles : undefined}
        className={className}
      >
        {banner && <ComposerBanner>{banner}</ComposerBanner>}
        {extras && (
          <ComposerAttachments aria-label="Attachments">
            {inView.map((f) => (
              <AttachedFile
                key={f.key}
                attached={f}
                onRetry={f.prepare && (() => retry(f.key))}
                onRemove={() => remove(f.key)}
              />
            ))}
            <Pastes
              pastes={pastes}
              onChange={(key, text) => setPasteList((now) => now.map((p) => (p.key === key ? { key, text } : p)))}
              onRemove={(key) => setPasteList((now) => now.filter((p) => p.key !== key))}
            />
          </ComposerAttachments>
        )}
        {(attachments || tools || active || actions || plus !== undefined) && (
          // On a phone's one row, the chips shrink and scroll before the text box does. When actions are present,
          // max-md:contents lets actions take its own full-width row below while keeping + and active capped at
          // max-w-2/5 on phones, and md:contents puts +, active and actions in one shrinking start group on wider screens.
          <ComposerActions
            side="start"
            className={cn(actions ? "max-md:contents" : active && "max-md:max-w-2/5")}
          >
            {actions ? (
              (attachments || tools || active || plus !== undefined) && (
                <div className={cn("flex min-w-0 items-end gap-1 md:contents", active && "max-md:max-w-2/5")}>
                  {plus !== undefined ? (
                    plus
                  ) : (
                    <PlusMenu attachments={attachments} full={files.length >= max} onFiles={addFiles} tools={tools} />
                  )}
                  {active}
                </div>
              )
            ) : (
              <>
                {plus !== undefined ? (
                  plus
                ) : (
                  <PlusMenu attachments={attachments} full={files.length >= max} onFiles={addFiles} tools={tools} />
                )}
                {active}
              </>
            )}
            {actions && (
              // A touch row is a 44 px target tall, so a small control alone in it keeps its hit area off the "+" above.
              <div
                data-slot="composer-controls"
                className="flex min-w-0 items-center gap-1 pointer-coarse:min-h-11 max-md:order-last max-md:basis-full max-md:flex-wrap max-md:border-border/50 max-md:border-t max-md:px-1 max-md:pt-1"
              >
                {actions}
              </div>
            )}
          </ComposerActions>
        )}
        <MessageInput
          placeholder={placeholder}
          commands={commands}
          mentions={mentions}
          onMenuOpen={onMenuOpen}
          pasteLimits={pasteLimits === true ? {} : pasteLimits || undefined}
          onLongPaste={(text) => setPasteList((now) => [...now, ...keyed([text])])}
          inputProps={inputProps}
          onMention={(mention, group) => {
            setPicked((shown) => [...shown.filter((m) => m.id !== mention.id || m.kind !== mention.kind), mention]);
            group.onPick?.(mention);
          }}
        />
        <ComposerActions side="end">
          {context}
          {model}
          {trailing}
          <ComposerSubmit
            whenEmpty={
              voice && !extras
                ? {
                    label: voice.label ?? "Voice mode",
                    icon: voice.icon ?? <Mic />,
                    onClick: voice.onStart,
                    onPrepare: voice.onPrepare,
                  }
                : undefined
            }
          />
          {queue && <QueueButton />}
        </ComposerActions>
      </Composer>
    </>
  );
}

// Beside Stop while a reply streams, once there is a message to queue.
function QueueButton() {
  const { busy, ready } = useComposer();
  if (!busy || !ready) return null;
  return (
    <IconAction label="Queue message" type="submit" variant="default" size="icon" className="rounded-full">
      <ArrowUp />
    </IconAction>
  );
}

// The pastes' chips, which put one back in the message as text before what is written.
function Pastes(props: Omit<Parameters<typeof PastedTextChips>[0], "onInsert">) {
  const { text, setText } = useComposer();
  if (props.pastes.length === 0) return null;
  return <PastedTextChips {...props} onInsert={(paste) => setText(text ? `${paste}\n\n${text}` : paste)} />;
}

function PlusMenu({
  attachments,
  full,
  onFiles,
  tools,
}: {
  attachments: { accept?: string; max?: number } | undefined;
  full: boolean;
  onFiles: (files: File[]) => void;
  tools: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  if (!attachments && !tools) return null;
  const picker = attachments && (
    <input
      ref={input}
      type="file"
      multiple={attachments.max !== 1}
      accept={attachments.accept}
      hidden
      onChange={(event) => {
        onFiles([...(event.target.files ?? [])]);
        event.target.value = "";
      }}
    />
  );
  if (!tools) {
    return (
      <>
        <IconAction
          label="Add files"
          className="rounded-full"
          aria-disabled={full || undefined}
          onClick={() => full || input.current?.click()}
        >
          <Plus />
        </IconAction>
        {picker}
      </>
    );
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconAction label="Add files and tools" className="rounded-full">
            <Plus />
          </IconAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          {attachments && (
            <DropdownMenuItem disabled={full} onSelect={() => input.current?.click()}>
              <FileText />
              Add files
            </DropdownMenuItem>
          )}
          {tools}
        </DropdownMenuContent>
      </DropdownMenu>
      {picker}
    </>
  );
}

function AttachedFile({
  attached: { file, name, type, size, state, error, progress },
  onRetry,
  onRemove,
}: {
  attached: Pick<Attached<unknown>, "file" | "name" | "type" | "size" | "state" | "error" | "progress">;
  onRetry?: () => void;
  onRemove: () => void;
}) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file?.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const described =
    state === "uploading" || state === "processing"
      ? uploading(progress, state === "processing" ? "Processing…" : "Uploading…")
      : size !== undefined
          ? fileSize(size)
          : type.startsWith("image/")
            ? "Image"
            : "File";
  return (
    <Attachment size="sm" state={state} aria-busy={state === "uploading" || state === "processing" || undefined}>
      <AttachmentMedia variant={preview ? "image" : "icon"}>
        {preview ? <img src={preview} alt="" /> : <FileText />}
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{name}</AttachmentTitle>
        {state === "error" ? (
          <AttachmentDescription key="error" role="alert" className="whitespace-normal!">
            {error}
          </AttachmentDescription>
        ) : (
          <AttachmentDescription>{described}</AttachmentDescription>
        )}
      </AttachmentContent>
      <AttachmentActions>
        {state === "error" && onRetry && (
          <AttachmentAction label={`Retry ${name}`} onClick={onRetry}>
            <RotateCw />
          </AttachmentAction>
        )}
        <AttachmentAction label={`Remove ${name}`} onClick={onRemove}>
          <X />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  );
}

function uploading(progress: AttachmentProgress | undefined, fallback: string): string {
  const label = progress?.label ?? fallback;
  if (progress?.value === undefined) return label;
  return `${label.replace(/…$/, "")} ${Math.round(Math.min(1, Math.max(0, progress.value)) * 100)}%`;
}

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type Option = { id: string; label: string; hint?: string; icon?: ReactNode; keywords?: string[] };

// Where a menu's trigger is in the text before the caret, and the query typed after it: "/" where the message is empty
// or after a space; "@" at a word's start, with no space in what follows.
function typedQuery(text: string, caret: number, trigger: "/" | "@") {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf(trigger);
  if (at === -1 || (at > 0 && !/\s/.test(before[at - 1] ?? ""))) return null;
  const query = before.slice(at + 1);
  if (query.includes("\n") || (trigger === "@" && /\s/.test(query))) return null;
  return { at, query };
}

const words = (option: Option) => [option.label, ...(option.keywords ?? [])];

const isGroup = (mention: ComposerMention | ComposerMentionGroup): mention is ComposerMentionGroup =>
  "heading" in mention;

// The "@" list's sections: mentions outside a group go together, in one without a heading.
function groupsOf(mentions: (ComposerMention | ComposerMentionGroup)[]): ComposerMentionGroup[] {
  const groups: ComposerMentionGroup[] = [];
  let loose: ComposerMention[] | undefined;
  for (const mention of mentions) {
    if (isGroup(mention)) {
      groups.push(mention);
      loose = undefined;
    } else if (loose) loose.push(mention);
    else {
      loose = [mention];
      groups.push({ heading: "", items: loose });
    }
  }
  return groups;
}

type Loaded = { state: "loading" } | { state: "error" } | { state: "done"; items: ComposerMention[] };

// Reads group i's items into loaded, unless current() says the list has closed or opened again since.
function readGroup(
  group: ComposerMentionGroup | undefined,
  i: number,
  setLoaded: Dispatch<SetStateAction<Record<number, Loaded>>>,
  current: () => boolean,
) {
  if (!group?.load || group.items) return;
  setLoaded((now) => ({ ...now, [i]: { state: "loading" } }));
  group.load().then(
    (items) => current() && setLoaded((now) => ({ ...now, [i]: { state: "done", items } })),
    () => current() && setLoaded((now) => ({ ...now, [i]: { state: "error" } })),
  );
}

// The keys the message box hands to the list's Command, which moves through and picks its rows as its own input would.
const LIST_KEYS = new Set(["ArrowDown", "ArrowUp", "Enter"]);

// The message box, and the "/" and "@" lists it drives: a ui Command each, filtered by commandFilter. Focus stays in
// the box, which keeps a phone's keyboard up; the query goes to the Command's hidden search, the box's arrows, Enter
// and Tab go to the Command, and aria-activedescendant follows the row it selects. Esc closes the list.
function MessageInput({
  placeholder,
  commands,
  mentions,
  onMenuOpen,
  pasteLimits,
  onLongPaste,
  inputProps = {},
  onMention,
}: {
  placeholder: string;
  commands: ComposerCommand[];
  mentions: (ComposerMention | ComposerMentionGroup)[];
  onMenuOpen?: (menu: "commands" | "mentions") => void;
  pasteLimits: PasteLimits | undefined;
  onLongPaste: (text: string) => void;
  inputProps?: Omit<ComposerInputProps, "placeholder">;
  onMention: (mention: ComposerMention, group: ComposerMentionGroup) => void;
}) {
  const { text, setText, textarea } = useComposer();
  // The list opens over the whole composer, which the box is in.
  const form = useRef<HTMLFormElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(text.length);
  // The trigger's place once Esc closed its list, so it stays closed until another is typed.
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [aria, setAria] = useState<{ list?: string; active?: string }>({});
  // What each group's load read, by its place in the list, as the "@" list last opened.
  const [loaded, setLoaded] = useState<Record<number, Loaded>>({});
  // Held as a paste starts: ⌘⇧V pastes a long text as text.
  const shift = useRef(false);

  const groups = groupsOf(mentions);
  const slash = commands.length > 0 ? typedQuery(text, caret, "/") : null;
  const at = groups.length > 0 ? typedQuery(text, caret, "@") : null;
  const typed =
    slash && (!at || slash.at > at.at)
      ? { ...slash, kind: "command" as const }
      : at && { ...at, kind: "mention" as const };
  const itemsOf = (group: ComposerMentionGroup, i: number): ComposerMention[] => {
    const read = loaded[i];
    return group.items ?? (read?.state === "done" ? read.items : []);
  };
  const sections: { group?: ComposerMentionGroup; index: number; options: Option[] }[] =
    typed?.kind === "command"
      ? [{ index: 0, options: commands }]
      : groups.map((group, index) => ({ group, index, options: itemsOf(group, index) }));
  const matches = (option: Option) => !!typed && commandFilter(option.id, typed.query, words(option)) > 0;
  const count = sections.reduce((sum, { options }) => sum + options.filter(matches).length, 0);
  const loading =
    typed?.kind === "mention" && groups.some((group, i) => group.load && !group.items && loaded[i]?.state === "loading");
  // A space after what matches nothing was a "/" meant as text.
  const meantAsText = typed?.kind === "command" && count === 0 && /\s$/.test(typed.query);
  const open = !!typed && typed.at !== dismissed && !meantAsText;
  const menu = open ? typed.kind : null;

  // Each group's load runs as the "@" list opens; a read the list closed before it finished is dropped.
  const latestGroups = useRef(groups);
  const toldOpen = useRef(onMenuOpen);
  useEffect(() => {
    latestGroups.current = groups;
    toldOpen.current = onMenuOpen;
  });
  const opened = useRef(0);
  function load(group: ComposerMentionGroup | undefined, i: number) {
    const run = opened.current;
    readGroup(group, i, setLoaded, () => run === opened.current);
  }
  useEffect(() => {
    if (!menu) return;
    toldOpen.current?.(menu === "command" ? "commands" : "mentions");
    if (menu !== "mention") return;
    const run = ++opened.current;
    latestGroups.current.forEach((group, i) => readGroup(group, i, setLoaded, () => run === opened.current));
  }, [menu]);

  useEffect(() => {
    form.current = textarea.current?.closest("form") ?? null;
  });
  // The Command's list and selected row, as cmdk names them, for the box's aria-controls and aria-activedescendant.
  // Watched from the Command's ref: the popover mounts it after this component's effects run.
  const watchList = useCallback((root: HTMLDivElement | null) => {
    list.current = root;
    if (!root) return;
    const read = () => {
      const list = root.querySelector("[cmdk-list]")?.id;
      const active = root.querySelector("[cmdk-item][aria-selected=true]")?.id;
      setAria((now) => (now.list === list && now.active === active ? now : { list, active }));
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { subtree: true, childList: true, attributeFilter: ["aria-selected"] });
    return () => {
      watch.disconnect();
      list.current = null;
      setAria((now) => (now.list || now.active ? {} : now));
    };
  }, []);

  // Rendered before the caret moves, and moved at once: a key typed right after a pick goes after it.
  function place(next: string, caretAt: number) {
    flushSync(() => {
      setText(next);
      setCaret(caretAt);
    });
    textarea.current?.focus();
    textarea.current?.setSelectionRange(caretAt, caretAt);
  }

  function pick(option: Option, group?: ComposerMentionGroup) {
    if (!typed) return;
    const end = typed.at + 1 + typed.query.length;
    if (typed.kind === "command") {
      const kept = text.slice(0, typed.at) + text.slice(end);
      place(kept, typed.at);
      (option as ComposerCommand).run({ text: kept, clear: () => place("", 0) });
      return;
    }
    const written = `@${option.label} `;
    place(text.slice(0, typed.at) + written + text.slice(end), typed.at + written.length);
    if (group) onMention(option as ComposerMention, group);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open || !typed || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      setDismissed(typed.at);
      event.preventDefault();
      return;
    }
    const key = event.key === "Tab" && !event.shiftKey ? "Enter" : event.key;
    if (!LIST_KEYS.has(key) || event.shiftKey) return;
    // While the list loads, Enter would send a half-typed mention.
    if (key === "Enter" && count === 0) {
      if (loading) event.preventDefault();
      return;
    }
    event.preventDefault();
    list.current?.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }

  // A long paste becomes a chip; a paste of files is the composer's.
  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (!pasteLimits || shift.current || (event.clipboardData?.files.length ?? 0) > 0) return;
    const pasted = (event.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
    if (!isLongPaste(pasted, pasteLimits)) return;
    event.preventDefault();
    onLongPaste(pasted);
  }

  const label = typed?.kind === "command" ? "Commands" : "Mentions";
  const noun = typed?.kind === "command" ? ["command", "commands"] : ["match", "matches"];
  const failed = groups.flatMap((group, i) => (!group.items && loaded[i]?.state === "error" ? [{ group, i }] : []));
  return (
    <>
      <ComposerInput
        {...inputProps}
        placeholder={placeholder}
        onChange={(event) => {
          setCaret(event.target.selectionStart);
          if (dismissed !== null && event.target.value[dismissed] !== text[dismissed]) setDismissed(null);
          inputProps.onChange?.(event);
        }}
        onSelect={(event) => {
          setCaret(event.currentTarget.selectionStart);
          inputProps.onSelect?.(event);
        }}
        onKeyDown={(event) => {
          shift.current = event.shiftKey;
          keyDown(event);
          if (!event.defaultPrevented) inputProps.onKeyDown?.(event);
        }}
        onKeyUp={(event) => {
          shift.current = event.shiftKey;
          inputProps.onKeyUp?.(event);
        }}
        onPaste={(event) => {
          inputProps.onPaste?.(event);
          if (!event.defaultPrevented) paste(event);
        }}
        onBlur={(event) => {
          setDismissed(typed?.at ?? null);
          inputProps.onBlur?.(event);
        }}
        onFocus={(event) => {
          setDismissed(null);
          inputProps.onFocus?.(event);
        }}
        {...(open
          ? {
              role: "combobox",
              "aria-expanded": true,
              "aria-controls": aria.list,
              "aria-autocomplete": "list" as const,
              "aria-activedescendant": aria.active,
            }
          : {})}
      />
      <Popover open={open}>
        <PopoverAnchor virtualRef={form} />
        <PopoverContent
          side="top"
          align="start"
          className="w-80 p-0"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <Command ref={watchList} label={label} filter={commandFilter} loop>
            {/* The search, hidden: the message box is where the query is typed. */}
            <CommandPrimitive.Input hidden tabIndex={-1} value={typed?.query ?? ""} />
            <CommandList label={label} className="max-h-72 pb-0">
              {!loading && failed.length === 0 && (
                <CommandEmpty className="px-2 py-1.5 text-start text-muted-foreground">
                  {typed?.kind === "command" ? "No command matches." : "Nothing matches."}
                </CommandEmpty>
              )}
              {sections.map(({ group, index, options }) => (
                <CommandGroup
                  key={index}
                  heading={
                    group?.description ? (
                      <>
                        {group.heading}
                        <span className="block font-normal">{group.description}</span>
                      </>
                    ) : (
                      group?.heading || undefined
                    )
                  }
                  value={`group-${index}`}
                  className="p-0"
                >
                  {options.map((option) => (
                    <CommandItem
                      key={option.id}
                      value={`${index}:${option.id}`}
                      keywords={words(option)}
                      onSelect={() => pick(option, group)}
                      // A press would take focus from the message box, dropping a phone's keyboard.
                      onMouseDown={(event) => event.preventDefault()}
                    >
                      {option.icon ?? group?.icon}
                      <span className="truncate">{option.label}</span>
                      {option.hint && (
                        <CommandShortcut className="truncate tracking-normal">{option.hint}</CommandShortcut>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
              {loading && <CommandLoading />}
              {failed.map(({ group, i }) => (
                // Its retry keeps the focus in the message box, as a row does.
                <div key={i} onMouseDown={(event) => event.preventDefault()}>
                  <CommandError onRetry={() => load(group, i)}>
                    {group.heading ? `${group.heading} couldn't load.` : "This list couldn't load."}
                  </CommandError>
                </div>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {/* Kept in the page while closed, so the count is announced as the list opens and filters. */}
      <p aria-live="polite" className="sr-only">
        {open && !loading && `${count} ${noun[count === 1 ? 0 : 1]}`}
      </p>
    </>
  );
}
