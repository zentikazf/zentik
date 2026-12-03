'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { useSocket } from '@/hooks/use-socket';

// La lógica del chat del ticket (#80 E, D13). La usan `TicketChat` (panel de hoy y tarea del kanban) y el
// hilo de la bandeja nueva: un arreglo acá queda en las dos vistas.

export interface ChatFile {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  key: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  content: string;
  createdAt: string;
  senderType?: 'client' | 'team';
  user: { id: string; name: string; image: string | null };
  files?: ChatFile[];
}

/** Adjunto pendiente de enviar. `preview` es un object URL para imagenes, null
 * para el resto. `fileId` se llena una vez subido: si un envio falla a mitad de
 * batch, el reintento NO re-sube los que ya tienen fileId (cero huerfanos, #45). */
export interface PendingAttachment {
  id: string;
  file: File;
  preview: string | null;
  fileId?: string;
}

/** Tipos que acepta el selector de archivos (el backend corta en 10 MB, `file.module.ts`). */
export const CHAT_ACCEPT = 'image/*,.pdf,.doc,.docx,.xlsx,.csv,.txt';

/**
 * Clave de dia en la ZONA DEL USUARIO (America/Asuncion en la practica).
 * 'en-CA' da YYYY-MM-DD, que es el mismo formato/criterio que ya usa
 * ticket-side-panel.tsx para su `todayStr`.
 *
 * NO usar toISOString().slice(0,10): eso es UTC. Un mensaje de las 21:30 de
 * Asuncion cae en el dia siguiente en UTC, asi que el separador se corre y
 * aparecen DOS "Hoy".
 */
export function dayKey(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

/** Etiqueta del separador: Hoy / Ayer / "14 sep" (con anio solo si no es el actual). */
export function dayLabel(date: Date): string {
  const today = new Date();
  // setDate sobre la fecha LOCAL: maneja los bordes de mes y anio solo.
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const key = dayKey(date);
  if (key === dayKey(today)) return 'Hoy';
  if (key === dayKey(yesterday)) return 'Ayer';

  return date.toLocaleDateString('es-PY', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  });
}

/** Un mensaje que solo trae adjuntos lleva el marcador 📎 como texto: la burbuja no se muestra. */
export function isAttachmentOnly(msg: ChatMessage): boolean {
  return !!msg.files?.length && msg.content.startsWith('\u{1F4CE}');
}

export function useTicketChat(channelId: string | null | undefined) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [accessDenied, setAccessDenied] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { joinRoom, leaveRoom } = useSocket({
    'message:new': (data: any) => {
      const msg: ChatMessage = {
        id: data.id,
        content: data.content,
        createdAt: data.createdAt,
        senderType: data.senderType || 'team',
        user: data.user || { id: '', name: 'Sistema', image: null },
        files: data.files || [],
      };
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    },
  });

  const loadMessages = useCallback(async (cid: string) => {
    try {
      const res = await api.get<any>(`/channels/${cid}/messages?limit=100`);
      const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setMessages(data.reverse());
      setAccessDenied(false);
    } catch (err) {
      // Un 403 CHANNEL_FORBIDDEN = no sos miembro del canal: los mensajes SIGUEN
      // en la DB, no se perdieron. Se distingue de "sin mensajes" para no simular
      // una perdida de datos (antes este catch era silencioso y los ocultaba).
      setMessages([]);
      setAccessDenied(err instanceof ApiError && err.statusCode === 403);
    }
  }, []);

  useEffect(() => {
    if (!channelId) {
      setMessages([]);
      return;
    }
    loadMessages(channelId);
    joinRoom(channelId);
    return () => {
      leaveRoom(channelId);
    };
  }, [channelId, loadMessages, joinRoom, leaveRoom]);

  // Ref al pending actual para revocar los object URLs al desmontar sin
  // recrear el efecto de cleanup en cada cambio.
  const pendingRef = useRef<PendingAttachment[]>([]);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  useEffect(() => {
    return () => {
      pendingRef.current.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    };
  }, []);

  const addFiles = useCallback((files: File[]) => {
    const additions = files.map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));
    setPending((prev) => [...prev, ...additions]);
  }, []);

  const removePending = useCallback((id: string) => {
    setPending((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  // Envio unificado: sube los adjuntos pendientes (si hay) y postea UN mensaje
  // con el texto + los fileIds. content es requerido por el backend (1..5000),
  // asi que si no hay texto usamos el marcador 📎 (que oculta la burbuja al render).
  const handleSend = useCallback(async () => {
    const content = newMessage.trim();
    if ((!content && pending.length === 0) || !channelId || sending) return;
    setSending(true);
    try {
      let toAttach = pending;
      if (pending.length > 0) {
        // allSettled (no all): un upload que falla NO tira los que si subieron.
        // Los exitosos guardan su fileId en el item; si algo falla, se conservan
        // en pending con su fileId y el reintento salta esos → cero huerfanos.
        const results = await Promise.allSettled(
          pending.map(async (p): Promise<PendingAttachment> => {
            if (p.fileId) return p; // ya subido en un intento previo
            const formData = new FormData();
            formData.append('file', p.file);
            const res = await api.upload<any>('/files/upload?category=ATTACHMENT', formData);
            const fileId = res.data?.id as string | undefined;
            if (!fileId) throw new Error('upload sin fileId');
            return { ...p, fileId };
          }),
        );
        const next = results.map((r, i) => (r.status === 'fulfilled' ? r.value : pending[i]));
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          // Persistimos los fileId ya obtenidos y NO posteamos un mensaje a medias.
          setPending(next);
          toast.error(
            'Adjuntos',
            `No se pudieron subir ${failed} de ${pending.length} archivos. Reintentá.`,
          );
          return; // el finally libera `sending`
        }
        toAttach = next;
      }
      const fileIds = toAttach
        .map((p) => p.fileId)
        .filter((id): id is string => Boolean(id));
      await api.post<any>(`/channels/${channelId}/messages`, {
        content: content || `📎 ${pending.map((p) => p.file.name).join(', ')}`,
        ...(fileIds.length > 0 && { fileIds }),
      });
      pending.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      setPending([]);
      setNewMessage('');
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al enviar el mensaje');
    } finally {
      setSending(false);
    }
  }, [newMessage, channelId, pending, sending]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) addFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Paste de imagen (Ctrl+V): si el clipboard trae archivos, los agrega al
  // preview y frena el paste por defecto (evita pegar la imagen como texto raro).
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.items || [])
      .filter((it) => it.kind === 'file')
      .map((it) => it.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (files.length > 0) {
      e.preventDefault();
      addFiles(files);
    }
  };

  /** Enter envía; Shift+Enter hace salto de línea. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = (!!newMessage.trim() || pending.length > 0) && !sending && !accessDenied;

  return {
    messages,
    accessDenied,
    newMessage,
    setNewMessage,
    sending,
    pending,
    removePending,
    handleSend,
    handleFileSelect,
    handlePaste,
    handleKeyDown,
    fileInputRef,
    canSend,
  };
}
