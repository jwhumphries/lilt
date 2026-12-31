/** What the server sends, as in SPEC.md section 9.3. Times are RFC 3339. */
export interface User {
  id: number;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export interface Tag {
  id: number;
  name: string;
  /** 1 to 6, a rhyme colour. */
  color: number | null;
}

export interface DocumentSummary {
  id: number;
  title: string;
  description: string;
  tags: Tag[];
  wordCount: number;
  lineCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Document extends DocumentSummary {
  content: string;
  scratchpad: string;
  rhymeScheme: string;
  revision: number;
}
