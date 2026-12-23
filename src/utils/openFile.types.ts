export interface OpenableFile {
  filename: string;
  mimeType: string;
  /** Base64url, as Gmail sends it. */
  data: string;
}
