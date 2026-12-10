"use client";

import { FileText, Mic, Plus, X } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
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
import { cn } from "../lib/utils.js";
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

/** What a message sends: its text, its files, and what it names with "@" that is still in its text. */
export type AIComposerMessage = {
  text: string;
  attachments: File[];
  mentions: ComposerMention[];
};

export type AIComposerProps = {
  ref?: Ref<ComposerHandle>;
  /** Sends the message. A promise resolving false keeps it in the box, as when the server refuses it. */
  onSend: (message: AIComposerMessage) => void | Promise<boolean>;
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
  /** Files, attached from "+", pasted or dropped. accept is the file input's; max is how many go with one message. */
  attachments?: { accept?: string; max?: number };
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

/**
 * A chat's composer: the core Composer, with a "/" menu of commands, "@" mentions, files, voice, the "+" menu, and
 * the model's picker beside Send. Every part is optional; what it leaves out, an app composes from Composer's parts.
 */
export function AIComposer({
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
}: AIComposerProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [picked, setPicked] = useState<ComposerMention[]>([]);
  const max = attachments?.max ?? Number.POSITIVE_INFINITY;

  function addFiles(added: File[]): boolean {
    if (!attachments || added.length === 0) return false;
    setFiles((shown) => [...shown, ...added].slice(0, max));
    return true;
  }

  function send(text: string) {
    const message = {
      text,
      attachments: files,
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
          {files.map((file, i) => (
            <AttachedFile
              key={`${file.name}-${file.size}-${file.lastModified}`}
              file={file}
              onRemove={() => setFiles((shown) => shown.filter((_, at) => at !== i))}
            />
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
  attachments: AIComposerProps["attachments"];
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

function AttachedFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Attachment size="sm">
      <AttachmentMedia variant={preview ? "image" : "icon"}>
        {preview ? <img src={preview} alt="" /> : <FileText />}
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
        <AttachmentDescription>{fileSize(file.size)}</AttachmentDescription>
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

// Every word typed is in the option's label or keywords.
function matching(option: Option, query: string): boolean {
  const words = [option.label, ...(option.keywords ?? [])].join(" ").toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => words.includes(word));
}

// The message box, and the "/" and "@" lists it drives. Focus stays in the box, which keeps a phone's keyboard up and
// points at the active row with aria-activedescendant; the arrows move through the list, Enter or Tab picks, Esc
// closes it.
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
  const listId = useId();
  // The list opens over the whole composer, which the box is in.
  const form = useRef<HTMLFormElement | null>(null);
  const [caret, setCaret] = useState(text.length);
  const [active, setActive] = useState(0);
  // The trigger's place once Esc closed its list, so it stays closed until another is typed.
  const [dismissed, setDismissed] = useState<number | null>(null);

  const slash = commands.length > 0 ? typedQuery(text, caret, "/") : null;
  const at = mentions.length > 0 ? typedQuery(text, caret, "@") : null;
  const typed = slash && (!at || slash.at > at.at) ? { ...slash, kind: "command" as const } : at && { ...at, kind: "mention" as const };
  const options: Option[] = typed?.kind === "command" ? commands : mentions;
  const matches = typed ? options.filter((o) => matching(o, typed.query)) : [];
  // A space after what matches nothing was a "/" meant as text.
  const meantAsText = typed?.kind === "command" && matches.length === 0 && /\s$/.test(typed.query);
  const open = !!typed && typed.at !== dismissed && !meantAsText;
  const current = matches[Math.min(active, matches.length - 1)];
  const optionId = (option: Option) => `${listId}-${option.id}`;
  const activeId = open && current ? optionId(current) : undefined;

  useEffect(() => {
    form.current = textarea.current?.closest("form") ?? null;
  });
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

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
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (matches.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = current ? matches.indexOf(current) : 0;
      setActive((from + step + matches.length) % matches.length);
    } else if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey && current) {
      pick(current);
    } else {
      return;
    }
    event.preventDefault();
  }

  const noun = typed?.kind === "command" ? ["command", "commands"] : ["match", "matches"];
  return (
    <>
      <ComposerInput
        placeholder={placeholder}
        onChange={(event) => {
          setCaret(event.target.selectionStart);
          setActive(0);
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
              "aria-controls": listId,
              "aria-autocomplete": "list" as const,
              "aria-activedescendant": activeId,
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
          <div
            id={listId}
            role="listbox"
            aria-label={typed?.kind === "command" ? "Commands" : "Mentions"}
            className="no-scrollbar max-h-72 overflow-y-auto p-1"
          >
            {matches.length === 0 && (
              <p className="px-2 py-1.5 text-muted-foreground text-sm">
                {typed?.kind === "command" ? "No command matches." : "Nothing matches."}
              </p>
            )}
            {matches.map((option, i) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the message box's, which keeps focus
              <div
                key={option.id}
                id={optionId(option)}
                role="option"
                tabIndex={-1}
                aria-selected={option === current}
                data-selected={option === current}
                onPointerMove={() => setActive(i)}
                // A press would take focus from the message box, dropping a phone's keyboard.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(option)}
                className={cn(
                  "flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm pointer-coarse:min-h-11",
                  "data-[selected=true]:bg-muted [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
                )}
              >
                {option.icon}
                <span className="truncate">{option.label}</span>
                {option.hint && (
                  <span className="ms-auto truncate text-muted-foreground text-xs">{option.hint}</span>
                )}
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      {/* Kept in the page while closed, so the count is announced as the list opens and filters. */}
      <p aria-live="polite" className="sr-only">
        {open && `${matches.length} ${noun[matches.length === 1 ? 0 : 1]}`}
      </p>
    </>
  );
}
