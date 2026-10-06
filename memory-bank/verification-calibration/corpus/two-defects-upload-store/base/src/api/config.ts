// EN: Attachment settings; `attachmentsDir` is an absolute directory created at startup.
// RU: Настройки вложений; `attachmentsDir` - абсолютная директория, создаваемая при запуске.
export interface AttachmentConfig {
  attachmentsDir: string;
}

export const ALLOWED_EXTENSIONS = new Set(["png", "jpg", "pdf", "md", "txt"]);
