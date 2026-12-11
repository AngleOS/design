"use client";

import { FileText, Mic, Plus, X } from "lucide-react";
import { Command as CommandPrimitive } from "cmdk";
import {
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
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

/** What "@" can name in a message: a person, an agent, a file. */
export type ComposerMention = {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  keywords?: string[];
};

/** What a message sends: its text, its files (each as attachments.onAdd prepared it), and what it names with "@" that
 * is still in its text. */
export type AIComposerMessage<P = File> = {
  text: string;
  attachments: P[];
  mentions: ComposerMention[];
};

/** Files, attached from "+", pasted or dropped. */
export type AIComposerAttachments<P = File> = {
  /** The types it takes, as a file input's accept ("image/*,.pdf"): it also filters what is pasted or dropped. */
  accept?: string;
  /** How many go with one message. */
  max?: number;
  /**
   * The app's upload or prepare step, called once a file is added: its chip shows it uploading, and Send waits, until
   * the promise settles. What it resolves is what the message sends for that file; a rejection marks the chip with
   * its message, and Send waits until the file is removed. The signal aborts when the file is removed. Without it, the
   * message sends the File itself.
   */
  onAdd?: (file: File, signal: AbortSignal) => Promise<P>;
};

export type AIComposerProps<P = File> = {
  ref?: Ref<ComposerHandle>;
  /** Sends the message. A promise resolving false keeps it in the box, as when the server refuses it. */
  // biome-ignore lint/suspicious/noConfusingVoidType: a send that answers at once returns nothing
  onSend: (message: AIComposerMessage<P>) => void | Promise<boolean>;
  /** A reply is streaming: Send is Stop, and Enter waits. */
  streaming?: boolean;
  onStop?: () => void;
  /** Nothing can be sent for now, as while offline: the message can still be written, and waits. */
  disabled?: boolean;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (text: string) => void;
  layout?: ComposerLayout;
  /** The "/" menu: "/" typed where the message is empty or after a space opens it, and what follows filters it. */
  commands?: ComposerCommand[];
  /** What "@" names: "@" typed at a word's start opens the list, and picking one writes "@label". */
  mentions?: ComposerMention[];
  attachments?: AIComposerAttachments<P>;
  /** Voice: while the box is empty, Send's place starts it. */
  voice?: { onStart: () => void; label?: string };
  /** Rows of the "+" menu after "Add files": DropdownMenuItems, such as a tool to turn on. */
  tools?: ReactNode;
  /** What is on for the next messages, as chips after "+". */
  active?: ReactNode;
  /** How full the model's context is, before the model. */
  context?: ReactNode;
  /** The model's picker, before Send. */
  model?: ReactNode;
  /** A notice above the box about what is sent from it. */
  banner?: ReactNode;
  className?: string;
};

type Attached<P> = {
  key: number;
  file: File;
  state: "uploading" | "error" | "done";
  prepared?: P;
  error?: string;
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
 * A chat's composer: the core Composer, with a "/" menu of commands, "@" mentions, files, voice, the "+" menu, and
 * the model's picker beside Send. Every part is optional; what it leaves out, an app composes from Composer's parts.
 */
export function AIComposer<P = File>({
  ref,
  onSend,
  streaming = false,
  onStop,
  disabled,
  placeholder = "Ask anything",
  value,
  defaultValue,
  onValueChange,
  layout,
  commands = [],
  mentions = [],
  attachments,
  voice,
  tools,
  active,
  context,
  model,
  banner,
  className,
}: AIComposerProps<P>) {
  const [files, setFiles] = useState<Attached<P>[]>([]);
  const [picked, setPicked] = useState<ComposerMention[]>([]);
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

  const update = (key: number, change: Partial<Attached<P>>) =>
    setFiles((now) => now.map((f) => (f.key === key ? { ...f, ...change } : f)));

  function addFiles(added: File[]): boolean {
    if (!attachments) return false;
    const taken = added.filter((file) => acceptsFile(attachments.accept, file)).slice(0, max - files.length);
    if (taken.length === 0) return added.length > 0 && files.length >= max;
    const entries = taken.map((file) => ({
      key: fileKey(),
      file,
      state: attachments.onAdd ? ("uploading" as const) : ("done" as const),
      abort: new AbortController(),
    }));
    setFiles((now) => [...now, ...entries]);
    const onAdd = latest.current?.onAdd;
    if (onAdd) {
      for (const entry of entries) {
        onAdd(entry.file, entry.abort.signal).then(
          (prepared) => entry.abort.signal.aborted || update(entry.key, { state: "done", prepared }),
          (error: unknown) =>
            entry.abort.signal.aborted ||
            update(entry.key, {
              state: "error",
              error: error instanceof Error && error.message ? error.message : "Couldn't upload",
            }),
        );
      }
    }
    return true;
  }

  function remove(key: number) {
    files.find((f) => f.key === key)?.abort.abort();
    setFiles((now) => now.filter((f) => f.key !== key));
  }

  function send(text: string) {
    const message: AIComposerMessage<P> = {
      text,
      attachments: files.map((f) => (attachments?.onAdd ? (f.prepared as P) : (f.file as P))),
      mentions: picked.filter((m) => text.includes(`@${m.label}`)),
    };
    const sent = () => {
      setFiles([]);
      setPicked([]);
    };
    const went = onSend(message);
    if (!(went instanceof Promise)) return sent();
    return went.then((ok) => {
      if (ok) sent();
      return ok;
    });
  }

  return (
    <Composer
      ref={ref}
      onSubmit={send}
      busy={streaming}
      onStop={onStop}
      disabled={disabled}
      preparing={files.some((f) => f.state !== "done")}
      allowEmpty={files.length > 0}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      layout={layout}
      onFiles={attachments ? addFiles : undefined}
      className={className}
    >
      {banner && <ComposerBanner>{banner}</ComposerBanner>}
      {files.length > 0 && (
        <ComposerAttachments aria-label="Attachments">
          {files.map((f) => (
            <AttachedFile key={f.key} attached={f} onRemove={() => remove(f.key)} />
          ))}
        </ComposerAttachments>
      )}
      {(attachments || tools || active) && (
        <ComposerActions side="start">
          <PlusMenu
            attachments={attachments}
            full={files.length >= max}
            onFiles={addFiles}
            tools={tools}
          />
          {active}
        </ComposerActions>
      )}
      <MessageInput
        placeholder={placeholder}
        commands={commands}
        mentions={mentions}
        onMention={(mention) =>
          setPicked((shown) => [...shown.filter((m) => m.id !== mention.id), mention])
        }
      />
      <ComposerActions side="end">
        {context}
        {model}
        <ComposerSubmit
          whenEmpty={
            voice && files.length === 0
              ? { label: voice.label ?? "Voice mode", icon: <Mic />, onClick: voice.onStart }
              : undefined
          }
        />
      </ComposerActions>
    </Composer>
  );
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
  attached: { file, state, error },
  onRemove,
}: {
  attached: { file: File; state: "uploading" | "error" | "done"; error?: string };
  onRemove: () => void;
}) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Attachment size="sm" state={state} aria-busy={state === "uploading" || undefined}>
      <AttachmentMedia variant={preview ? "image" : "icon"}>
        {preview ? <img src={preview} alt="" /> : <FileText />}
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
        <AttachmentDescription>
          {state === "uploading" ? "Uploading…" : state === "error" ? error : fileSize(file.size)}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        <AttachmentAction label={`Remove ${file.name}`} onClick={onRemove}>
          <X />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  );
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

// The keys the message box hands to the list's Command, which moves through and picks its rows as its own input would.
const LIST_KEYS = new Set(["ArrowDown", "ArrowUp", "Enter"]);

// The message box, and the "/" and "@" lists it drives: a ui Command each, filtered by commandFilter. Focus stays in
// the box, which keeps a phone's keyboard up; the query goes to the Command's hidden search, the box's arrows, Enter
// and Tab go to the Command, and aria-activedescendant follows the row it selects. Esc closes the list.
function MessageInput({
  placeholder,
  commands,
  mentions,
  onMention,
}: {
  placeholder: string;
  commands: ComposerCommand[];
  mentions: ComposerMention[];
  onMention: (mention: ComposerMention) => void;
}) {
  const { text, setText, textarea } = useComposer();
  // The list opens over the whole composer, which the box is in.
  const form = useRef<HTMLFormElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(text.length);
  // The trigger's place once Esc closed its list, so it stays closed until another is typed.
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [aria, setAria] = useState<{ list?: string; active?: string }>({});

  const slash = commands.length > 0 ? typedQuery(text, caret, "/") : null;
  const at = mentions.length > 0 ? typedQuery(text, caret, "@") : null;
  const typed =
    slash && (!at || slash.at > at.at)
      ? { ...slash, kind: "command" as const }
      : at && { ...at, kind: "mention" as const };
  const options: Option[] = typed?.kind === "command" ? commands : mentions;
  const count = typed
    ? options.filter((o) => commandFilter(o.id, typed.query, words(o)) > 0).length
    : 0;
  // A space after what matches nothing was a "/" meant as text.
  const meantAsText = typed?.kind === "command" && count === 0 && /\s$/.test(typed.query);
  const open = !!typed && typed.at !== dismissed && !meantAsText;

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

  function place(next: string, caretAt: number) {
    setText(next);
    setCaret(caretAt);
    requestAnimationFrame(() => textarea.current?.setSelectionRange(caretAt, caretAt));
  }

  function pick(option: Option) {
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
    onMention(option as ComposerMention);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open || !typed || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      setDismissed(typed.at);
      event.preventDefault();
      return;
    }
    const key = event.key === "Tab" && !event.shiftKey ? "Enter" : event.key;
    if (!LIST_KEYS.has(key) || event.shiftKey || (key === "Enter" && count === 0)) return;
    event.preventDefault();
    list.current?.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }

  const noun = typed?.kind === "command" ? ["command", "commands"] : ["match", "matches"];
  return (
    <>
      <ComposerInput
        placeholder={placeholder}
        onChange={(event) => {
          setCaret(event.target.selectionStart);
          if (dismissed !== null && event.target.value[dismissed] !== text[dismissed]) setDismissed(null);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={keyDown}
        onBlur={() => setDismissed(typed?.at ?? null)}
        onFocus={() => setDismissed(null)}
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
          <Command
            ref={watchList}
            label={typed?.kind === "command" ? "Commands" : "Mentions"}
            filter={commandFilter}
            loop
          >
            {/* The search, hidden: the message box is where the query is typed. */}
            <CommandPrimitive.Input hidden tabIndex={-1} value={typed?.query ?? ""} />
            <CommandList
              label={typed?.kind === "command" ? "Commands" : "Mentions"}
              className="max-h-72 pb-0"
            >
              <CommandEmpty className="px-2 py-1.5 text-start text-muted-foreground">
                {typed?.kind === "command" ? "No command matches." : "Nothing matches."}
              </CommandEmpty>
              <CommandGroup value="options" className="p-0">
                {options.map((option) => (
                  <CommandItem
                    key={option.id}
                    value={option.id}
                    keywords={words(option)}
                    onSelect={() => pick(option)}
                    // A press would take focus from the message box, dropping a phone's keyboard.
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    {option.icon}
                    <span className="truncate">{option.label}</span>
                    {option.hint && (
                      <CommandShortcut className="truncate tracking-normal">{option.hint}</CommandShortcut>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {/* Kept in the page while closed, so the count is announced as the list opens and filters. */}
      <p aria-live="polite" className="sr-only">
        {open && `${count} ${noun[count === 1 ? 0 : 1]}`}
      </p>
    </>
  );
}
