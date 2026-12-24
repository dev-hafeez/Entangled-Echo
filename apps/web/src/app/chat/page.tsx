'use client';

import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { ImagePlus, LoaderCircle, MessageCircle, RotateCcw, Send, X } from 'lucide-react';
import { api } from '@/lib/api';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  imageName?: string;
  imagePreviewUrl?: string;
};

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_SENT_MESSAGES = 20;

export default function ImageChatPage() {
  const { user, isLoaded } = useUser();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<File | null>(null);
  const [attachedImageUrl, setAttachedImageUrl] = useState('');
  const [imageAddedToThread, setImageAddedToThread] = useState(false);
  const [imageFacts, setImageFacts] = useState<string>('');
  const [niche, setNiche] = useState('');
  const [pillars, setPillars] = useState('');
  const [language, setLanguage] = useState('');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!attachedImage) {
      setAttachedImageUrl('');
      return;
    }
    const url = URL.createObjectURL(attachedImage);
    setAttachedImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachedImage]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    if (!isLoaded || !user)
      return () => {
        cancelled = true;
      };

    const loadCreatorContext = async () => {
      const profile = await api.getUserProfile(user.id).catch(() => null);
      const handle = profile?.profile?.handle;
      if (!handle || cancelled) return;
      setHandle(handle);
      const result = await api.getNiche(handle).catch(() => null);
      if (cancelled) return;
      const data = result?.nicheData || result?.niche || result;
      if (typeof data?.niche === 'string') setNiche(data.niche);
      if (Array.isArray(data?.content_pillars)) setPillars(data.content_pillars.join(', '));
      if (typeof data?.content_pillars === 'string') setPillars(data.content_pillars);
      if (typeof data?.language_preference === 'string') setLanguage(data.language_preference);
    };

    loadCreatorContext();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, user]);

  const chooseImage = (file?: File) => {
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image must be 6 MB or smaller.');
      return;
    }
    setAttachedImage(file);
    setImageAddedToThread(false);
    setImageFacts('');
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    chooseImage(event.target.files?.[0]);
    event.target.value = '';
  };

  const resetConversation = () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current = [];
    setMessages([]);
    setInput('');
    setAttachedImage(null);
    setImageAddedToThread(false);
    setImageFacts('');
    setError('');
  };

  const sendMessage = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const text = input.trim() || (attachedImage ? 'What could I make from this image?' : '');
    if (!text || busy || !user) return;

    setError('');
    let imagePreviewUrl: string | undefined;
    if (attachedImage && !imageAddedToThread) {
      imagePreviewUrl = URL.createObjectURL(attachedImage);
      objectUrlsRef.current.push(imagePreviewUrl);
    }

    const userMessage: ChatMessage = {
      role: 'user',
      content: text,
      ...(imagePreviewUrl ? { imageName: attachedImage?.name, imagePreviewUrl } : {}),
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);

    const formData = new FormData();
    formData.append(
      'messages',
      JSON.stringify(
        nextMessages.slice(-MAX_SENT_MESSAGES).map(({ role, content }) => ({ role, content })),
      ),
    );
    formData.append('niche', niche);
    formData.append('contentPillars', pillars);
    if (language) formData.append('language', language);
    if (handle) formData.append('handle', handle);
    // Upload the image once; later turns reuse the facts the vision model extracted.
    if (attachedImage && !imageAddedToThread) formData.append('image', attachedImage);
    else if (imageFacts) formData.append('imageFacts', imageFacts);

    try {
      const result = await api.chatWithImage(formData);
      if (typeof result.reply !== 'string' || !result.reply.trim()) {
        throw new Error('The assistant returned an empty reply. Try again.');
      }
      setMessages([...nextMessages, { role: 'assistant', content: result.reply }]);
      if (result.imageFacts) setImageFacts(JSON.stringify(result.imageFacts));
      if (attachedImage) setImageAddedToThread(true);
    } catch (requestError) {
      setMessages(messages);
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
        objectUrlsRef.current = objectUrlsRef.current.filter((url) => url !== imagePreviewUrl);
      }
      setInput(text);
      setError(requestError instanceof Error ? requestError.message : 'Message could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    chooseImage(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-[#fbfaf8] px-4 py-6 text-[#1b3026] sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-4xl flex-col">
        <header className="mb-5 flex items-center justify-between gap-4 border-b border-[#e3e8e1] pb-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#52715d]">
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> EntangledEcho
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Image Chat</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-[#52715d] sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#4d9360]" /> Gemini · NVIDIA
            </span>
            <button
              type="button"
              onClick={resetConversation}
              disabled={busy || (!messages.length && !attachedImage)}
              title="Start a new chat"
              aria-label="Start a new chat"
              className="inline-flex h-9 w-9 items-center justify-center border border-[#d6ddd6] bg-white text-[#4c6854] hover:bg-[#f2f8f0] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {!isLoaded ? (
          <div className="py-10 text-sm text-[#68756b]">Loading account…</div>
        ) : !user ? (
          <div className="py-10 text-sm text-[#68756b]">Sign in to start a conversation.</div>
        ) : (
          <>
            <main
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                  setIsDragging(false);
              }}
              onDrop={onDrop}
              className={`relative flex-1 space-y-5 overflow-y-auto px-1 pb-5 pt-2 ${isDragging ? 'rounded-md bg-[#f0f7ed] outline outline-2 outline-dashed outline-[#80a988]' : ''}`}
            >
              {messages.length === 0 && (
                <div className="flex min-h-[48vh] flex-col items-center justify-center px-4 text-center">
                  <span className="mb-4 inline-flex h-12 w-12 items-center justify-center border border-[#dce6dc] bg-white text-[#356447]">
                    <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-lg font-semibold">What are you thinking of posting?</h2>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-[#68756b]">
                    Attach an image or start with an idea. We can explore angles, talk through
                    missing context, and shape a caption together.
                  </p>
                  {niche && <p className="mt-3 text-xs text-[#52715d]">Your niche: {niche}</p>}
                  <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                    {[
                      'What do you notice in this image?',
                      'Help me find an angle for my niche',
                      'Can you help me write a caption?',
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => setInput(starter)}
                        className="border border-[#d6ddd6] bg-white px-3 py-2 text-xs text-[#415849] transition-colors hover:border-[#8da995] hover:bg-[#f5f8f3]"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message, index) => (
                <div
                  key={`${index}-${message.role}`}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <article
                    className={`max-w-[88%] sm:max-w-[78%] ${message.role === 'user' ? 'bg-[#eaf2e7]' : 'bg-white'}`}
                  >
                    {message.imagePreviewUrl && (
                      <div className="border border-[#dce6dc] bg-white p-2">
                        <img
                          src={message.imagePreviewUrl}
                          alt={message.imageName || 'Image shared in chat'}
                          className="max-h-64 max-w-full object-contain"
                        />
                        {message.imageName && (
                          <p className="mt-1 truncate text-[11px] text-[#68756b]">
                            {message.imageName}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed text-[#34473a]">
                      {message.content}
                    </p>
                  </article>
                </div>
              ))}

              {busy && (
                <div
                  className="flex items-center gap-2 text-sm text-[#68756b]"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {attachedImage && !imageAddedToThread
                    ? 'Reading your image with the local vision model… this can take a little while.'
                    : 'Thinking…'}
                </div>
              )}
              <div ref={transcriptEndRef} />
            </main>

            {error && (
              <div
                role="alert"
                className="mb-3 border border-[#e7b6ac] bg-[#fff5f2] px-4 py-3 text-sm text-[#8a3025]"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={sendMessage}
              className="border border-[#cfd8ce] bg-white p-3 shadow-[0_3px_14px_rgba(27,48,38,0.06)] focus-within:border-[#83a58b]"
            >
              {attachedImage && (
                <div className="mb-3 flex items-center gap-3 border-b border-[#edf0eb] pb-3">
                  {attachedImageUrl && (
                    <img
                      src={attachedImageUrl}
                      alt="Attached image preview"
                      className="h-14 w-14 object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[#34473a]">
                      {attachedImage.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#68756b]">
                      Attached as image context for this conversation
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedImage(null);
                      setImageAddedToThread(false);
                      setImageFacts('');
                    }}
                    aria-label="Remove attached image"
                    title="Remove attached image"
                    className="inline-flex h-8 w-8 items-center justify-center text-[#657468] hover:bg-[#f4f6f2]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2">
                <label
                  htmlFor="chat-image"
                  title="Attach an image"
                  aria-label="Attach an image"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-[#4c6854] hover:bg-[#f2f8f0]"
                >
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                  <input
                    id="chat-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={onFileChange}
                    className="sr-only"
                  />
                </label>
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={onComposerKeyDown}
                  rows={2}
                  maxLength={1200}
                  aria-label="Message Image Chat"
                  placeholder="Message Image Chat…"
                  className="max-h-36 min-h-10 min-w-0 flex-1 resize-y px-2 py-2 text-sm leading-relaxed outline-none placeholder:text-[#8a958d]"
                />
                <button
                  type="submit"
                  disabled={busy || (!input.trim() && !attachedImage)}
                  aria-label="Send message"
                  title="Send message"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center bg-[#20372d] text-white transition-colors hover:bg-[#315b40] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busy ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2 text-[10px] text-[#7b877e]">
                <span>Enter to send · Shift + Enter for a new line</span>
                <span>
                  {attachedImage
                    ? 'Image stays in context until removed'
                    : 'Images read by local vision model · chat is not saved'}
                </span>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
