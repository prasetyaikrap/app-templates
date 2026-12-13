export type Lang = "node" | "go" | "python";

export interface TemplateEntry {
  name: string;
  lang: Lang;
  description: string;
}

export interface SetupContext {
  /** Absolute path of the generated project */
  dir: string;
  /** Project name given by the user */
  name: string;
}
