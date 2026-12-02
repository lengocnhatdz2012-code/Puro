import type { ChatMessage, Conversation, StoredAttachment } from "@/lib/chat/types";

/**
 * IndexedDB persistence for conversations, messages and attachments (including
 * the original file blobs). Settings live in localStorage, see `settings.ts`.
 */

const DB_NAME = "puro";
const DB_VERSION = 1;

interface StoreTypes {
  conversations: Conversation;
  messages: ChatMessage;
  attachments: StoredAttachment;
}
type StoreName = keyof StoreTypes;

let connection: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("conversations", { keyPath: "id" });
      db.createObjectStore("messages", { keyPath: "id" }).createIndex("byConversation", "conversationId");
      db.createObjectStore("attachments", { keyPath: "id" }).createIndex("byConversation", "conversationId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      connection = null;
      reject(request.error);
    };
  });
  return connection;
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function put<S extends StoreName>(store: S, value: StoreTypes[S]): Promise<void> {
  const db = await openDatabase();
  const transaction = db.transaction(store, "readwrite");
  transaction.objectStore(store).put(value);
  await transactionDone(transaction);
}

async function getByConversation<S extends "messages" | "attachments">(
  store: S,
  conversationId: string,
): Promise<StoreTypes[S][]> {
  const db = await openDatabase();
  const index = db.transaction(store).objectStore(store).index("byConversation");
  return (await promisify(index.getAll(conversationId))) as StoreTypes[S][];
}

export const database = {
  async listConversations(): Promise<Conversation[]> {
    const db = await openDatabase();
    const all = await promisify(db.transaction("conversations").objectStore("conversations").getAll());
    return (all as Conversation[]).sort((a, b) => b.updatedAt - a.updatedAt);
  },

  saveConversation: (conversation: Conversation) => put("conversations", conversation),
  saveMessage: (message: ChatMessage) => put("messages", message),
  saveAttachments: async (attachments: StoredAttachment[]) => {
    for (const attachment of attachments) await put("attachments", attachment);
  },

  async loadMessages(conversationId: string): Promise<ChatMessage[]> {
    const messages = await getByConversation("messages", conversationId);
    // A message still "streaming" on load means the page closed mid-reply.
    return messages
      .map((message) => (message.status === "streaming" ? { ...message, status: "stopped" as const } : message))
      .sort((a, b) => a.createdAt - b.createdAt);
  },

  async loadAttachments(conversationId: string): Promise<StoredAttachment[]> {
    return (await getByConversation("attachments", conversationId)).sort((a, b) => a.createdAt - b.createdAt);
  },

  async deleteMessage(id: string): Promise<void> {
    const db = await openDatabase();
    const transaction = db.transaction("messages", "readwrite");
    transaction.objectStore("messages").delete(id);
    await transactionDone(transaction);
  },

  async deleteAttachment(id: string): Promise<void> {
    const db = await openDatabase();
    const transaction = db.transaction("attachments", "readwrite");
    transaction.objectStore("attachments").delete(id);
    await transactionDone(transaction);
  },

  async deleteConversation(id: string): Promise<void> {
    const db = await openDatabase();
    const transaction = db.transaction(["conversations", "messages", "attachments"], "readwrite");
    transaction.objectStore("conversations").delete(id);
    for (const store of ["messages", "attachments"] as const) {
      const index = transaction.objectStore(store).index("byConversation");
      const keys = promisify(index.getAllKeys(id));
      keys.then((ids) => ids.forEach((key) => transaction.objectStore(store).delete(key)));
    }
    await transactionDone(transaction);
  },

  /** Ask the browser not to evict our data under storage pressure (best effort). */
  async requestPersistence(): Promise<void> {
    await navigator.storage?.persist?.().catch(() => undefined);
  },
};
