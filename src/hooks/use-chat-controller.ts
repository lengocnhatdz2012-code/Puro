"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ASSISTANTS, type AssistantId } from "@/config/assistants";
import { resolveModelId } from "@/config/groq";
import { pickEmoticon } from "@/config/persona";
import { buildRequestMessages } from "@/lib/chat/prompt";
import type { ChatMessage, Conversation, StoredAttachment } from "@/lib/chat/types";
import { createId } from "@/lib/format";
import { streamChat } from "@/lib/groq/client";
import { toGroqError } from "@/lib/groq/errors";
import { getSettings, updateSettings, useSettings } from "@/lib/settings/store";
import { database } from "@/lib/storage/db";
import type { ReadyDraft } from "./use-draft-attachments";

const MAX_TITLE_LENGTH = 48;

function makeTitle(text: string, drafts: ReadyDraft[]): string {
  const source = text.replace(/\s+/g, " ").trim() || drafts[0]?.file.name || "";
  return source.length > MAX_TITLE_LENGTH ? `${source.slice(0, MAX_TITLE_LENGTH).trimEnd()}…` : source;
}

function upsert(list: Conversation[], conversation: Conversation): Conversation[] {
  return [conversation, ...list.filter((item) => item.id !== conversation.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
}

/**
 * Owns conversations, messages and generation. UI components stay dumb:
 * everything that touches storage or Groq happens here.
 */
export function useChatController() {
  const settings = useSettings();
  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [attachments, setAttachments] = useState<StoredAttachment[]>([]);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [storageFailed, setStorageFailed] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  /** Always the latest list, for async code that must not act on a stale snapshot. */
  const conversationsRef = useRef<Conversation[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const openRequest = useRef(0);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) ?? null,
    [conversations, activeId],
  );
  const assistantId: AssistantId = activeConversation?.assistantId ?? settings.lastAssistantId;

  const persist = useCallback(async (operation: Promise<unknown>) => {
    try {
      await operation;
    } catch {
      setStorageFailed(true);
    }
  }, []);

  const setActive = useCallback((id: string | null) => {
    activeIdRef.current = id;
    setActiveId(id);
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const open = useCallback(
    async (id: string) => {
      stop();
      const request = ++openRequest.current;
      try {
        const [loadedMessages, loadedAttachments] = await Promise.all([
          database.loadMessages(id),
          database.loadAttachments(id),
        ]);
        if (request !== openRequest.current) return; // a newer navigation won
        setMessages(loadedMessages);
        setAttachments(loadedAttachments);
        setActive(id);
      } catch {
        setStorageFailed(true);
      }
    },
    [setActive, stop],
  );

  const startNew = useCallback(() => {
    stop();
    openRequest.current++;
    setMessages([]);
    setAttachments([]);
    setActive(null);
  }, [setActive, stop]);

  useEffect(() => {
    let cancelled = false;
    database
      .listConversations()
      .then(async (list) => {
        if (cancelled) return;
        setConversations(list);
        if (list[0]) await open(list[0].id);
      })
      .catch(() => setStorageFailed(true))
      .finally(() => !cancelled && setReady(true));
    database.requestPersistence();
    return () => {
      cancelled = true;
    };
  }, [open]);

  /** Stream one reply from the conversation's selected assistant. */
  const generate = useCallback(
    async (conversation: Conversation, history: ChatMessage[], allAttachments: StoredAttachment[]) => {
      const assistant = ASSISTANTS[conversation.assistantId];
      const { apiKey, systemPrompts, modelIds } = getSettings();
      const modelId = resolveModelId(assistant.id, modelIds);

      const reply: ChatMessage = {
        id: createId(),
        conversationId: conversation.id,
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        attachmentIds: [],
        assistantId: assistant.id,
        modelId,
        status: "streaming",
      };
      setMessages([...history, reply]);
      setGeneratingId(reply.id);

      const controller = new AbortController();
      abortRef.current = controller;

      let content = "";
      let frame = 0;
      const flush = () => {
        frame = 0;
        const snapshot = content;
        setMessages((current) => current.map((m) => (m.id === reply.id ? { ...m, content: snapshot } : m)));
      };
      const onToken = (token: string) => {
        content += token;
        if (!frame) frame = requestAnimationFrame(flush);
      };

      let outcome: Partial<ChatMessage>;
      try {
        const replyIndex = history.filter((m) => m.role === "assistant" && m.status !== "error").length;
        const requestMessages = buildRequestMessages({
          systemPrompt: systemPrompts[assistant.id] ?? assistant.defaultSystemPrompt,
          emoticon: pickEmoticon(conversation.id, replyIndex),
          messages: history,
          attachments: allAttachments,
        });
        const { finishReason } = await streamChat(
          {
            apiKey,
            model: modelId,
            messages: requestMessages,
            temperature: assistant.temperature,
            maxCompletionTokens: assistant.maxCompletionTokens,
            params: assistant.requestParams,
            signal: controller.signal,
          },
          onToken,
        );
        outcome = { status: "done", finishReason };
      } catch (error) {
        const failure = toGroqError(error);
        outcome =
          failure.code === "aborted"
            ? { status: "stopped" }
            : {
                status: "error",
                error: {
                  code: failure.code,
                  detail: failure.detail,
                  model: failure.model ?? modelId,
                  retryAfterSeconds: failure.retryAfterSeconds,
                },
              };
      }

      if (frame) cancelAnimationFrame(frame);
      const finished: ChatMessage = { ...reply, content, ...outcome };
      if (activeIdRef.current === conversation.id) {
        setMessages((current) => current.map((m) => (m.id === reply.id ? finished : m)));
      }
      setGeneratingId((current) => (current === reply.id ? null : current));
      if (abortRef.current === controller) abortRef.current = null;

      // The conversation may have been renamed, switched to another assistant, or deleted
      // while the reply was streaming, so re-read it instead of trusting the captured copy.
      const latest = conversationsRef.current.find((item) => item.id === conversation.id);
      if (!latest) return;
      await persist(database.saveMessage(finished));
      const touched = { ...latest, updatedAt: Date.now() };
      setConversations((current) => (current.some((item) => item.id === touched.id) ? upsert(current, touched) : current));
      await persist(database.saveConversation(touched));
    },
    [persist],
  );

  const send = useCallback(
    async (text: string, drafts: ReadyDraft[]) => {
      const trimmed = text.trim();
      if (generatingId || (!trimmed && drafts.length === 0)) return;

      const now = Date.now();
      const base: Conversation = activeConversation ?? {
        id: createId(),
        title: makeTitle(trimmed, drafts),
        assistantId: getSettings().lastAssistantId,
        createdAt: now,
        updatedAt: now,
      };
      const conversation = { ...base, updatedAt: now };

      const stored: StoredAttachment[] = drafts.map((draft) => ({
        id: draft.id,
        conversationId: conversation.id,
        name: draft.file.name,
        size: draft.file.size,
        mimeType: draft.file.type,
        format: draft.content.format,
        createdAt: now,
        blob: draft.file,
        content: draft.content,
      }));
      const userMessage: ChatMessage = {
        id: createId(),
        conversationId: conversation.id,
        role: "user",
        content: trimmed,
        createdAt: now,
        attachmentIds: stored.map((attachment) => attachment.id),
        status: "done",
      };

      const allAttachments = [...attachments, ...stored];
      const history = [...messages, userMessage];

      setConversations((current) => upsert(current, conversation));
      setAttachments(allAttachments);
      setMessages(history);
      setActive(conversation.id);

      await persist(
        (async () => {
          await database.saveConversation(conversation);
          await database.saveAttachments(stored);
          await database.saveMessage(userMessage);
        })(),
      );
      await generate(conversation, history, allAttachments);
    },
    [activeConversation, attachments, generate, generatingId, messages, persist, setActive],
  );

  /** Replace the last reply (also used to retry after an error) with a fresh one from the selected assistant. */
  const regenerate = useCallback(async () => {
    const last = messages[messages.length - 1];
    if (generatingId || !activeConversation || last?.role !== "assistant") return;
    await persist(database.deleteMessage(last.id));
    await generate(activeConversation, messages.slice(0, -1), attachments);
  }, [activeConversation, attachments, generate, generatingId, messages, persist]);

  const selectAssistant = useCallback(
    (id: AssistantId) => {
      updateSettings({ lastAssistantId: id });
      if (!activeConversation) return;
      const updated = { ...activeConversation, assistantId: id };
      setConversations((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      persist(database.saveConversation(updated));
    },
    [activeConversation, persist],
  );

  const rename = useCallback(
    (id: string, title: string) => {
      const target = conversations.find((item) => item.id === id);
      if (!target) return;
      const updated = { ...target, title: title.trim() };
      setConversations((current) => current.map((item) => (item.id === id ? updated : item)));
      persist(database.saveConversation(updated));
    },
    [conversations, persist],
  );

  const remove = useCallback(
    async (id: string) => {
      if (id === activeIdRef.current) startNew();
      setConversations((current) => current.filter((item) => item.id !== id));
      await persist(database.deleteConversation(id));
    },
    [persist, startNew],
  );

  const removeAttachment = useCallback(
    (id: string) => {
      setAttachments((current) => current.filter((attachment) => attachment.id !== id));
      persist(database.deleteAttachment(id));
    },
    [persist],
  );

  return {
    ready,
    conversations,
    activeId,
    messages,
    attachments,
    assistantId,
    isGenerating: generatingId !== null,
    storageFailed,
    open,
    startNew,
    send,
    stop,
    regenerate,
    selectAssistant,
    rename,
    remove,
    removeAttachment,
  };
}
