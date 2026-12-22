export type ReleaseNoteSection = {
  title: string;
  items: readonly string[];
};

export type ReleaseNote = {
  version: string;
  date: string;
  sections: readonly ReleaseNoteSection[];
};
